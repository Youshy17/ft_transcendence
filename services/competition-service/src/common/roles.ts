import { UserRole } from './enums/user-role.enum.js';
import { forbidden } from './errors.js';
import type { JwtUser } from './interfaces/jwt-user.interface.js';

const KNOWN = new Set<unknown>(Object.values(UserRole));

/** keeps the roles this platform knows, once each; anything else (no array, 'user', 'moderator') is ignored */
export function knownRoles(roles: unknown): UserRole[] {
  return Array.isArray(roles) ? [...new Set(roles)].filter((r): r is UserRole => KNOWN.has(r)) : [];
}

export const isAdmin = (user: JwtUser | undefined) => !!user?.roles?.includes(UserRole.ADMIN);

/**
 * Who runs a tournament (settings, status, teams, seeds, bracket, results, moderators):
 * an admin, or the organizer who created it, while they still have the organizer role.
 */
export const canManage = (t: { createdById: string }, user: JwtUser | undefined) =>
  isAdmin(user) || (!!user?.roles?.includes(UserRole.ORGANIZER) && t.createdById === user.sub);

export function assertCanManage(t: { id: string; createdById: string }, user: JwtUser | undefined): void {
  if (!canManage(t, user)) {
    throw forbidden('not_tournament_organizer', 'Only an admin or the organizer who created this tournament can do this.', {
      tournamentId: t.id,
    });
  }
}
