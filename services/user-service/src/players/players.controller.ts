import {
    Controller, Get, Post, Patch, Delete,
    Body, Param, Query, ParseUUIDPipe, HttpCode, UseGuards,
} from '@nestjs/common'
import { plainToInstance } from 'class-transformer'
import { PlayersService } from './players.service.js'
import { CreatePlayerProfileDto } from './dto/create-player-profile.dto.js'
import { UpdatePlayerProfileDto } from './dto/update-player-profile.dto.js'
import { UpdatePlayerStatsDto } from './dto/update-player-stats.dto.js'
import { PlayerResponseDto } from './dto/player-response.dto.js'
import { PublicPlayerResponseDto } from './dto/public-player-response.dto.js'
import { PlayerStatsResponseDto } from './dto/player-stats-response.dto.js'
import { PlayerProfile } from './entities/player-profile.entity.js'
import { PlayerStats } from './entities/player-stats.entity.js'
import { PaginationDto } from '../common/dto/pagination.dto.js'
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js'
import { RolesGuard } from '../common/guards/roles.guard.js'
import { CurrentUser } from '../common/decorators/current-user.decorator.js'
import { OptionalAuth } from '../common/decorators/optional-auth.decorator.js'
import { Roles } from '../common/decorators/roles.decorator.js'
import { UserRole } from '../common/enums/user-role.enum.js'

// private: full data, for the owner (/me) and admins
const toResponse = (profile: PlayerProfile) =>
    plainToInstance(PlayerResponseDto, profile, { excludeExtraneousValues: true });

// public: safe fields only, for viewing other players
const toPublic = (profile: PlayerProfile) =>
    plainToInstance(PublicPlayerResponseDto, profile, { excludeExtraneousValues: true });

const toStats = (stats: PlayerStats) =>
    plainToInstance(PlayerStatsResponseDto, stats, { excludeExtraneousValues: true });

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('players')
export class PlayersController {
    constructor(private readonly playersService: PlayersService) {}

    // ---------- MY player profile (id comes from the token) ----------

    @Post('me')
    async createMe(
        @CurrentUser('sub') userId: string,
        @Body() dto: CreatePlayerProfileDto,
    ) {
        return toResponse(await this.playersService.createProfile(userId, dto));
    }

    @Get('me')
    async getMe(@CurrentUser('sub') userId: string) {
        return toResponse(await this.playersService.findByUserId(userId));
    }

    @Patch('me')
    async updateMe(
        @CurrentUser('sub') userId: string,
        @Body() dto: UpdatePlayerProfileDto,
    ) {
        return toResponse(await this.playersService.updateProfile(userId, dto));
    }

    @Delete('me')
    @HttpCode(204)
    async deleteMe(@CurrentUser('sub') userId: string) {
        await this.playersService.deleteProfile(userId);
    }

    // ---------- OTHER players (read only, public view, guests too) ----------

    @Get()
    @OptionalAuth()
    async findAll(@Query() query: PaginationDto) {
        const { items, total } = await this.playersService.findAll(query);
        return {
            items: items.map(toPublic),
            total,
            page: query.page,
            limit: query.limit,
        };
    }

    @Get(':userId')
    @OptionalAuth()
    async findOne(@Param('userId', ParseUUIDPipe) userId: string) {
        return toPublic(await this.playersService.findByUserId(userId));
    }

    // ---------- ADMIN only ----------

    @Patch(':userId')
    @Roles(UserRole.ADMIN)
    async update(
        @Param('userId', ParseUUIDPipe) userId: string,
        @Body() dto: UpdatePlayerProfileDto,
    ) {
        return toResponse(await this.playersService.updateProfile(userId, dto));
    }

    @Patch(':userId/stats')
    @Roles(UserRole.ADMIN, UserRole.MANAGER)
    async updateStats(
        @Param('userId', ParseUUIDPipe) userId: string,
        @Body() dto: UpdatePlayerStatsDto,
    ) {
        return toStats(await this.playersService.updateStats(userId, dto));
    }

    @Delete(':userId')
    @Roles(UserRole.ADMIN)
    @HttpCode(204)
    async deleteOne(@Param('userId', ParseUUIDPipe) userId: string) {
        await this.playersService.deleteProfile(userId);
    }
}