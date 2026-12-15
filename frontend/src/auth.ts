import type { Viewer } from './homeNavigation';

// The account roles auth-service puts in the access token (`roles` claim). Every account is a player;
// an admin gives 'organizer', but competition-service does not use it yet: only admins run tournaments.
export type GlobalRole = 'admin' | 'player' | 'organizer';

// Read from the access token for display only. Every service verifies the token itself.
export type SessionIdentity = { sub: string; email: string; roles: GlobalRole[] };

export type AuthState =
  | { status: 'loading' }
  | { status: 'guest' }
  | { status: 'authenticated'; accessToken: string; identity: SessionIdentity; displayName?: string };

export function viewerFor(auth: AuthState): Viewer {
  if (auth.status === 'loading') return { kind: 'loading' };
  if (auth.status === 'guest') return { kind: 'guest' };

  const admin = auth.identity.roles.includes('admin');
  return {
    kind: admin ? 'admin' : 'registered',
    displayName: auth.displayName?.trim() || 'Account',
    canOrganize: admin,
  };
}
