import { ArrayMinSize, ArrayUnique, IsArray, IsEnum } from 'class-validator';
import { UserRole } from '../../common/enums/user-role.enum.js';

export class SetRolesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(UserRole, { each: true, message: `each role must be one of: ${Object.values(UserRole).join(', ')}` })
  roles: UserRole[];
}
