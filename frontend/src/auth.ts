import type { UserRole } from './api/userTypes';
import type { Viewer } from './homeNavigation';

// Shape expected by the user service. The session owner supplies this identity.
export type JwtIdentity = { sub: string; email: string; role: UserRole[] };

export type AuthState =
  | { status: 'loading' }
  | { status: 'guest' }
  | { status: 'authenticated'; accessToken: string; identity: JwtIdentity; displayName?: string };

export function viewerFor(auth: AuthState): Viewer {
  if (auth.status === 'loading') return { kind: 'loading' };
  if (auth.status === 'guest') return { kind: 'guest' };

  return {
    kind: auth.identity.role.includes('admin') ? 'admin' : 'registered',
    displayName: auth.displayName?.trim() || 'Account',
  };
}
