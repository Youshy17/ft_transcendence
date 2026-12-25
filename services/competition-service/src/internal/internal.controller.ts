import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { BracketsService } from '../brackets/brackets.service.js';
import { notFound } from '../common/errors.js';
import { ModeratorsService } from '../moderators/moderators.service.js';
import { TeamsService } from '../teams/teams.service.js';

/**
 * Routes for other services, without a token. They sit outside the /api/competitions prefix (see main.ts)
 * and Caddy only forwards /api/..., so only containers on the Docker network can reach them.
 */
@Controller('internal')
export class InternalController {
  constructor(
    private readonly teamsService: TeamsService,
    private readonly moderators: ModeratorsService,
    private readonly brackets: BracketsService,
  ) {}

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

  // may this user run the tournament's matches, and did they create it? (match-service; admins and
  // the organizer role are known from the token)
  @Get('tournaments/:id/moderators/:userId')
  async isModerator(@Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string) {
    const [isModerator, isOrganizer] = await Promise.all([
      this.moderators.isModerator(id, userId),
      this.moderators.isCreator(id, userId),
    ]);
    return { isModerator, isOrganizer };
  }

  // match-service re-creates a lost match from this, and checks the next match before a correction
  @Get('fixtures/:id')
  getFixture(@Param('id', ParseUUIDPipe) id: string) {
    return this.brackets.findInternal(id);
  }
}
