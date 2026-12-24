import {
    Controller, Get, Post, Patch, Delete,
    Body, Param, Query, ParseUUIDPipe, HttpCode, HttpStatus, Res, UseGuards,
} from '@nestjs/common'
import { plainToInstance } from 'class-transformer'
import type { Response } from 'express'
import { UsersService } from './users.service.js'
import { CreateUserDto } from './dto/create-user.dto.js'
import { UpdateUserDto } from './dto/update-user.dto.js'
import { SetRolesDto } from './dto/set-roles.dto.js'
import { UserResponseDto } from './dto/user-response.dto.js'
import { PublicUserResponseDto } from './dto/public-user-response.dto.js'
import { MAX_IDS, UserQueryDto, UserStatus } from './dto/user-query.dto.js'
import { forbidden } from '../common/errors.js'
import { User } from './entities/users.entity.js'
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js'
import { RolesGuard } from '../common/guards/roles.guard.js'
import { CurrentUser } from '../common/decorators/current-user.decorator.js'
import { OptionalAuth } from '../common/decorators/optional-auth.decorator.js'
import { Roles } from '../common/decorators/roles.decorator.js'
import { UserRole } from '../common/enums/user-role.enum.js'
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js'

const toResponse = (user: User) =>
    plainToInstance(UserResponseDto, user, { excludeExtraneousValues: true });


const toPublic = (user: User) =>
    plainToInstance(PublicUserResponseDto, user, { excludeExtraneousValues: true });

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class UsersController {
    constructor(private readonly usersService: UsersService) {}

    @Post('me')
    async createMe(
        @CurrentUser() caller: JwtUser,
        @Body() dto: CreateUserDto,
    ) {
        return toResponse(await this.usersService.create(caller, dto));
    }

    // no profile yet is normal before onboarding, so 204 instead of an error the browser would log
    @Get('me')
    async getMe(@CurrentUser('sub') userId: string, @Res({ passthrough: true }) res: Response) {
        const user = await this.usersService.findActive(userId);
        if (!user) {
            res.status(HttpStatus.NO_CONTENT);
            return;
        }
        return toResponse(user);
    }

    @Patch('me')
    async updateMe(
        @CurrentUser('sub') userId: string,
        @Body() dto: UpdateUserDto,
    ) {
        return toResponse(await this.usersService.update(userId, userId, dto));
    }

    @Delete('me')
    @HttpCode(204)
    async deleteMe(@CurrentUser('sub') userId: string) {
        await this.usersService.deleteOne(userId, userId);
    }

    // ---------- OTHER people (read only, public view, guests too) ----------

    @Get()
    @OptionalAuth()
    async findAll(@Query() query: UserQueryDto, @CurrentUser() caller?: JwtUser) {
        if (query.status === UserStatus.DELETED && !caller?.roles.includes(UserRole.ADMIN)) {
            throw forbidden('forbidden', 'Only admins can list deleted users.', { required: [UserRole.ADMIN] });
        }
        query.limit ??= query.ids ? MAX_IDS : 20;
        const { items, total } = await this.usersService.findAll(query);
        return {
            items: items.map(toPublic),
            total,
            page: query.page,
            limit: query.limit,
        };
    }

    @Get(':id')
    @OptionalAuth()
    async findOne(@Param('id', ParseUUIDPipe) id: string) {
        return toPublic(await this.usersService.findOne(id));
    }

    // ---------- ADMIN only ----------

    @Patch(':id')
    @Roles(UserRole.ADMIN)
    async update(
        @CurrentUser('sub') adminId: string,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateUserDto,
    ) {
        return toResponse(await this.usersService.update(id, adminId, dto));
    }

    @Patch(':id/roles')
    @Roles(UserRole.ADMIN)
    async setRoles(
        @CurrentUser() admin: JwtUser,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: SetRolesDto,
    ) {
        return toResponse(await this.usersService.setRoles(id, admin, dto.roles));
    }

    @Delete(':id')
    @Roles(UserRole.ADMIN)
    @HttpCode(204)
    async deleteOne(
        @CurrentUser('sub') adminId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        await this.usersService.deleteOne(id, adminId);
    }

    @Patch(':id/restore')
    @Roles(UserRole.ADMIN)
    async restore(
        @CurrentUser('sub') adminId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return toResponse(await this.usersService.restore(id, adminId));
    }

}