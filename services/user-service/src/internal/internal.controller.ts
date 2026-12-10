import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common'
import { notFound } from '../common/errors.js'
import { PlayersService } from '../players/players.service.js'

/**
 * Service-to-service routes. NO JWT: they are excluded from the /api/users
 * prefix (see main.ts), and nginx only forwards /api/..., so only containers
 * on the Docker network can reach them.
 */
@Controller('internal')
export class InternalController {
    constructor(private readonly playersService: PlayersService) {}

    // competition-service: does this player have a profile (create a team, invite, join)?
    @Get('players/:userId')
    async getPlayer(@Param('userId', ParseUUIDPipe) userId: string) {
        const player = await this.playersService.findInternal(userId);
        if (!player) throw notFound('player_not_found', 'This user has no active player profile.', { userId });
        return player;
    }
}
