import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { TeamStatus } from '../entities/team.entity.js';

export class TeamQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(TeamStatus)
  status?: TeamStatus;

  // true -> only teams a player can still join (roster open and not full)
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  hasSpace?: boolean;
}
