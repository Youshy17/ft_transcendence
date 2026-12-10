import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common'
import { PlayersService } from '../players/players.service.js'

/**
 * Service-to-service routes. NO JWT: they are excluded from the /api/users
 * prefix (see main.ts), and nginx only forwards /api/..., so only containers
 * on the Docker network can reach them.
 */
@Controller('internal')
export class InternalController {
    constructor(private readonly playersService: PlayersService) {}

    // used by competition-service: who plays in this team (roster check, captain check)
    @Get('teams/:teamId/players')
    async getTeamPlayers(@Param('teamId', ParseUUIDPipe) teamId: string) {
        const playerIds = await this.playersService.findPlayerIdsByTeam(teamId);
        return { teamId, playerIds };
    }
}
