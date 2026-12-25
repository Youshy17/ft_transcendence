import { plainToInstance, Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min,
  ValidateNested, ValidationError, validateSync,
} from 'class-validator';
import { Card } from '../ledger/applied-match-event.entity.js';
import { BadMessageError } from './rabbit.service.js';

// Only the fields stats-service uses; anything else the publishers send is ignored.

class BaseEvent {
  @IsUUID()
  eventId: string;

  @IsDateString()
  occurredAt: string;
}

// ================= competition.* =================

export class TournamentEvent extends BaseEvent {
  @IsUUID()
  tournamentId: string;
}

export class TournamentApprovedEvent extends TournamentEvent {
  @IsString() @IsNotEmpty() @MaxLength(255)
  name: string;

  @IsOptional() @IsString() @MaxLength(50)
  format?: string | null;
}

export class TournamentUpdatedEvent extends TournamentEvent {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(255)
  name?: string;
}

export class TournamentCompletedEvent extends TournamentEvent {
  @IsOptional() @IsUUID()
  winnerTeamId?: string | null;
}

export class TournamentWinnerChangedEvent extends TournamentEvent {
  @IsUUID()
  winnerTeamId: string;
}

export class TeamEvent extends BaseEvent {
  @IsUUID()
  teamId: string;
}

export class TeamUpdatedEvent extends TeamEvent {
  @IsString() @IsNotEmpty() @MaxLength(255)
  name: string;
}

export class TeamRegisteredEvent extends TeamUpdatedEvent {
  @IsUUID()
  tournamentId: string;

  @IsArray() @IsUUID(undefined, { each: true })
  players: string[];
}

// ================= match.* =================

export class MatchEvent extends BaseEvent {
  @IsUUID()
  matchId: string;

  @IsUUID()
  tournamentId: string;
}

class Lineup {
  // the bench is not read: a substitute counts only after coming on
  @IsArray() @IsUUID(undefined, { each: true })
  starters: string[];
}

class Lineups {
  @IsNotEmpty() @ValidateNested() @Type(() => Lineup)
  home: Lineup;

  @IsNotEmpty() @ValidateNested() @Type(() => Lineup)
  away: Lineup;
}

export class MatchStartedEvent extends MatchEvent {
  @IsUUID()
  homeTeamId: string;

  @IsUUID()
  awayTeamId: string;

  @IsNotEmpty() @ValidateNested() @Type(() => Lineups)
  lineups: Lineups;
}

/** matchEventId = the goal, card or substitution; eventId = this message */
class TimelineEvent extends MatchEvent {
  @IsUUID()
  matchEventId: string;
}

export class GoalScoredEvent extends TimelineEvent {
  // the team that gets the goal, also for an own goal
  @IsUUID()
  teamId: string;

  // the scorer; for an own goal, a player of the other team
  @IsUUID()
  playerId: string;

  @IsOptional() @IsUUID()
  assistPlayerId?: string | null;

  @IsOptional() @IsBoolean()
  ownGoal?: boolean;
}

export class CardGivenEvent extends TimelineEvent {
  @IsUUID()
  teamId: string;

  @IsUUID()
  playerId: string;

  @IsEnum(Card)
  card: Card;
}

export class SubstitutionEvent extends TimelineEvent {
  @IsUUID()
  teamId: string;

  @IsUUID()
  playerInId: string;
}

export class EventDeletedEvent extends TimelineEvent {
  @IsIn(['goal', 'card', 'substitution'])
  type: 'goal' | 'card' | 'substitution';
}

export class MatchFinishedEvent extends MatchEvent {
  @IsUUID()
  homeTeamId: string;

  @IsUUID()
  awayTeamId: string;

  // without the goals of a penalty shoot-out
  @IsInt() @Min(0) @Max(99)
  homeScore: number;

  @IsInt() @Min(0) @Max(99)
  awayScore: number;

  // null for a league draw
  @IsOptional() @IsUUID()
  winnerTeamId?: string | null;
}

/** the result before the correction, for a match counted before match_results existed */
class PreviousResult {
  @IsInt() @Min(0) @Max(99)
  homeScore: number;

  @IsInt() @Min(0) @Max(99)
  awayScore: number;

  @IsOptional() @IsUUID()
  winnerTeamId?: string | null;
}

export class MatchResultCorrectedEvent extends MatchFinishedEvent {
  @ValidateNested() @Type(() => PreviousResult)
  previous: PreviousResult;
}

// ================= parsing =================

const firstProblem = (e: ValidationError): string =>
  Object.values(e.constraints ?? {})[0] ?? (e.children?.length ? `${e.property}: ${firstProblem(e.children[0])}` : `${e.property} is invalid`);

export function parseEvent<T extends object>(type: new () => T, raw: unknown): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadMessageError('not an object');
  const event = plainToInstance(type, raw);
  const [error] = validateSync(event);
  if (error) throw new BadMessageError(firstProblem(error));
  return event;
}
