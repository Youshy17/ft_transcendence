import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { toSqlOrder } from '../common/dto/sort.dto.js';
import { TeamBoardQuery, TeamStatsResponse } from './dto.js';
import { TeamTournamentStats } from './team-tournament-stats.entity.js';
import { Team } from './team.entity.js';

type TeamInfo = { teamId: string; tournamentId: string | null; name: string | null };

/** stats is missing for a team that withdrew before its first match, or that has no event yet */
const toResponse = (team: TeamInfo, stats: TeamTournamentStats | null): TeamStatsResponse => ({
  teamId: team.teamId,
  tournamentId: team.tournamentId,
  teamName: team.name,
  played: stats?.played ?? 0,
  won: stats?.won ?? 0,
  drawn: stats?.drawn ?? 0,
  lost: stats?.lost ?? 0,
  goalsFor: stats?.goalsFor ?? 0,
  goalsAgainst: stats?.goalsAgainst ?? 0,
  goalDiff: (stats?.goalsFor ?? 0) - (stats?.goalsAgainst ?? 0),
  cleanSheets: stats?.cleanSheets ?? 0,
  yellowCards: stats?.yellowCards ?? 0,
  redCards: stats?.redCards ?? 0,
});

@Injectable()
export class TeamsService {
  constructor(private readonly dataSource: DataSource) {}

  /** a team with no event yet is normal: zeros, not 404 */
  async findOne(teamId: string): Promise<TeamStatsResponse> {
    const team = await this.dataSource.manager.findOneBy(Team, { teamId });
    if (!team) return toResponse({ teamId, tournamentId: null, name: null }, null);
    return toResponse(team, await this.dataSource.manager.findOneBy(TeamTournamentStats, { teamId }));
  }

  /** every team of the tournament, except those that withdrew before playing */
  async ofTournament(tournamentId: string, { sort, order }: TeamBoardQuery): Promise<TeamStatsResponse[]> {
    const { entities, raw } = await this.dataSource
      .getRepository(TeamTournamentStats)
      .createQueryBuilder('s')
      .leftJoin(Team, 'team', 'team.teamId = s.teamId')
      .addSelect('team.name', 'team_name')
      .addSelect('s.goalsFor - s.goalsAgainst', 'goal_diff')
      .where({ tournamentId })
      .orderBy(`s.${sort}`, toSqlOrder(order))
      .addOrderBy('goal_diff', 'DESC')
      .addOrderBy('team.name', 'ASC')
      .addOrderBy('s.teamId', 'ASC')
      .getRawAndEntities();
    return entities.map((stats, i) => toResponse({ teamId: stats.teamId, tournamentId, name: raw[i].team_name }, stats));
  }

  count(tournamentId: string): Promise<number> {
    return this.dataSource.manager.countBy(TeamTournamentStats, { tournamentId });
  }
}
