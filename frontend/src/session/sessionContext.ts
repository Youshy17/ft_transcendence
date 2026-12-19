import { createContext, useContext } from 'react';
import type { AuthState } from '../auth';
import type { Credentials, TwoFactorChallenge } from '../api/authTypes';
import type { ApiPath, ApiResponse, RequestOptions } from '../api/request';

export type AuthorizedOptions<TBody> = Omit<RequestOptions<TBody>, 'accessToken'>;

export type SessionValue = {
  auth: AuthState;
  // Shown on the log-in page after the session could not be renewed.
  notice: string | null;
  // Resolves null when signed in, or the challenge to complete with verifyTwoFactor when the account uses 2FA.
  login: (credentials: Credentials) => Promise<TwoFactorChallenge | null>;
  verifyTwoFactor: (challengeId: string, code: string) => Promise<void>;
  // Creates the account only. Call login afterwards to start a session.
  register: (credentials: Credentials) => Promise<void>;
  logout: () => Promise<void>;
  // requestJson with the current access token. An expired token is renewed once, then the request is retried.
  request: <T = unknown, TBody = never>(path: ApiPath, options?: AuthorizedOptions<TBody>) => Promise<ApiResponse<T>>;
};

export const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>.');
  return session;
}
