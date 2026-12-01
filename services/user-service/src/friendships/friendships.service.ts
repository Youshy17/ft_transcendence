import {
    BadRequestException,
    ConflictException,
    Injectable,
    InternalServerErrorException,
    Logger,
    NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { FindOptionsWhere, ILike, QueryFailedError, Repository } from 'typeorm'
import { Friendship } from './entities/friendship.entity.js'
import { User } from '../users/entities/users.entity.js'
import { SendFriendRequestDto } from './dto/send-friend-request.dto.js'
import { FriendshipStatus } from '../common/enums/friendship-status.enum.js'
import { PaginationDto } from '../common/dto/pagination.dto.js'

@Injectable()
export class FriendshipsService {
    private readonly logger = new Logger(FriendshipsService.name);
    private readonly COOLDOWN_DAYS = 30;

    constructor(
        @InjectRepository(Friendship)
        private readonly friendshipRepository: Repository<Friendship>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    // ---------- SEND ----------

    async sendRequest(userId: string, dto: SendFriendRequestDto): Promise<Friendship> {
        const { addresseeId } = dto;

        if (addresseeId === userId) {
            throw new BadRequestException("You can't send a friend request to yourself.");
        }

        await this.assertUsersExist(userId, addresseeId);

        const existing = await this.findBetween(userId, addresseeId);
        if (!existing) {
            return this.createRequest(userId, addresseeId);
        }
        return this.handleExisting(existing, userId, addresseeId);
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
        const request = await this.findPendingForReceiver(userId, requestId);
        request.status = FriendshipStatus.Accepted;
        request.respondedAt = new Date();
        request.cooldownUntil = null;
        return this.save(request);
    }

    // the receiver rejects a pending request: the sender must wait
    async reject(userId: string, requestId: string): Promise<Friendship> {
        const request = await this.findPendingForReceiver(userId, requestId);
        const now = new Date();
        request.status = FriendshipStatus.Rejected;
        request.respondedAt = now;
        request.cooldownUntil = new Date(
            now.getTime() + this.COOLDOWN_DAYS * 24 * 60 * 60 * 1000,
        );
        return this.save(request);
    }

    // the person who rejected lifts the waiting period early
    async reopen(userId: string, requestId: string): Promise<Friendship> {
        const request = await this.friendshipRepository.findOne({
            where: {
                id: requestId,
                addresseeId: userId,                 // only the one who rejected
                status: FriendshipStatus.Rejected,
                requester: { isActive: true },
            },
        });
        if (!request) {
            throw new NotFoundException('Request not found.');
        }
        request.cooldownUntil = null;                // status stays "rejected"
        return this.save(request);
    }

    // the sender cancels a pending request
    async cancel(userId: string, requestId: string): Promise<void> {
        const request = await this.friendshipRepository.findOneBy({
            id: requestId,
            requesterId: userId,                     // only the sender
            status: FriendshipStatus.Pending,
        });
        if (!request) {
            throw new NotFoundException('Request not found.');
        }
        await this.friendshipRepository.remove(request);
    }

    // ---------- FRIENDS ----------

    // my friends: accepted rows where I'm on either side, showing the OTHER person
    async findFriends(
        userId: string,
        query: PaginationDto,
    ): Promise<{ items: { friend: User; since: Date | null }[]; total: number }> {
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

        const items = rows.map((row) => ({
            friend: row.requesterId === userId ? row.addressee : row.requester,
            since: row.respondedAt,
        }));

        return { items, total };
    }

    // removes the friendship: the two people start from nothing again
    async unfriend(userId: string, friendId: string): Promise<void> {
        const friendship = await this.findBetween(userId, friendId);
        if (!friendship || friendship.status !== FriendshipStatus.Accepted) {
            throw new NotFoundException('Friend not found.');
        }
        await this.friendshipRepository.remove(friendship);
    }

    // ---------- BLOCKS ----------

    // block someone, whatever the relationship was (friends, pending, rejected, nothing)
    async block(userId: string, targetId: string): Promise<void> {
        if (targetId === userId) {
            throw new BadRequestException("You can't block yourself.");
        }

        await this.assertUsersExist(userId, targetId);

        const existing = await this.findBetween(userId, targetId);

        // no history: create a row that is already blocked
        if (!existing) {
            const block = this.friendshipRepository.create({
                requesterId: userId,
                addresseeId: targetId,
                status: FriendshipStatus.Blocked,
                blockedById: userId,
                respondedAt: new Date(),
            });
            await this.save(block);
            return;
        }

        if (existing.status === FriendshipStatus.Blocked) {
            if (existing.blockedById === userId) {
                throw new ConflictException('You already blocked this user.');
            }
            // they blocked you: you must not be able to tell
            throw new NotFoundException('User not found.');
        }

        // pending, accepted or rejected: turn the same row into a block
        existing.status = FriendshipStatus.Blocked;
        existing.blockedById = userId;
        existing.cooldownUntil = null;
        existing.respondedAt = new Date();
        await this.save(existing);
    }

    // only the person who blocked can unblock: the row is deleted
    async unblock(userId: string, targetId: string): Promise<void> {
        const block = await this.findBetween(userId, targetId);
        if (
            !block ||
            block.status !== FriendshipStatus.Blocked ||
            block.blockedById !== userId
        ) {
            throw new NotFoundException('Blocked user not found.');
        }
        await this.friendshipRepository.remove(block);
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

    // both people must have an active user row
    private async assertUsersExist(userId: string, otherId: string): Promise<void> {
        const senderExists = await this.userRepository.existsBy({ id: userId, isActive: true });
        if (!senderExists) {
            throw new NotFoundException('Create your user first (POST /users/me).');
        }

        const otherExists = await this.userRepository.existsBy({ id: otherId, isActive: true });
        if (!otherExists) {
            throw new NotFoundException('User not found.');
        }
    }

    // ownership is inside the query: wrong person or wrong state = not found
    private async findPendingForReceiver(userId: string, requestId: string): Promise<Friendship> {
        const request = await this.friendshipRepository.findOne({
            where: {
                id: requestId,
                addresseeId: userId,
                status: FriendshipStatus.Pending,
                requester: { isActive: true },
            },
        });
        if (!request) {
            throw new NotFoundException('Request not found.');
        }
        return request;
    }

    // looks in BOTH directions: A → B and B → A
    private findBetween(a: string, b: string): Promise<Friendship | null> {
        return this.friendshipRepository.findOne({
            where: [
                { requesterId: a, addresseeId: b },
                { requesterId: b, addresseeId: a },
            ],
        });
    }

    private createRequest(requesterId: string, addresseeId: string): Promise<Friendship> {
        const request = this.friendshipRepository.create({
            requesterId,
            addresseeId,
            status: FriendshipStatus.Pending,
        });
        return this.save(request);
    }

    // a row already exists between the two users: the state decides the answer
    private async handleExisting(
        existing: Friendship,
        userId: string,
        otherId: string,
    ): Promise<Friendship> {
        switch (existing.status) {
            case FriendshipStatus.Pending:
                if (existing.requesterId === userId) {
                    throw new ConflictException('Friend request already sent.');
                }
                throw new ConflictException('This user already sent you a request. Accept it instead.');

            case FriendshipStatus.Accepted:
                throw new ConflictException('You are already friends.');

            case FriendshipStatus.Blocked:
                if (existing.blockedById === userId) {
                    throw new ConflictException('You blocked this user. Unblock them first.');
                }
                // the blocked person must not be able to tell
                throw new NotFoundException('User not found.');

            case FriendshipStatus.Rejected: {
                // only the person who was rejected has to wait for the cooldown
                const wasRejected = existing.requesterId === userId;
                const until = existing.cooldownUntil;
                if (wasRejected && until && until.getTime() > Date.now()) {
                    throw new ConflictException(
                        `You can send a new request after ${until.toISOString()}.`,
                    );
                }
                // reuse the same row: back to pending, from the current sender
                existing.requesterId = userId;
                existing.addresseeId = otherId;
                existing.status = FriendshipStatus.Pending;
                existing.cooldownUntil = null;
                existing.respondedAt = null;
                return this.save(existing);
            }

            default:
                throw new InternalServerErrorException();
        }
    }

    private async save(friendship: Friendship): Promise<Friendship> {
        try {
            return await this.friendshipRepository.save(friendship);
        } catch (error) {
            throw this.mapDbError(error);
        }
    }

    private mapDbError(error: unknown): Error {
        if (error instanceof QueryFailedError) {
            const code = error.driverError?.code;
            if (code === '23505') {
                return new ConflictException('A request already exists between you and this user.');
            }
            if (code === '23503') {
                return new NotFoundException('User not found.');
            }
        }
        this.logger.error(error);
        return new InternalServerErrorException();
    }
}