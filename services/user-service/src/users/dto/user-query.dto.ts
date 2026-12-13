import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto.js';
import { SortOrder } from '../../common/dto/sort.dto.js';

export const MAX_IDS = 50;

export enum UserSort {
  USERNAME = 'username',
  CREATED_AT = 'createdAt',
}

export enum UserStatus {
  ACTIVE = 'active',
  DELETED = 'deleted',   // admins only
}

// ids=a,b,c -> [a, b, c]; "ids=" -> [] (nobody, not everybody)
const toList = ({ value }: { value: unknown }) =>
  value === undefined ? value : [value].flat().flatMap((v) => String(v).split(',')).filter(Boolean);

export class UserQueryDto extends PaginationDto {
  // all the ids fit on one page unless the caller sets a limit
  override limit: number = undefined;

  @IsOptional() @Transform(toList) @ArrayMaxSize(MAX_IDS) @IsUUID('all', { each: true })
  ids?: string[];

  @IsOptional() @IsString()
  nationality?: string;

  @IsOptional() @IsEnum(UserSort)
  sort: UserSort = UserSort.CREATED_AT;

  // default: newest first, or A to Z
  @IsOptional() @IsEnum(SortOrder)
  order?: SortOrder;

  @IsOptional() @IsEnum(UserStatus)
  status: UserStatus = UserStatus.ACTIVE;
}
