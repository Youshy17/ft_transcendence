import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { TournamentFormat, TournamentStatus } from '../../tournaments/entities/tournament.entity.js';

export class PublicPageDto {
  // the cap keeps (page - 1) * limit inside what Postgres accepts as an offset
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000)
  page: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit: number = 20;
}

export class PublicTournamentQueryDto extends PublicPageDto {
  @IsOptional() @IsEnum(TournamentStatus)
  status?: TournamentStatus;

  @IsOptional() @IsEnum(TournamentFormat)
  format?: TournamentFormat;

  /** part of the name */
  @IsOptional() @IsString()
  search?: string;
}
