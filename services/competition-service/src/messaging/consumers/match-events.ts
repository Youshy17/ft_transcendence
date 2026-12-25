import { plainToInstance, Type } from 'class-transformer';
import { IsBoolean, IsDate, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, validateSync } from 'class-validator';
import { DecidedBy } from '../../brackets/fixture.types.js';
import { BadMessageError } from '../rabbit.service.js';

// The fields competition-service uses; match-service sends more, which are ignored.

export class MatchStartedEvent {
  @IsUUID()
  eventId: string;

  // = fixture id
  @IsUUID()
  matchId: string;

  @IsOptional() @IsUUID()
  actorId?: string | null;
}

export class MatchFinishedEvent extends MatchStartedEvent {
  @IsOptional() @IsUUID()
  homeTeamId?: string;

  @IsOptional() @IsUUID()
  awayTeamId?: string;

  @IsInt() @Min(0) @Max(99)
  homeScore: number;

  @IsInt() @Min(0) @Max(99)
  awayScore: number;

  // null for a league draw
  @IsOptional() @IsUUID()
  winnerTeamId?: string | null;

  @IsOptional() @IsEnum(DecidedBy)
  decidedBy?: DecidedBy | null;
}

/** a finished match was corrected: the new result, which replaces the one from match.finished */
export class MatchResultCorrectedEvent extends MatchStartedEvent {
  @IsUUID()
  homeTeamId: string;

  @IsUUID()
  awayTeamId: string;

  @IsInt() @Min(0) @Max(99)
  homeScore: number;

  @IsInt() @Min(0) @Max(99)
  awayScore: number;

  @IsOptional() @IsUUID()
  winnerTeamId?: string | null;

  @IsOptional() @IsEnum(DecidedBy)
  decidedBy?: DecidedBy | null;

  @IsOptional() @IsBoolean()
  awarded?: boolean;

  @IsOptional() @IsString() @MaxLength(500)
  reason?: string | null;

  @Type(() => Date) @IsDate()
  correctedAt: Date;
}

export function parseEvent<T extends object>(type: new () => T, raw: unknown): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadMessageError('not an object');
  const event = plainToInstance(type, raw);
  const [error] = validateSync(event);
  if (error) throw new BadMessageError(Object.values(error.constraints ?? {})[0] ?? `${error.property} is invalid`);
  return event;
}
