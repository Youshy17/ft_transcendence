import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthState, SessionIdentity } from '../auth';
import type { Credentials, LoginResponse, RegisterResponse, SessionResponse } from '../api/authTypes';
import { apiErrorCode } from '../api/errors';
import { ApiError, requestJson } from '../api/request';
import type { ApiPath, ApiResponse } from '../api/request';
import { readAccessToken } from './accessToken';
import { maybeSignedIn, rememberSignedIn } from './signedInHint';
import { SessionContext } from './sessionContext';
import type { AuthorizedOptions, SessionValue } from './sessionContext';

type Session = { accessToken: string; identity: SessionIdentity; expiresAt: number };

const EXPIRED_MESSAGE = 'Your session has expired. Please log in again.';
// Renew this long before the access token expires.
const REFRESH_MARGIN_MS = 60_000;
const MIN_REFRESH_DELAY_MS = 5_000;
// A token this close to its end is renewed before a request, not after the request is refused.
const EXPIRY_MARGIN_MS = 5_000;
// user-service shows someone online for 90 s after their last call: say "still here" more often than that.
const PRESENCE = '/api/users/me/presence';
const HEARTBEAT_MS = 30_000;
// A session restore that fails without an answer (network, server, or the page reloading) is tried this many times.
const RESTORE_ATTEMPTS = 3;
const RESTORE_RETRY_MS = 1_000;

function sessionFrom(response: ApiResponse<SessionResponse>): Session {
  const accessToken = response.kind === 'data' ? response.data.accessToken : undefined;
  const claims = typeof accessToken === 'string' ? readAccessToken(accessToken) : null;
  if (!accessToken || !claims) throw new ApiError('invalid-response', 'The sign-in response could not be read.');
  return { accessToken, ...claims };
}

// The server replaces the refresh token on every use, so only one refresh may run at a time.
let refreshInFlight: Promise<Session | null> | null = null;

