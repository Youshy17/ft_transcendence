import { UserRole } from './enums/user-role.enum.js';
import type { JwtUser } from './interfaces/jwt-user.interface.js';

export const isAdmin = (user: JwtUser | undefined) => !!user?.role?.includes(UserRole.ADMIN);
