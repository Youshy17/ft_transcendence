import { UserRole } from './enums/user-role.enum.js';

const KNOWN = new Set<unknown>(Object.values(UserRole));

/** keeps the roles this platform knows, once each; anything else (no array, 'user') is ignored */
export function knownRoles(roles: unknown): UserRole[] {
  return Array.isArray(roles) ? [...new Set(roles)].filter((r): r is UserRole => KNOWN.has(r)) : [];
}

/** the roles saved in a profile: never empty, because every account is at least a player */
export function rolesToStore(roles: unknown): UserRole[] {
  const known = knownRoles(roles);
  return known.length ? known : [UserRole.PLAYER];
}
