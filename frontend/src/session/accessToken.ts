import type { GlobalRole, SessionIdentity } from '../auth';

const globalRoles: readonly string[] = ['admin', 'player', 'organizer'] satisfies GlobalRole[];

function isGlobalRole(value: unknown): value is GlobalRole {
  return typeof value === 'string' && globalRoles.includes(value);
}

function decodeSegment(segment: string): unknown {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

export type AccessTokenClaims = { identity: SessionIdentity; expiresAt: number };

// Reads the claims for display and refresh timing. It does not verify the signature: the services do.
export function readAccessToken(token: string): AccessTokenClaims | null {
  const segment = token.split('.')[1];
  if (!segment) return null;

  try {
    const payload = decodeSegment(segment);
    if (!payload || typeof payload !== 'object') return null;
    const { sub, email, roles, exp } = payload as Record<string, unknown>;
    if (typeof sub !== 'string' || typeof email !== 'string' || typeof exp !== 'number') return null;

    return {
      identity: { sub, email, roles: Array.isArray(roles) ? roles.filter(isGlobalRole) : [] },
      expiresAt: exp * 1000,
    };
  } catch {
    return null;
  }
}
