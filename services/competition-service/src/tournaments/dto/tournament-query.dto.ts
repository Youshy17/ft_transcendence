import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { SortOrder } from '../../common/dto/sort.dto.js';
import { TournamentFormat, TournamentGender, TournamentStatus } from '../entities/tournament.entity.js';

export enum TournamentSort {
  START_DATE = 'startDate',
  CREATED_AT = 'createdAt',
  NAME = 'name',
}

export class TournamentQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(TournamentStatus)
  status?: TournamentStatus;

  @IsOptional()
  @IsEnum(TournamentFormat)
  format?: TournamentFormat;

  @IsOptional()
  @IsEnum(TournamentGender)
  gender?: TournamentGender;

  @IsOptional()
  @IsEnum(TournamentSort)
  sort: TournamentSort = TournamentSort.START_DATE;

  @IsOptional()
  @IsEnum(SortOrder)
  order: SortOrder = SortOrder.ASC;
}
