import type { Viewer } from './homeNavigation';

// The account roles in the access token (`roles` claim). user-service owns them and an admin changes them;
// auth-service copies them into the next token. An organizer runs the tournaments they created, an admin all of them.
export type GlobalRole = 'admin' | 'player' | 'organizer';

// Read from the access token for display only. Every service verifies the token itself.
export type SessionIdentity = { sub: string; email: string; roles: GlobalRole[] };

export type AuthState =
  | { status: 'loading' }
  | { status: 'guest' }
  | { status: 'authenticated'; accessToken: string; identity: SessionIdentity; displayName?: string; avatarUrl?: string };

export function viewerFor(auth: AuthState): Viewer {
  if (auth.status === 'loading') return { kind: 'loading' };
  if (auth.status === 'guest') return { kind: 'guest' };

  const admin = auth.identity.roles.includes('admin');
  return {
    kind: admin ? 'admin' : 'registered',
    displayName: auth.displayName?.trim() || 'Account',
    avatarUrl: auth.avatarUrl,
    canOrganize: admin || auth.identity.roles.includes('organizer'),
  };
}
