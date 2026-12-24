import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { SortOrder } from '../../common/dto/sort.dto.js';
import { Gender } from '../../common/enums/gender.enum.js';

export const MAX_IDS = 50;

export enum UserSort {
  USERNAME = 'username',
  CREATED_AT = 'createdAt',
}

export enum UserStatus {
  ACTIVE = 'active',
  DELETED = 'deleted',
}

const toList = ({ value }: { value: unknown }) =>
  value === undefined ? value : [value].flat().flatMap((v) => String(v).split(',')).filter(Boolean);

export class UserQueryDto extends PaginationDto {
  override limit: number = undefined;

  @IsOptional() @Transform(toList) @ArrayMaxSize(MAX_IDS) @IsUUID('all', { each: true })
  ids?: string[];

  @IsOptional() @IsString()
  nationality?: string;

  // only users whose player profile has this gender (to invite players to a men's or women's team)
  @IsOptional() @IsEnum(Gender)
  gender?: Gender;

  @IsOptional() @IsEnum(UserSort)
  sort: UserSort = UserSort.CREATED_AT;

  @IsOptional() @IsEnum(SortOrder)
  order?: SortOrder;

  @IsOptional() @IsEnum(UserStatus)
  status: UserStatus = UserStatus.ACTIVE;
}
