import type { UserRole } from '../enums/user-role.enum.js';

export interface JwtUser {
  sub: string;
  email: string;
  // the roles saved in the caller's profile (user-service owns them), not the token's copy
  roles: UserRole[];
}
