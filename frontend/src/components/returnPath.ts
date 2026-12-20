// Where to go back to after logging in, registering or completing the profile.
export type SignInState = { from?: string };

// Only same-site paths are followed. The browser resolves the path first: '/\evil.example' and
// '/.//evil.example' look like paths, but lead to another site.
export function safePath(path: unknown): string | undefined {
  if (typeof path !== 'string' || !path.startsWith('/')) return undefined;
  try {
    const url = new URL(path, window.location.origin);
    if (url.origin !== window.location.origin || url.pathname.startsWith('//')) return undefined;
    return url.pathname + url.search + url.hash;
  } catch {
    return undefined;
  }
}

export function returnPath(state: unknown): string | undefined {
  return safePath((state as SignInState | null)?.from);
}

// The log-in pages: the path is in the navigation state, or in ?returnTo= when Google sent the browser back.
export function signInReturnPath({ state, search }: { state: unknown; search: string }): string | undefined {
  return returnPath(state) ?? safePath(new URLSearchParams(search).get('returnTo'));
}

export const CREATE_TOURNAMENT_PATH = '/account/tournaments/new';
