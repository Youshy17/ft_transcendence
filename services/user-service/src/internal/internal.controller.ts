import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common'
import { notFound } from '../common/errors.js'
import { FriendshipsService } from '../friendships/friendships.service.js'
import { PlayersService } from '../players/players.service.js'

/**
 * Service-to-service routes. NO JWT: they are excluded from the /api/users
 * prefix (see main.ts), and Caddy only forwards /api/..., so only containers
 * on the Docker network can reach them.
 */
@Controller('internal')
export class InternalController {
    constructor(
        private readonly playersService: PlayersService,
        private readonly friendshipsService: FriendshipsService,
    ) {}

    // competition-service: does this player have a profile, and which gender (create a team, invite, join)?
    @Get('players/:userId')
    async getPlayer(@Param('userId', ParseUUIDPipe) userId: string) {
        const player = await this.playersService.findInternal(userId);
        if (!player) throw notFound('player_not_found', 'This user has no active player profile.', { userId });
        return player;
    }

    // The next two were for chat-service, which the team removed (19 December): nothing calls them today.

    // chat-service: who to tell when this user goes online or offline
    @Get('users/:id/friend-ids')
    async getFriendIds(@Param('id', ParseUUIDPipe) userId: string) {
        return { userId, friendIds: await this.friendshipsService.findFriendIds(userId) };
    }

    // chat-service: can these two people chat? The order of the ids does not matter
    @Get('blocks/:userA/:userB')
    getBlock(@Param('userA', ParseUUIDPipe) userA: string, @Param('userB', ParseUUIDPipe) userB: string) {
        return this.friendshipsService.findBlock(userA, userB);
    }
}
