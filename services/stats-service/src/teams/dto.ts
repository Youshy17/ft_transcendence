import { IsEnum, IsOptional } from 'class-validator';
import { SortOrder } from '../common/dto/sort.dto.js';

export enum TeamSort {
  GOALS_FOR = 'goalsFor',
  GOALS_AGAINST = 'goalsAgainst',
  WON = 'won',
  CLEAN_SHEETS = 'cleanSheets',
}

export class TeamBoardQuery {
  @IsOptional() @IsEnum(TeamSort)
  sort: TeamSort = TeamSort.GOALS_FOR;

  @IsOptional() @IsEnum(SortOrder)
  order: SortOrder = SortOrder.DESC;
}

export interface TeamStatsResponse {
  teamId: string;
  tournamentId: string | null; // null when the team has no event yet
  teamName: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
}
