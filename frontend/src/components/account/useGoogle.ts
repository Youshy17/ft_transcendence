import { useEffect, useState } from 'react';
import { rememberSignedIn } from '../../session/signedInHint';

// Opens Google to log in, register or (link) connect Google to the signed-in account. auth-service redirects to Google,
// which comes back to /auth/callback, /login/2fa or /login?error=.
export function useGoogle({ returnTo, link = false }: { returnTo: string; link?: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Going back from Google can restore this page as it was left, still waiting.
  useEffect(() => {
    const ready = () => setPending(false);
    window.addEventListener('pageshow', ready);
    return () => window.removeEventListener('pageshow', ready);
  }, []);

  const start = async () => {
    setPending(true);
    setError(null);
    const path = `/api/auth/oauth/google?${new URLSearchParams({ returnTo, ...(link && { link: '1' }) })}`;
    try {
      // When Google is not set up the service answers with JSON instead of a redirect. Ask before leaving the page.
      const answer = await fetch(path, { redirect: 'manual' });
      if (answer.type === 'opaqueredirect') {
        // Google comes back with a login cookie: the next page load must look for it
        rememberSignedIn(true);
        window.location.assign(path);
        return;
      }
      setError(answer.status === 401
        ? 'Your session has expired. Log in again, then link Google.'
        : `Google sign-in is not available right now.${link ? '' : ' Please use your email address and password.'}`);
    } catch {
      setError('Could not reach the server. Please try again.');
    }
    setPending(false);
  };

  return { start: () => void start(), pending, error };
}
