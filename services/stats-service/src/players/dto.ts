import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationDto } from '../common/dto/pagination.dto.js';
import { SortOrder } from '../common/dto/sort.dto.js';

export enum PlayerSort {
  GOALS = 'goals',
  ASSISTS = 'assists',
  MATCHES_PLAYED = 'matchesPlayed',
  YELLOW_CARDS = 'yellowCards',
  RED_CARDS = 'redCards',
}

export class PlayerQuery {
  @IsOptional() @IsUUID()
  tournamentId?: string;
}

export class PlayerBoardQuery extends PaginationDto {
  @IsOptional() @IsUUID()
  tournamentId?: string;

  @IsOptional() @IsUUID()
  teamId?: string;

  @IsOptional() @IsEnum(PlayerSort)
  sort: PlayerSort = PlayerSort.GOALS;

  @IsOptional() @IsEnum(SortOrder)
  order: SortOrder = SortOrder.DESC;
}

export interface Counters {
  matchesPlayed: number;
  starts: number;
  goals: number;
  ownGoals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
}

export interface PlayerStatsResponse {
  userId: string;
  totals: Counters;
  byTournament: ({ tournamentId: string; teamId: string | null; teamName: string | null } & Counters)[];
}

/** tournamentId, teamId and teamName are null in a career leaderboard: a player has one team per tournament */
export interface LeaderboardRow extends Counters {
  rank: number;
  userId: string;
  tournamentId: string | null;
  teamId: string | null;
  teamName: string | null;
}
