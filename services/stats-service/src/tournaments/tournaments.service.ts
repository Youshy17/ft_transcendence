import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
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

  // A tournament with no event yet is normal (registration, or no match played): zeros and empty lists, not 404.

  async summary(id: string) {
    const t = await this.dataSource.manager.findOneBy(Tournament, { tournamentId: id });
    const [teams, [top]] = await Promise.all([this.teams.count(id), this.topScorers(id, 1)]);
    const matchesPlayed = t?.matchesPlayed ?? 0;
    const goals = t?.goals ?? 0;
    return {
      tournamentId: id,
      name: t?.name ?? null,
      status: t?.status ?? null,
      teams,
      matchesPlayed,
      goals,
      goalsPerMatch: matchesPlayed ? Math.round((goals / matchesPlayed) * 100) / 100 : 0,
      winnerTeamId: t?.winnerTeamId ?? null,
      topScorer: top ? { userId: top.userId, goals: top.goals } : null,
    };
  }

  teamBoard(id: string, query: TeamBoardQuery): Promise<TeamStatsResponse[]> {
    return this.teams.ofTournament(id, query);
  }

  async topScorers(id: string, limit: number): Promise<LeaderboardRow[]> {
    return (await leaderboard(this.dataSource, { tournamentId: id, sort: PlayerSort.GOALS, only: 'goals', limit })).items;
  }

  async topAssists(id: string, limit: number): Promise<LeaderboardRow[]> {
    return (await leaderboard(this.dataSource, { tournamentId: id, sort: PlayerSort.ASSISTS, only: 'assists', limit })).items;
  }

  /** red cards first, then yellow cards */
  async discipline(id: string, limit: number): Promise<LeaderboardRow[]> {
    return (await leaderboard(this.dataSource, { tournamentId: id, sort: PlayerSort.RED_CARDS, only: 'cards', limit })).items;
  }
}
