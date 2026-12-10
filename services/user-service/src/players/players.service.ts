import {
    ConflictException,
    Injectable,
    InternalServerErrorException,
    Logger,
    NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { ArrayContains, DataSource, QueryFailedError, Repository } from 'typeorm'
import { PlayerProfile } from './entities/player-profile.entity.js'
import { PlayerStats } from './entities/player-stats.entity.js'
import { User } from '../users/entities/users.entity.js'
import { CreatePlayerProfileDto } from './dto/create-player-profile.dto.js'
import { UpdatePlayerProfileDto } from './dto/update-player-profile.dto.js'
import { UpdatePlayerStatsDto } from './dto/update-player-stats.dto.js'
import { PaginationDto } from '../common/dto/pagination.dto.js'
import { CompetitionClient } from '../integrations/competition-client.service.js'

@Injectable()
export class PlayersService {
    private readonly logger = new Logger(PlayersService.name);

    constructor(
        @InjectRepository(PlayerProfile)
        private readonly profileRepository: Repository<PlayerProfile>,
        @InjectRepository(PlayerStats)
        private readonly statsRepository: Repository<PlayerStats>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly dataSource: DataSource,
        private readonly competition: CompetitionClient,
    ) {}

    async findAll(query: PaginationDto): Promise<{ items: PlayerProfile[]; total: number }> {
        const { page, limit } = query;

        const [items, total] = await this.profileRepository.findAndCount({
            where: { user: { isActive: true } },   // hide players of soft-deleted users
            relations: { stats: true },
            order: { createdAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { items, total };
    }

    async findByUserId(userId: string): Promise<PlayerProfile> {
        const profile = await this.profileRepository.findOne({
            where: { userId, user: { isActive: true } },
            relations: { stats: true },
        });
        if (!profile) {
            throw new NotFoundException('Player profile not found.');
        }
        return profile;
    }

    async createProfile(userId: string, dto: CreatePlayerProfileDto): Promise<PlayerProfile> {
        const userExists = await this.userRepository.existsBy({ id: userId, isActive: true });
        if (!userExists) {
            throw new NotFoundException('Create your user first (POST /users/me).');
        }

        // every team must exist in competition-service
        await this.competition.assertTeamsExist(dto.teamIds ?? []);

        try {
            return await this.dataSource.transaction(async (manager) => {
                const profile = await manager.save(
                    manager.create(PlayerProfile, { ...dto, userId }),
                );
                await manager.save(manager.create(PlayerStats, { playerId: profile.id }));
                return profile;
            });
        } catch (error) {
            throw this.mapDbError(error);
        }
    }

    async updateProfile(userId: string, dto: UpdatePlayerProfileDto): Promise<PlayerProfile> {
        const profile = await this.findByUserId(userId);

        // only check the teams being ADDED: a team already in the list that was
        // deleted later must not block an unrelated update (or its own removal)
        if (dto.teamIds) {
            const added = dto.teamIds.filter((id) => !profile.teamIds.includes(id));
            await this.competition.assertTeamsExist(added);
        }

        Object.assign(profile, dto);
        return this.profileRepository.save(profile);
    }

    // for competition-service (/internal): user ids of active players in this team
    async findPlayerIdsByTeam(teamId: string): Promise<string[]> {
        const profiles = await this.profileRepository.find({
            where: { teamIds: ArrayContains([teamId]), user: { isActive: true } },
            select: { userId: true },
            order: { createdAt: 'ASC' },
        });
        return profiles.map((p) => p.userId);
    }

    async updateStats(userId: string, dto: UpdatePlayerStatsDto): Promise<PlayerStats> {
        const profile = await this.findByUserId(userId);
        if (!profile.stats) {
            throw new NotFoundException('Player stats not found.');
        }
        Object.assign(profile.stats, dto);
        return this.statsRepository.save(profile.stats);
    }

    async deleteProfile(userId: string): Promise<void> {
        const profile = await this.findByUserId(userId);
        await this.profileRepository.remove(profile);   // stats are deleted by onDelete: 'CASCADE'
    }

    private mapDbError(error: unknown): Error {
        if (error instanceof QueryFailedError) {
            const code = error.driverError?.code;
            if (code === '23505') {
                return new ConflictException('This user already has a player profile.');
            }
            if (code === '23503') {
                return new NotFoundException('Create your user first (POST /users/me).');
            }
        }
        this.logger.error(error);   // shows the real error in the terminal
        return new InternalServerErrorException();
    }
}