import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { SortOrder } from '../../common/dto/sort.dto.js';
import { PlayerPosition } from '../../common/enums/player-position.enum.js';

export enum PlayerSort {
  CREATED_AT = 'createdAt',
  JERSEY_NUMBER = 'jerseyNumber',
}

export class PlayerQueryDto extends PaginationDto {
  @IsOptional() @IsEnum(PlayerPosition)
  position?: PlayerPosition;

  @IsOptional() @IsEnum(PlayerSort)
  sort: PlayerSort = PlayerSort.CREATED_AT;

  // default: newest first, or the smallest number first
  @IsOptional() @IsEnum(SortOrder)
  order?: SortOrder;
}
