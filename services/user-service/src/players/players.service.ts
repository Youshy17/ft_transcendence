import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { EntityManager, Repository } from 'typeorm'
import { PlayerProfile } from './entities/player-profile.entity.js'
import { User } from '../users/entities/users.entity.js'
import { CreatePlayerProfileDto } from './dto/create-player-profile.dto.js'
import { PlayerQueryDto, PlayerSort } from './dto/player-query.dto.js'
import { UpdatePlayerProfileDto } from './dto/update-player-profile.dto.js'
import { applyChanges } from '../common/apply-changes.js'
import { SortOrder } from '../common/dto/sort.dto.js'
import { conflict, duplicateColumn, forbidden, notFound } from '../common/errors.js'
import { nameSearch } from '../common/name-search.js'
import { EventsService } from '../messaging/events.service.js'

const profileNotFound = (userId: string) =>
    notFound('player_profile_not_found', 'This user has no player profile.', { userId });

@Injectable()
export class PlayersService {
    constructor(
        @InjectRepository(PlayerProfile)
        private readonly profileRepository: Repository<PlayerProfile>,
        private readonly events: EventsService,
    ) {}

    async findAll(query: PlayerQueryDto): Promise<{ items: PlayerProfile[]; total: number }> {
        const { page, limit, search, position, sort } = query;
        const order = query.order ?? (sort === PlayerSort.CREATED_AT ? SortOrder.DESC : SortOrder.ASC);

        const [items, total] = await this.profileRepository.findAndCount({
            where: nameSearch(search).map((name) => ({
                ...(position && { position }),
                user: { isActive: true, ...name },
            })),
            order: { [sort]: order, id: 'ASC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { items, total };
    }

    /** the active player profile of this user, or null */
    findActiveByUserId(userId: string): Promise<PlayerProfile | null> {
        return this.profileRepository.findOneBy({ userId, user: { isActive: true } });
    }

    async findByUserId(userId: string): Promise<PlayerProfile> {
        const profile = await this.findActiveByUserId(userId);
        if (!profile) throw profileNotFound(userId);
        return profile;
    }

    async createProfile(userId: string, dto: CreatePlayerProfileDto): Promise<PlayerProfile> {
        try {
            return await this.events.transaction(async (m, emit) => {
                if (!(await m.existsBy(User, { id: userId, isActive: true }))) {
                    throw notFound('profile_required', 'Create your profile first (POST /api/users/me).');
                }
                const profile = await m.save(m.create(PlayerProfile, { ...dto, userId }));
                emit('user.player_profile_created', this.event(profile, userId));
                return profile;
            });
        } catch (error) {
            if (duplicateColumn(error)) {
                throw conflict('player_profile_exists', 'You already have a player profile.');
            }
            throw error;
        }
    }

    /** byAdmin is true for PATCH /players/:userId. Players set their gender once; after that only an admin can change it */
    async updateProfile(userId: string, actorId: string, dto: UpdatePlayerProfileDto, byAdmin = false): Promise<PlayerProfile> {
        return this.events.transaction(async (m, emit) => {
            const profile = await this.lock(m, userId);
            if (!byAdmin && dto.gender !== undefined && profile.gender !== null && dto.gender !== profile.gender) {
                throw forbidden('gender_locked', 'Your gender is already set. Only an admin can change it.');
            }
            if (applyChanges(profile, dto).length === 0) return profile;
            await m.save(profile);
            emit('user.player_profile_updated', this.event(profile, actorId));
            return profile;
        });
    }

    async deleteProfile(userId: string, actorId: string): Promise<void> {
        await this.events.transaction(async (m, emit) => {
            const profile = await this.lock(m, userId);
            await m.delete(PlayerProfile, profile.id);
            emit('user.player_profile_deleted', this.event(profile, actorId));
        });
    }

    async findInternal(userId: string) {
        const profile = await this.profileRepository.findOne({
            where: { userId, user: { isActive: true } },
            relations: { user: true },
        });
        return profile && {
            userId,
            username: profile.user.username,
            position: profile.position,
            jerseyNumber: profile.jerseyNumber,
            gender: profile.gender,
        };
    }

    // ---------- HELPERS ----------

    private async lock(m: EntityManager, userId: string): Promise<PlayerProfile> {
        const profile = await m.findOne(PlayerProfile, { where: { userId }, lock: { mode: 'pessimistic_write' } });
        if (!profile || !(await m.existsBy(User, { id: userId, isActive: true }))) throw profileNotFound(userId);
        return profile;
    }

    private event({ userId, position, jerseyNumber }: PlayerProfile, actorId: string) {
        return { actorId, notify: [userId], data: { userId, position, jerseyNumber } };
    }
}
