import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { PlayerProfile } from './entities/player-profile.entity.js'
import { User } from '../users/entities/users.entity.js'
import { CreatePlayerProfileDto } from './dto/create-player-profile.dto.js'
import { UpdatePlayerProfileDto } from './dto/update-player-profile.dto.js'
import { PaginationDto } from '../common/dto/pagination.dto.js'
import { conflict, duplicateColumn, notFound } from '../common/errors.js'

@Injectable()
export class PlayersService {
    constructor(
        @InjectRepository(PlayerProfile)
        private readonly profileRepository: Repository<PlayerProfile>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    async findAll(query: PaginationDto): Promise<{ items: PlayerProfile[]; total: number }> {
        const { page, limit } = query;

        const [items, total] = await this.profileRepository.findAndCount({
            where: { user: { isActive: true } },   // hide players of soft-deleted users
            order: { createdAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { items, total };
    }

    async findByUserId(userId: string): Promise<PlayerProfile> {
        const profile = await this.profileRepository.findOne({
            where: { userId, user: { isActive: true } },
        });
        if (!profile) {
            throw notFound('player_profile_not_found', 'This user has no player profile.', { userId });
        }
        return profile;
    }

    async createProfile(userId: string, dto: CreatePlayerProfileDto): Promise<PlayerProfile> {
        const userExists = await this.userRepository.existsBy({ id: userId, isActive: true });
        if (!userExists) {
            throw notFound('profile_required', 'Create your profile first (POST /api/users/me).');
        }

        try {
            return await this.profileRepository.save(this.profileRepository.create({ ...dto, userId }));
        } catch (error) {
            if (duplicateColumn(error)) {
                throw conflict('player_profile_exists', 'You already have a player profile.');
            }
            throw error;
        }
    }

    async updateProfile(userId: string, dto: UpdatePlayerProfileDto): Promise<PlayerProfile> {
        const profile = await this.findByUserId(userId);

        Object.assign(profile, dto);
        return this.profileRepository.save(profile);
    }

    // for other services (/internal): who is this player, or null without an active player profile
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
        };
    }

    async deleteProfile(userId: string): Promise<void> {
        const profile = await this.findByUserId(userId);
        await this.profileRepository.remove(profile);
    }
}
