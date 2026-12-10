import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { EntityManager, FindOptionsWhere, ILike, Repository } from 'typeorm'
import { Friendship } from './entities/friendship.entity.js'
import { User } from '../users/entities/users.entity.js'
import { relationshipFor, type Relationship } from './relationship.js'
import { SendFriendRequestDto } from './dto/send-friend-request.dto.js'
import { FriendshipStatus } from '../common/enums/friendship-status.enum.js'
import { PaginationDto } from '../common/dto/pagination.dto.js'
import { badRequest, conflict, notFound } from '../common/errors.js'
import { ChatClient } from '../integrations/chat-client.service.js'
import { EventsService, type Emit } from '../messaging/events.service.js'

// always the same answer: someone who was blocked must not be able to tell it from an unknown user
const userNotFound = () => notFound('user_not_found', 'User not found.');

// the row of two people, whoever sent the request
const between = (a: string, b: string): FindOptionsWhere<Friendship>[] => [
    { requesterId: a, addresseeId: b },
    { requesterId: b, addresseeId: a },
];

@Injectable()
export class FriendshipsService {
    private readonly COOLDOWN_DAYS = 30;

    constructor(
        @InjectRepository(Friendship)
        private readonly friendshipRepository: Repository<Friendship>,
        private readonly events: EventsService,
        private readonly chat: ChatClient,
    ) {}

    // ---------- SEND ----------

    async sendRequest(userId: string, dto: SendFriendRequestDto): Promise<Friendship> {
        const { addresseeId } = dto;

        if (addresseeId === userId) {
            throw badRequest('cannot_befriend_self', "You can't send a friend request to yourself.");
        }

        return this.withPair(userId, addresseeId, async (m, existing, emit) => {
            await this.assertUsersExist(m, userId, addresseeId);
            const request = existing
                ? this.sendAgain(existing, userId, addresseeId)
                : m.create(Friendship, { requesterId: userId, addresseeId, status: FriendshipStatus.Pending });
            await m.save(request);
            emit('user.friend_request_sent', this.requestEvent(request, userId, addresseeId));
            return request;
        });
    }

    // ---------- RELATIONSHIP ----------

    // what is there between me and this person (the buttons of a profile page)
    async relationship(userId: string, otherId: string): Promise<Relationship> {
        if (otherId === userId) {
            throw badRequest('cannot_befriend_self', 'This is your own profile.');
        }
        const m = this.friendshipRepository.manager;
        await this.assertUsersExist(m, userId, otherId);
        return relationshipFor(userId, await this.friendshipRepository.findOneBy(between(userId, otherId)));
    }

    // ---------- FOR OTHER SERVICES (/internal) ----------

    // every friend with an active profile; empty when the user is unknown or deleted
    async findFriendIds(userId: string): Promise<string[]> {
        const status = FriendshipStatus.Accepted;
        const active = { requester: { isActive: true }, addressee: { isActive: true } };
        const rows = await this.friendshipRepository.find({
            where: [{ requesterId: userId, status, ...active }, { addresseeId: userId, status, ...active }],
            select: { requesterId: true, addresseeId: true },
        });
        return rows.map((row) => (row.requesterId === userId ? row.addresseeId : row.requesterId));
    }

    // did one of them block the other? (chat-service: may these two people talk?)
    async findBlock(userA: string, userB: string): Promise<{ blocked: boolean; blockedById: string | null }> {
        const m = this.friendshipRepository.manager;
        if (!(await this.isActive(m, userA)) || !(await this.isActive(m, userB))) throw userNotFound();
        const row = await this.friendshipRepository.findOneBy(between(userA, userB));
        const blocked = row?.status === FriendshipStatus.Blocked;
        return { blocked, blockedById: blocked ? row.blockedById : null };
    }

    // ---------- REQUEST LISTS ----------

