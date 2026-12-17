import { ArrayMinSize, ArrayUnique, IsArray, IsEnum } from 'class-validator';
import { UserRole } from '../../common/enums/user-role.enum.js';

/** PATCH /:id/roles: the full new list, which replaces the saved one */
export class SetRolesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(UserRole, { each: true, message: `each role must be one of: ${Object.values(UserRole).join(', ')}` })
  roles: UserRole[];
}
