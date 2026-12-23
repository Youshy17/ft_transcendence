import type { GlobalRole } from '../auth';

// Wire types for auth-service (services/auth-service/src/routes/index.js).
export type Credentials = { email: string; password: string };

export type AuthUser = {
  id: string;
  email: string;
  roles: GlobalRole[];
  twoFactorEnabled: boolean;
  // false for an account made with Google that has not set a password
  hasPassword: boolean;
  googleLinked: boolean;
  createdAt: string;
};

// POST /api/auth/login, /login/2fa and /refresh. The refresh token travels in an HttpOnly cookie.
// accessToken is null when there is no valid refresh cookie (POST /refresh)
export type SessionResponse = { accessToken: string | null; user: AuthUser | null };

// POST /api/auth/login when the account uses 2FA: the log-in ends with POST /api/auth/login/2fa { challengeId, code }.
export type TwoFactorChallenge = { challengeId: string; expiresIn: number; emailHint: string };
export type LoginResponse = SessionResponse | ({ twoFactorRequired: true } & TwoFactorChallenge);

// POST /api/auth/register: the account cannot log in until the emailed code is confirmed (POST /register/verify).
// The challenge is missing when the email could not be sent: logging in sends a new code.
export type RegisterResponse = { user: AuthUser; verificationRequired: true } & Partial<TwoFactorChallenge>;
