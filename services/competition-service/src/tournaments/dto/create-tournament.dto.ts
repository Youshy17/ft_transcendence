import { Transform, Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { Seeding, TournamentFormat, TournamentGender } from '../entities/tournament.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

/**
 * Rules that compare two fields (min <= max, deadline <= start <= end)
 * are checked in TournamentsService, after the merge with the saved values.
 */
export class CreateTournamentDto {
  @Transform(trim)
  @IsString()
  @Length(3, 100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsEnum(TournamentFormat)
  format: TournamentFormat;

  /** who may play: men, women or mixed */
  @IsEnum(TournamentGender)
  gender: TournamentGender;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string | null;

  @IsDateString()
  registrationDeadline: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(2) @Max(64)
  minTeams?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(2) @Max(64)
  maxTeams?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  minPlayersPerTeam?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  maxPlayersPerTeam?: number;

  // league only; a knockout has 1 leg
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2)
  legs?: number;

  /** minutes in each half of a match, 1 to 45 (45 when left out) */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(45)
  halfDurationMinutes?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10)
  pointsWin?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10)
  pointsDraw?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10)
  pointsLoss?: number;

  @IsOptional()
  @IsEnum(Seeding)
  seeding?: Seeding;
}
