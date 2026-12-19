import type { GlobalRole } from '../auth';

// Wire types for auth-service (services/auth-service/src/routes/index.js).
export type Credentials = { email: string; password: string };

export type AuthUser = { id: string; email: string; roles: GlobalRole[]; createdAt: string };

// POST /api/auth/login and POST /api/auth/refresh. The refresh token travels in an HttpOnly cookie.
export type SessionResponse = { accessToken: string; user: AuthUser };

// POST /api/auth/register
export type RegisterResponse = { user: AuthUser };
