import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Team } from '../teams/team.entity.js';
import { Tournament } from '../tournaments/tournament.entity.js';
import { Counters, PlayerBoardQuery, PlayerStatsResponse } from './dto.js';
import { leaderboard } from './leaderboard.js';
import { PlayerTournamentStats } from './player-tournament-stats.entity.js';

const toCounters = (p: Counters): Counters => ({
  matchesPlayed: p.matchesPlayed,
  starts: p.starts,
  goals: p.goals,
  ownGoals: p.ownGoals,
  assists: p.assists,
  yellowCards: p.yellowCards,
  redCards: p.redCards,
});

const ZERO: Counters = { matchesPlayed: 0, starts: 0, goals: 0, ownGoals: 0, assists: 0, yellowCards: 0, redCards: 0 };

const sum = (rows: Counters[]): Counters =>
  rows.reduce((total, row) => {
    for (const key of Object.keys(total) as (keyof Counters)[]) total[key] += row[key];
    return total;
  }, { ...ZERO });

@Injectable()
export class PlayersService {
  constructor(private readonly dataSource: DataSource) {}

  /** latest tournament first. An unknown player is one who has not played yet: zeros, not 404 */
  async findOne(userId: string, tournamentId?: string): Promise<PlayerStatsResponse> {
    const { entities, raw } = await this.dataSource
      .getRepository(PlayerTournamentStats)
      .createQueryBuilder('p')
      .leftJoin(Team, 'team', 'team.teamId = p.teamId')
      .leftJoin(Tournament, 't', 't.tournamentId = p.tournamentId')
      .addSelect('team.name', 'team_name')
      .where({ userId, ...(tournamentId && { tournamentId }) })
      .orderBy('t.startedAt', 'DESC', 'NULLS FIRST')
      .addOrderBy('p.tournamentId')
      .getRawAndEntities();
    const byTournament = entities.map((p, i) => ({
      tournamentId: p.tournamentId,
      teamId: p.teamId,
      teamName: raw[i].team_name as string | null,
      ...toCounters(p),
    }));
    return { userId, totals: sum(byTournament.map(toCounters)), byTournament };
  }

  async board({ page, limit, ...filters }: PlayerBoardQuery) {
    const { items, total } = await leaderboard(this.dataSource, { ...filters, limit, offset: (page - 1) * limit });
    return { items, total, page, limit };
  }
}