    // requests that other people sent to me
    async findIncoming(
        userId: string,
        query: PaginationDto,
    ): Promise<{ items: Friendship[]; total: number }> {
        const { page, limit } = query;

        const [items, total] = await this.friendshipRepository.findAndCount({
            where: {
                addresseeId: userId,
                status: FriendshipStatus.Pending,
                requester: { isActive: true },
            },
            relations: { requester: true },
            order: { createdAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { items, total };
    }

    // requests that I sent to other people
    async findOutgoing(
        userId: string,
        query: PaginationDto,
    ): Promise<{ items: Friendship[]; total: number }> {
        const { page, limit } = query;

        const [items, total] = await this.friendshipRepository.findAndCount({
            where: {
                requesterId: userId,
                status: FriendshipStatus.Pending,
                addressee: { isActive: true },
            },
            relations: { addressee: true },
            order: { createdAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { items, total };
    }

    // ---------- ACTIONS ON A REQUEST ----------

    // the receiver accepts a pending request
    async accept(userId: string, requestId: string): Promise<Friendship> {
        return this.events.transaction(async (m, emit) => {
            const request = await this.lockRequest(m, requestId, { addresseeId: userId, status: FriendshipStatus.Pending });
            request.status = FriendshipStatus.Accepted;
            request.respondedAt = new Date();
            request.cooldownUntil = null;
            await m.save(request);
            emit('user.friend_request_accepted', this.requestEvent(request, userId, request.requesterId));
            return request;
        });
    }

    // the receiver rejects a pending request: the sender must wait, and is not told
    async reject(userId: string, requestId: string): Promise<Friendship> {
        return this.events.transaction(async (m, emit) => {
            const request = await this.lockRequest(m, requestId, { addresseeId: userId, status: FriendshipStatus.Pending });
            const now = new Date();
            request.status = FriendshipStatus.Rejected;
            request.respondedAt = now;
            request.cooldownUntil = new Date(now.getTime() + this.COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
            await m.save(request);
            emit('user.friend_request_rejected', this.requestEvent(request, userId, userId));
            return request;
        });
    }

    // the person who rejected lifts the waiting period early (no event: the contracts have none)
    async reopen(userId: string, requestId: string): Promise<Friendship> {
        return this.events.transaction(async (m) => {
            const request = await this.lockRequest(m, requestId, { addresseeId: userId, status: FriendshipStatus.Rejected });
            request.cooldownUntil = null;                // status stays "rejected"
            return m.save(request);
        });
    }

    // the sender cancels a pending request, even if the receiver's account is gone
    async cancel(userId: string, requestId: string): Promise<void> {
        await this.events.transaction(async (m, emit) => {
            const request = await this.lockRequest(m, requestId, { requesterId: userId, status: FriendshipStatus.Pending }, false);
            await m.delete(Friendship, request.id);
            emit('user.friend_request_cancelled', this.requestEvent(request, userId, userId));
        });
    }

    // ---------- FRIENDS ----------

    // my friends: accepted rows where I'm on either side, showing the OTHER person
    async findFriends(
        userId: string,
        query: PaginationDto,
    ): Promise<{ items: { friend: User; since: Date | null; online: boolean | null }[]; total: number }> {
        const { page, limit, search } = query;

        // with a search word, the other person's name must match one of three fields
        const nameFilters: FindOptionsWhere<User>[] = search
            ? [
                { username: ILike(`%${search}%`) },
                { firstName: ILike(`%${search}%`) },
                { lastName: ILike(`%${search}%`) },
            ]
            : [{}];

        // every filter is repeated for both sides (I'm the requester OR the addressee)
        const where: FindOptionsWhere<Friendship>[] = nameFilters.flatMap((filter) => [
            {
                requesterId: userId,
                status: FriendshipStatus.Accepted,
                addressee: { isActive: true, ...filter },
            },
            {
                addresseeId: userId,
                status: FriendshipStatus.Accepted,
                requester: { isActive: true, ...filter },
            },
        ]);

        const [rows, total] = await this.friendshipRepository.findAndCount({
            where,
            relations: { requester: true, addressee: true },
            order: { respondedAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        const friends = rows.map((row) => (row.requesterId === userId ? row.addressee : row.requester));
        const online = await this.chat.online(friends.map((friend) => friend.id));
        const items = rows.map((row, i) => ({
            friend: friends[i],
            since: row.respondedAt,
            online: online && online.has(friends[i].id),   // null = chat-service did not answer
        }));

        return { items, total };
    }

    // removes the friendship: the two people start from nothing again
    async unfriend(userId: string, friendId: string): Promise<void> {
        await this.withPair(userId, friendId, async (m, friendship, emit) => {
            if (friendship?.status !== FriendshipStatus.Accepted) {
                throw notFound('friend_not_found', 'This user is not your friend.', { userId: friendId });
            }
            await m.delete(Friendship, friendship.id);
            emit('user.friend_removed', { actorId: userId, notify: [userId], data: { userId, friendId } });
        });
    }

    // ---------- BLOCKS ----------

    // block someone, whatever the relationship was (friends, pending, rejected, nothing)
    async block(userId: string, targetId: string): Promise<void> {
        if (targetId === userId) {
            throw badRequest('cannot_block_self', "You can't block yourself.");
        }

        await this.withPair(userId, targetId, async (m, existing, emit) => {
            await this.assertUsersExist(m, userId, targetId);

            if (existing?.status === FriendshipStatus.Blocked) {
                if (existing.blockedById === userId) {
                    throw conflict('already_blocked', 'You already blocked this user.');
                }
                throw userNotFound();   // they blocked you: you must not be able to tell
            }

            // pending, accepted or rejected: the same row turns into a block
            const block = existing ?? m.create(Friendship, { requesterId: userId, addresseeId: targetId });
            block.status = FriendshipStatus.Blocked;
            block.blockedById = userId;
            block.cooldownUntil = null;
            block.respondedAt = new Date();
            await m.save(block);
            emit('user.user_blocked', this.blockEvent(userId, targetId));
        });
    }

    // only the person who blocked can unblock: the row is deleted
    async unblock(userId: string, targetId: string): Promise<void> {
        await this.withPair(userId, targetId, async (m, block, emit) => {
            if (block?.status !== FriendshipStatus.Blocked || block.blockedById !== userId) {
                throw notFound('block_not_found', 'You have not blocked this user.', { userId: targetId });
            }
            await m.delete(Friendship, block.id);
            emit('user.user_unblocked', this.blockEvent(userId, targetId));
        });
    }

    // the people I blocked, showing the OTHER person
    async findBlocked(
        userId: string,
        query: PaginationDto,
    ): Promise<{ items: { blockedUser: User; blockedAt: Date | null }[]; total: number }> {
        const { page, limit } = query;

        const [rows, total] = await this.friendshipRepository.findAndCount({
            where: [
                {
                    requesterId: userId,
                    status: FriendshipStatus.Blocked,
                    blockedById: userId,
                    addressee: { isActive: true },
                },
                {
                    addresseeId: userId,
                    status: FriendshipStatus.Blocked,
                    blockedById: userId,
                    requester: { isActive: true },
                },
            ],
            relations: { requester: true, addressee: true },
            order: { respondedAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        const items = rows.map((row) => ({
            blockedUser: row.requesterId === userId ? row.addressee : row.requester,
            blockedAt: row.respondedAt,
        }));

        return { items, total };
    }

    // ---------- HELPERS ----------

    /**
     * One change at a time between two people. The lock is on the pair, not on a row, because two
     * people can send each other a request at the same moment, before any row exists.
     * `row` is their friendship, in either direction, or null.
     */
    private withPair<T>(
        a: string,
        b: string,
        fn: (m: EntityManager, row: Friendship | null, emit: Emit) => Promise<T>,
    ): Promise<T> {
        return this.events.transaction(async (m, emit) => {
            const pair = `friendship:${[a, b].sort().join(':')}`;
            await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [pair]);
            const row = await m.findOne(Friendship, {
                where: between(a, b),
                lock: { mode: 'pessimistic_write' },
            });
            return fn(m, row, emit);
        });
    }

    // ownership and state are inside the query: wrong person or wrong state = not found
    private async lockRequest(
        m: EntityManager,
        requestId: string,
        where: FindOptionsWhere<Friendship>,
        requesterMustBeActive = true,
    ): Promise<Friendship> {
        const request = await m.findOne(Friendship, {
            where: { ...where, id: requestId },
            lock: { mode: 'pessimistic_write' },
        });
        if (!request || (requesterMustBeActive && !(await this.isActive(m, request.requesterId)))) {
            throw notFound('request_not_found', 'Request not found.', { requestId });
        }
        return request;
    }

    // both people must have an active user row
    private async assertUsersExist(m: EntityManager, userId: string, otherId: string): Promise<void> {
        if (!(await this.isActive(m, userId))) {
            throw notFound('profile_required', 'Create your profile first (POST /api/users/me).');
        }
        if (!(await this.isActive(m, otherId))) throw userNotFound();
    }

    private isActive(m: EntityManager, id: string): Promise<boolean> {
        return m.existsBy(User, { id, isActive: true });
    }

    private requestEvent({ id, requesterId, addresseeId }: Friendship, actorId: string, notify: string) {
        return { actorId, notify: [notify], data: { requestId: id, requesterId, addresseeId } };
    }

    // only the blocker is told
    private blockEvent(blockerId: string, blockedId: string) {
        return { actorId: blockerId, notify: [blockerId], data: { blockerId, blockedId } };
    }

    // a row already exists between the two users: its state decides the answer
    private sendAgain(existing: Friendship, userId: string, otherId: string): Friendship {
        switch (existing.status) {
            case FriendshipStatus.Pending:
                if (existing.requesterId === userId) {
                    throw conflict('friend_request_already_sent', 'Friend request already sent.');
                }
                throw conflict('friend_request_incoming_exists', 'This user already sent you a request. Accept it instead.');

            case FriendshipStatus.Accepted:
                throw conflict('already_friends', 'You are already friends.');

            case FriendshipStatus.Blocked:
                if (existing.blockedById === userId) {
                    throw conflict('you_blocked_user', 'You blocked this user. Unblock them first.');
                }
                // the blocked person must not be able to tell
                throw userNotFound();

            case FriendshipStatus.Rejected: {
                // only the person who was rejected has to wait for the cooldown
                const wasRejected = existing.requesterId === userId;
                const until = existing.cooldownUntil;
                if (wasRejected && until && until.getTime() > Date.now()) {
                    throw conflict(
                        'cooldown_active',
                        `You can send a new request after ${until.toISOString().slice(0, 10)}.`,
                        { until: until.toISOString() },
                    );
                }
                // reuse the same row: back to pending, from the current sender
                existing.requesterId = userId;
                existing.addresseeId = otherId;
                existing.status = FriendshipStatus.Pending;
                existing.cooldownUntil = null;
                existing.respondedAt = null;
                return existing;
            }

            default:
                throw new Error(`unknown friendship status: ${existing.status}`);
        }
    }
}
