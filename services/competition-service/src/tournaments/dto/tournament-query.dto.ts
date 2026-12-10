import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { TournamentFormat, TournamentStatus } from '../entities/tournament.entity.js';

export class TournamentQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(TournamentStatus)
  status?: TournamentStatus;

  @IsOptional()
  @IsEnum(TournamentFormat)
  format?: TournamentFormat;
}
