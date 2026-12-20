// What the public API answers. These classes only exist for the OpenAPI documentation:
// the Swagger plugin reads their types and comments.
import { Seeding, TournamentFormat, TournamentStatus } from '../../tournaments/entities/tournament.entity.js';

export class TeamCountsDto {
  forming: number;
  pending: number;
  approved: number;
  rejected: number;
}

export class TournamentDto {
  /** @example 5f0c8a4e-6a53-4c7e-9a59-0c7b6c1f2a10 */
  id: string;
  /** @example Summer Cup */
  name: string;
  description: string | null;
  format: TournamentFormat;
  status: TournamentStatus;
  startDate: Date;
  endDate: Date | null;
  registrationDeadline: Date;
  /** true while teams can still register */
  registrationOpen: boolean;
  minTeams: number;
  maxTeams: number;
  minPlayersPerTeam: number;
  maxPlayersPerTeam: number;
  /** 1, or 2 for a home-and-away league */
  legs: number;
  /**
   * minutes in each half of a match, 1 to 45
   * @example 45
   */
  halfDurationMinutes: number;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  seeding: Seeding;
  winnerTeamId: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  /** number of teams by status */
  teams: TeamCountsDto;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class TournamentPageDto {
  items: TournamentDto[];
  total: number;
  page: number;
  limit: number;
}

export class PublicTeamDto {
  id: string;
  tournamentId: string;
  /** @example Red Lions */
  name: string;
  shortName: string | null;
  logoUrl: string | null;
  leaderId: string;
  captainId: string | null;
  seed: number | null;
  memberCount: number;
}

export class PublicTeamPageDto {
  items: PublicTeamDto[];
  total: number;
  page: number;
  limit: number;
}

export class StandingRowDto {
  rank: number;
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

export class ErrorDto {
  /** @example 404 */
  statusCode: number;
  /**
   * stable code, made for programs
   * @example tournament_not_found
   */
  error: string;
  /** made for people */
  message: string;
  details?: Record<string, unknown>;
}
