import {
    Controller, Get, Post, Patch, Delete,
    Body, Param, Query, ParseUUIDPipe, HttpCode, HttpStatus, Res, UseGuards,
} from '@nestjs/common'
import { plainToInstance } from 'class-transformer'
import type { Response } from 'express'
import { PlayersService } from './players.service.js'
import { CreatePlayerProfileDto } from './dto/create-player-profile.dto.js'
import { UpdatePlayerProfileDto } from './dto/update-player-profile.dto.js'
import { PlayerResponseDto } from './dto/player-response.dto.js'
import { PublicPlayerResponseDto } from './dto/public-player-response.dto.js'
import { PlayerProfile } from './entities/player-profile.entity.js'
import { PlayerQueryDto } from './dto/player-query.dto.js'
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js'
import { RolesGuard } from '../common/guards/roles.guard.js'
import { CurrentUser } from '../common/decorators/current-user.decorator.js'
import { OptionalAuth } from '../common/decorators/optional-auth.decorator.js'
import { Roles } from '../common/decorators/roles.decorator.js'
import { UserRole } from '../common/enums/user-role.enum.js'

const toResponse = (profile: PlayerProfile) =>
    plainToInstance(PlayerResponseDto, profile, { excludeExtraneousValues: true });

const toPublic = (profile: PlayerProfile) =>
    plainToInstance(PublicPlayerResponseDto, profile, { excludeExtraneousValues: true });

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('players')
export class PlayersController {
    constructor(private readonly playersService: PlayersService) {}

    @Post('me')
    async createMe(
        @CurrentUser('sub') userId: string,
        @Body() dto: CreatePlayerProfileDto,
    ) {
        return toResponse(await this.playersService.createProfile(userId, dto));
    }

    // having no player profile is normal, so 204 instead of an error the browser would log
    @Get('me')
    async getMe(@CurrentUser('sub') userId: string, @Res({ passthrough: true }) res: Response) {
        const profile = await this.playersService.findActiveByUserId(userId);
        if (!profile) {
            res.status(HttpStatus.NO_CONTENT);
            return;
        }
        return toResponse(profile);
    }

    @Patch('me')
    async updateMe(
        @CurrentUser('sub') userId: string,
        @Body() dto: UpdatePlayerProfileDto,
    ) {
        return toResponse(await this.playersService.updateProfile(userId, userId, dto));
    }

    @Delete('me')
    @HttpCode(204)
    async deleteMe(@CurrentUser('sub') userId: string) {
        await this.playersService.deleteProfile(userId, userId);
    }

    // ---------- OTHER players (read only, public view, guests too) ----------

    @Get()
    @OptionalAuth()
    async findAll(@Query() query: PlayerQueryDto) {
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
        @CurrentUser('sub') adminId: string,
        @Param('userId', ParseUUIDPipe) userId: string,
        @Body() dto: UpdatePlayerProfileDto,
    ) {
        return toResponse(await this.playersService.updateProfile(userId, adminId, dto, true));
    }

    @Delete(':userId')
    @Roles(UserRole.ADMIN)
    @HttpCode(204)
    async deleteOne(
        @CurrentUser('sub') adminId: string,
        @Param('userId', ParseUUIDPipe) userId: string,
    ) {
        await this.playersService.deleteProfile(userId, adminId);
    }
}