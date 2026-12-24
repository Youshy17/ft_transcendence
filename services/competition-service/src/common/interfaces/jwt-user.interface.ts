import type { UserRole } from '../enums/user-role.enum.js';

export interface JwtUser {
  sub: string;
  email: string;
  roles: UserRole[];
}
