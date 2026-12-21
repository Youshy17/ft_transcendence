// Remembers in this browser that a login cookie may exist (the cookie itself is HttpOnly: the page cannot see it).
// Without the hint, a page load skips the refresh request a guest could only fail, so the console stays clear.
// It decides nothing on its own: the refresh request still checks the cookie whenever the hint is set.
const KEY = 'pitch:signed-in';

export function maybeSignedIn(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true; // storage blocked: ask the server, as before
  }
}

export function rememberSignedIn(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // storage blocked: every page load asks the server
  }
}
