import {
    Body, Controller, Delete, Get, HttpCode, Param,
    ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common'
import { plainToInstance } from 'class-transformer'
import { FriendshipsService } from './friendships.service.js'
import { SendFriendRequestDto } from './dto/send-friend-request.dto.js'
import { FriendRequestResponseDto } from './dto/friend-request-response.dto.js'
import { FriendResponseDto } from './dto/friend-response.dto.js'
import { BlockedUserResponseDto } from './dto/blocked-user-response.dto.js'
import { Friendship } from './entities/friendship.entity.js'
import { User } from '../users/entities/users.entity.js'
import { PaginationDto } from '../common/dto/pagination.dto.js'
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js'
import { CurrentUser } from '../common/decorators/current-user.decorator.js'

const toRequestResponse = (friendship: Friendship) =>
    plainToInstance(FriendRequestResponseDto, friendship, { excludeExtraneousValues: true });

const toFriendResponse = (item: { friend: User; since: Date | null; online: boolean | null }) =>
    plainToInstance(FriendResponseDto, item, { excludeExtraneousValues: true });

const toBlockedResponse = (item: { blockedUser: User; blockedAt: Date | null }) =>
    plainToInstance(BlockedUserResponseDto, item, { excludeExtraneousValues: true });

@UseGuards(JwtAuthGuard)
@Controller('friends')
export class FriendshipsController {
    constructor(private readonly friendshipsService: FriendshipsService) {}

    // ---------- FRIENDS ----------

    @Get()
    async findFriends(
        @CurrentUser('sub') userId: string,
        @Query() query: PaginationDto,
    ) {
        const { items, total } = await this.friendshipsService.findFriends(userId, query);
        return {
            items: items.map(toFriendResponse),
            total,
            page: query.page,
            limit: query.limit,
        };
    }

    @Get('relationship/:userId')
    relationship(
        @CurrentUser('sub') userId: string,
        @Param('userId', ParseUUIDPipe) otherId: string,
    ) {
        return this.friendshipsService.relationship(userId, otherId);
    }

    // ---------- REQUESTS ----------

    @Post('requests')
    async sendRequest(
        @CurrentUser('sub') userId: string,
        @Body() dto: SendFriendRequestDto,
    ) {
        return toRequestResponse(await this.friendshipsService.sendRequest(userId, dto));
    }

    @Get('requests/incoming')
    async incoming(
        @CurrentUser('sub') userId: string,
        @Query() query: PaginationDto,
    ) {
        const { items, total } = await this.friendshipsService.findIncoming(userId, query);
        return {
            items: items.map(toRequestResponse),
            total,
            page: query.page,
            limit: query.limit,
        };
    }

    @Get('requests/outgoing')
    async outgoing(
        @CurrentUser('sub') userId: string,
        @Query() query: PaginationDto,
    ) {
        const { items, total } = await this.friendshipsService.findOutgoing(userId, query);
        return {
            items: items.map(toRequestResponse),
            total,
            page: query.page,
            limit: query.limit,
        };
    }

    @Patch('requests/:id/accept')
    async accept(
        @CurrentUser('sub') userId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return toRequestResponse(await this.friendshipsService.accept(userId, id));
    }

    @Patch('requests/:id/reject')
    async reject(
        @CurrentUser('sub') userId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return toRequestResponse(await this.friendshipsService.reject(userId, id));
    }

    @Patch('requests/:id/reopen')
    async reopen(
        @CurrentUser('sub') userId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return toRequestResponse(await this.friendshipsService.reopen(userId, id));
    }

    @Delete('requests/:id')
    @HttpCode(204)
    async cancel(
        @CurrentUser('sub') userId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        await this.friendshipsService.cancel(userId, id);
    }

    // ---------- BLOCKS ----------

    @Get('blocks')
    async findBlocked(
        @CurrentUser('sub') userId: string,
        @Query() query: PaginationDto,
    ) {
        const { items, total } = await this.friendshipsService.findBlocked(userId, query);
        return {
            items: items.map(toBlockedResponse),
            total,
            page: query.page,
            limit: query.limit,
        };
    }

    @Post('blocks/:userId')
    @HttpCode(204)
    async block(
        @CurrentUser('sub') userId: string,
        @Param('userId', ParseUUIDPipe) targetId: string,
    ) {
        await this.friendshipsService.block(userId, targetId);
    }

    @Delete('blocks/:userId')
    @HttpCode(204)
    async unblock(
        @CurrentUser('sub') userId: string,
        @Param('userId', ParseUUIDPipe) targetId: string,
    ) {
        await this.friendshipsService.unblock(userId, targetId);
    }

    // ---------- UNFRIEND (keep this one last) ----------

    @Delete(':userId')
    @HttpCode(204)
    async unfriend(
        @CurrentUser('sub') userId: string,
        @Param('userId', ParseUUIDPipe) friendId: string,
    ) {
        await this.friendshipsService.unfriend(userId, friendId);
    }
}