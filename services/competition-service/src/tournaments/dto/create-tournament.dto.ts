import { Transform, Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { TournamentFormat } from '../entities/tournament.entity.js';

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
}
