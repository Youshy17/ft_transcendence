import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { notFound } from '../common/errors.js';
import { LeaderboardRow, PlayerSort } from '../players/dto.js';
import { leaderboard } from '../players/leaderboard.js';
import { TeamBoardQuery, TeamStatsResponse } from '../teams/dto.js';
import { TeamsService } from '../teams/teams.service.js';
import { Tournament } from './tournament.entity.js';

@Injectable()
export class TournamentsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly teams: TeamsService,
  ) {}

  async summary(id: string) {
    const t = await this.getOrFail(id);
    const [teams, [top]] = await Promise.all([this.teams.count(id), this.topScorers(id, 1)]);
    return {
      tournamentId: t.tournamentId,
      name: t.name,
      status: t.status,
      teams,
      matchesPlayed: t.matchesPlayed,
      goals: t.goals,
      goalsPerMatch: t.matchesPlayed ? Math.round((t.goals / t.matchesPlayed) * 100) / 100 : 0,
      winnerTeamId: t.winnerTeamId,
      topScorer: top ? { userId: top.userId, goals: top.goals } : null,
    };
  }

  async teamBoard(id: string, query: TeamBoardQuery): Promise<TeamStatsResponse[]> {
    await this.getOrFail(id);
    return this.teams.ofTournament(id, query);
  }

  async topScorers(id: string, limit: number): Promise<LeaderboardRow[]> {
    await this.getOrFail(id);
    return (await leaderboard(this.dataSource, { tournamentId: id, sort: PlayerSort.GOALS, only: 'goals', limit })).items;
  }

  async topAssists(id: string, limit: number): Promise<LeaderboardRow[]> {
    await this.getOrFail(id);
    return (await leaderboard(this.dataSource, { tournamentId: id, sort: PlayerSort.ASSISTS, only: 'assists', limit })).items;
  }

  /** red cards first, then yellow cards */
  async discipline(id: string, limit: number): Promise<LeaderboardRow[]> {
    await this.getOrFail(id);
    return (await leaderboard(this.dataSource, { tournamentId: id, sort: PlayerSort.RED_CARDS, only: 'cards', limit })).items;
  }

  private async getOrFail(tournamentId: string): Promise<Tournament> {
    const t = await this.dataSource.manager.findOneBy(Tournament, { tournamentId });
    if (!t) throw notFound('tournament_not_found', 'No statistics for this tournament yet.', { tournamentId });
    return t;
  }
}
