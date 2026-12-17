import { UserRole } from './enums/user-role.enum.js';

const KNOWN = new Set<unknown>(Object.values(UserRole));

/** keeps the roles this platform knows, once each; anything else (no array, 'user', 'moderator') is ignored */
export function knownRoles(roles: unknown): UserRole[] {
  return Array.isArray(roles) ? [...new Set(roles)].filter((r): r is UserRole => KNOWN.has(r)) : [];
}

/** the roles a request runs with: the ones saved in the caller's profile, none without an active profile */
export function savedRoles(profile: { isActive: boolean; roles: unknown } | null | undefined): UserRole[] {
  return profile?.isActive ? knownRoles(profile.roles) : [];
}