// Resolves null when there is no valid refresh cookie. auth-service then answers 200 with "accessToken": null
// (older versions: 401, or 204). Network and server failures reject.
function refreshSession(): Promise<Session | null> {
  refreshInFlight ??= requestJson<SessionResponse>('/api/auth/refresh', { method: 'POST' })
    .then((response) => (response.kind === 'empty' || response.data.accessToken === null ? null : sessionFrom(response)))
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.kind === 'unauthorized') return null;
      throw error;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  // undefined: still restoring the session after a page load. A browser that never logged in is a guest at once:
  // it has no cookie to try.
  const [session, setSession] = useState<Session | null | undefined>(() => (maybeSignedIn() ? undefined : null));
  const [notice, setNotice] = useState<string | null>(null);
  const sessionRef = useRef(session);
  // set while logging out: no heartbeat may bring the account back online
  const leavingRef = useRef(false);

  const apply = useCallback((next: Session | null) => {
    sessionRef.current = next;
    rememberSignedIn(next !== null);
    setSession(next);
  }, []);

  // Private queries are disabled once the session is gone; then their data is dropped.
  const clearAccountData = useCallback(async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
  }, [queryClient]);

  const expire = useCallback(() => {
    if (!sessionRef.current) return;
    apply(null);
    setNotice(EXPIRED_MESSAGE);
    void clearAccountData();
  }, [apply, clearAccountData]);

  // Restore the session from the refresh cookie after a page load. Only a clear "no session" answer forgets that this
  // browser was signed in. A refresh cut short (the page was reloaded again before the answer) or a network or server
  // failure is tried again, and if it still fails, keeps that hint: the next page load asks the server again.
  useEffect(() => {
    if (sessionRef.current !== undefined) return;
    let active = true;
    const restore = async (): Promise<{ restored: Session | null; sure: boolean }> => {
      for (let attempt = 1; ; attempt++) {
        try {
          return { restored: await refreshSession(), sure: true };
        } catch {
          if (!active || attempt === RESTORE_ATTEMPTS) return { restored: null, sure: false };
          await new Promise((resolve) => window.setTimeout(resolve, RESTORE_RETRY_MS * attempt));
        }
      }
    };
    void restore().then(({ restored, sure }) => {
      if (!active || sessionRef.current !== undefined) return;
      if (sure) {
        apply(restored);
        return;
      }
      // signed out for now, without forgetting the hint
      sessionRef.current = null;
      setSession(null);
    });
    return () => {
      active = false;
    };
  }, [apply]);

  // Renew the access token shortly before it expires.
  useEffect(() => {
    if (!session) return;
    const delay = Math.max(session.expiresAt - Date.now() - REFRESH_MARGIN_MS, MIN_REFRESH_DELAY_MS);
    const timer = window.setTimeout(() => {
      refreshSession()
        .then((next) => {
          if (sessionRef.current !== session) return;
          if (next) apply(next);
          else expire();
        })
        // A network failure keeps the session: the next request retries the refresh.
        .catch(() => undefined);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [apply, expire, session]);

  const signIn = useCallback(async (response: ApiResponse<SessionResponse>) => {
    const next = sessionFrom(response);
    await clearAccountData();
    leavingRef.current = false;
    setNotice(null);
    apply(next);
  }, [apply, clearAccountData]);

  const login = useCallback(async ({ email, password }: Credentials) => {
    const response = await requestJson<LoginResponse, Credentials>('/api/auth/login', { method: 'POST', body: { email, password } });
    if (response.kind === 'data' && 'twoFactorRequired' in response.data) return response.data;
    await signIn(response as ApiResponse<SessionResponse>);
    return null;
  }, [signIn]);

  const verifyTwoFactor = useCallback(async (challengeId: string, code: string) => {
    await signIn(await requestJson<SessionResponse, { challengeId: string; code: string }>('/api/auth/login/2fa', {
      method: 'POST',
      body: { challengeId, code },
    }));
  }, [signIn]);

  const register = useCallback(async ({ email, password }: Credentials) => {
    const response = await requestJson<RegisterResponse, Credentials>('/api/auth/register', { method: 'POST', body: { email, password } });
    const { challengeId, expiresIn, emailHint } = response.kind === 'data' ? response.data : {};
    return challengeId ? { challengeId, expiresIn: expiresIn ?? 600, emailHint: emailHint ?? '' } : null;
  }, []);

  const verifyEmail = useCallback(async (challengeId: string, code: string) => {
    await signIn(await requestJson<SessionResponse, { challengeId: string; code: string }>('/api/auth/register/verify', {
      method: 'POST',
      body: { challengeId, code },
    }));
  }, [signIn]);

  const logout = useCallback(async () => {
    leavingRef.current = true;
    // before the token goes, so friends see "Offline" at once instead of 90 s later
    const current = sessionRef.current;
    if (current) await requestJson(PRESENCE, { method: 'DELETE', accessToken: current.accessToken }).catch(() => undefined);
    try {
      await requestJson('/api/auth/logout', { method: 'POST' });
    } catch {
      // The local session still ends; the refresh cookie expires on its own.
    }
    apply(null);
    setNotice(null);
    await clearAccountData();
  }, [apply, clearAccountData]);

  const request = useCallback(async function authorizedRequest<T = unknown, TBody = never>(
    path: ApiPath,
    options: AuthorizedOptions<TBody> = {},
  ): Promise<ApiResponse<T>> {
    let current = sessionRef.current;
    if (!current) throw new ApiError('unauthorized', 'Sign-in is required to continue.', 401);

    // e.g. after the computer slept: renew first, instead of sending a token the service can only refuse
    if (current.expiresAt - Date.now() < EXPIRY_MARGIN_MS) {
      const renewed = await refreshSession();
      if (sessionRef.current !== current) throw new ApiError('unauthorized', 'The session changed. Please try again.', 401);
      if (!renewed) {
        expire();
        throw new ApiError('unauthorized', EXPIRED_MESSAGE, 401);
      }
      apply(renewed);
      current = renewed;
    }

    try {
      return await requestJson<T, TBody>(path, { ...options, accessToken: current.accessToken });
    } catch (error) {
      if (!(error instanceof ApiError) || error.kind !== 'unauthorized') throw error;
      // A wrong current password also answers 401: the token is fine.
      if (apiErrorCode(error) === 'invalid_credentials') throw error;
    }

    // Another request may already have renewed the token while this one was in flight.
    const latest = sessionRef.current;
    if (latest && latest !== current) {
      return requestJson<T, TBody>(path, { ...options, accessToken: latest.accessToken });
    }

    // The access token was refused: renew it once and retry.
    const next = await refreshSession();
    if (sessionRef.current !== current && sessionRef.current?.accessToken !== next?.accessToken) {
      throw new ApiError('unauthorized', 'The session changed. Please try again.', 401);
    }
    if (!next) {
      expire();
      throw new ApiError('unauthorized', EXPIRED_MESSAGE, 401);
    }
    apply(next);
    return requestJson<T, TBody>(path, { ...options, accessToken: next.accessToken });
  }, [apply, expire]);

  // Online for friends while logged in. Renewing the token keeps the same account, so the heartbeat goes on.
  const accountId = session?.identity.sub;
  useEffect(() => {
    if (!accountId) return;
    const beat = () => {
      if (!leavingRef.current) void request(PRESENCE, { method: 'PUT' }).catch(() => undefined);
    };
    // Closing the tab signs off at once. A reload, or another open tab, is back online at its next beat.
    const leave = () => {
      const token = sessionRef.current?.accessToken;
      if (token && !leavingRef.current) {
        void fetch(PRESENCE, { method: 'DELETE', keepalive: true, headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
      }
    };
    // back from the browser's page cache: the tab signed off when it was left
    const back = (event: PageTransitionEvent) => { if (event.persisted) beat(); };

    beat();
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', back);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', back);
    };
  }, [accountId, request]);

  const auth = useMemo<AuthState>(() => {
    if (session === undefined) return { status: 'loading' };
    if (session === null) return { status: 'guest' };
    return { status: 'authenticated', accessToken: session.accessToken, identity: session.identity };
  }, [session]);

  const value = useMemo<SessionValue>(
    () => ({ auth, notice, login, verifyTwoFactor, register, verifyEmail, logout, request }),
    [auth, notice, login, verifyTwoFactor, register, verifyEmail, logout, request],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
