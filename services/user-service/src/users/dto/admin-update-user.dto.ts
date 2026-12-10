import { PartialType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto.js';
import { IsEnum, IsOptional, IsArray, ArrayUnique } from 'class-validator';
import { UserRole } from '../../common/enums/user-role.enum.js';

export class AdminUpdateUserDto extends PartialType(CreateUserDto, { skipNullProperties: false }) {
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(UserRole, { each: true })
  role?: UserRole[];
}