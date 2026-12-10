import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { notFound } from '../common/errors.js';
import { TeamsService } from '../teams/teams.service.js';

/**
 * Service-to-service routes. NO JWT: they are excluded from the /api/competitions
 * prefix (see main.ts), and nginx only forwards /api/..., so only containers on
 * the Docker network can reach them.
 */
@Controller('internal')
export class InternalController {
  constructor(private readonly teamsService: TeamsService) {}

  // {id, name, tournamentId, leaderId, ownerId, status, isActive}; disbanded teams: isActive=false
  @Get('teams/:id')
  async getTeam(@Param('id', ParseUUIDPipe) id: string) {
    const team = await this.teamsService.findInternal(id);
    if (!team) throw notFound('team_not_found', 'Team not found.', { teamId: id });
    return team;
  }

  // the team's members (leader first), e.g. for match-service lineups
  @Get('teams/:id/members')
  async getMembers(@Param('id', ParseUUIDPipe) id: string) {
    const team = await this.teamsService.findInternal(id);
    if (!team) throw notFound('team_not_found', 'Team not found.', { teamId: id });
    return { teamId: id, tournamentId: team.tournamentId, playerIds: await this.teamsService.memberIds(id) };
  }
}
