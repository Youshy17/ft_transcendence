import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthState, SessionIdentity } from '../auth';
import type { Credentials, LoginResponse, RegisterResponse, SessionResponse } from '../api/authTypes';
import { apiErrorCode } from '../api/errors';
import { ApiError, requestJson } from '../api/request';
import type { ApiPath, ApiResponse } from '../api/request';
import { readAccessToken } from './accessToken';
import { SessionContext } from './sessionContext';
import type { AuthorizedOptions, SessionValue } from './sessionContext';

type Session = { accessToken: string; identity: SessionIdentity; expiresAt: number };

const EXPIRED_MESSAGE = 'Your session has expired. Please log in again.';
// Renew this long before the access token expires.
const REFRESH_MARGIN_MS = 60_000;
const MIN_REFRESH_DELAY_MS = 5_000;

function sessionFrom(response: ApiResponse<SessionResponse>): Session {
  const accessToken = response.kind === 'data' ? response.data.accessToken : undefined;
  const claims = typeof accessToken === 'string' ? readAccessToken(accessToken) : null;
  if (!accessToken || !claims) throw new ApiError('invalid-response', 'The sign-in response could not be read.');
  return { accessToken, ...claims };
}

// The server replaces the refresh token on every use, so only one refresh may run at a time.
let refreshInFlight: Promise<Session | null> | null = null;

// Resolves null when there is no valid refresh cookie. Network and server failures reject.
function refreshSession(): Promise<Session | null> {
  refreshInFlight ??= requestJson<SessionResponse>('/api/auth/refresh', { method: 'POST' })
    .then(sessionFrom)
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
  // undefined: still restoring the session after a page load.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const sessionRef = useRef<Session | null | undefined>(undefined);

  const apply = useCallback((next: Session | null) => {
    sessionRef.current = next;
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

  // Restore the session from the refresh cookie after a page load.
  useEffect(() => {
    let active = true;
    refreshSession()
      .catch(() => null)
      .then((restored) => {
        if (active && sessionRef.current === undefined) apply(restored);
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
    await requestJson<RegisterResponse, Credentials>('/api/auth/register', { method: 'POST', body: { email, password } });
  }, []);

  const logout = useCallback(async () => {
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
    const current = sessionRef.current;
    if (!current) throw new ApiError('unauthorized', 'Sign-in is required to continue.', 401);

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

  const auth = useMemo<AuthState>(() => {
    if (session === undefined) return { status: 'loading' };
    if (session === null) return { status: 'guest' };
    return { status: 'authenticated', accessToken: session.accessToken, identity: session.identity };
  }, [session]);

  const value = useMemo<SessionValue>(
    () => ({ auth, notice, login, verifyTwoFactor, register, logout, request }),
    [auth, notice, login, verifyTwoFactor, register, logout, request],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
