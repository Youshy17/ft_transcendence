import type { UserRole } from '../enums/user-role.enum.js';

export interface JwtUser {
  sub: string;
  email: string;
  // the token's "roles" claim, keeping only the roles this platform knows
  roles: UserRole[];
}
