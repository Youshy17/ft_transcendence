import { ApiError } from './request';

function detailsOf(error: unknown): Record<string, unknown> | undefined {
  if (!(error instanceof ApiError) || !error.details || typeof error.details !== 'object') return undefined;
  return error.details as Record<string, unknown>;
}

// auth-service and competition-service answer { error: 'machine_code', ... }.
export function apiErrorCode(error: unknown): string | undefined {
  const code = detailsOf(error)?.error;
  return typeof code === 'string' ? code : undefined;
}

// auth-service adds { details: { ... } }, such as retryAfter or attemptsLeft.
export function apiErrorDetail(error: unknown, name: string): unknown {
  const details = detailsOf(error)?.details;
  return details && typeof details === 'object' ? (details as Record<string, unknown>)[name] : undefined;
}

// HTTP 429: how many seconds to wait.
export function retryAfter(error: unknown): number | undefined {
  const seconds = Number(apiErrorDetail(error, 'retryAfter'));
  return apiStatus(error) === 429 && seconds > 0 ? Math.ceil(seconds) : undefined;
}

// NestJS answers { message: string | string[] } (user-service validation sends a list).
export function apiErrorMessages(error: unknown): string[] {
  const message = detailsOf(error)?.message;
  if (typeof message === 'string') return [message];
  return Array.isArray(message) ? message.filter((item): item is string => typeof item === 'string') : [];
}

export function apiStatus(error: unknown): number | undefined {
  return error instanceof ApiError ? error.status : undefined;
}

// A few service messages name the API route that fixes the problem, e.g. "Set your gender in your player profile first
// (PATCH /api/users/players/me).": leave the route out on the site.
const withoutRoute = (message: string) => message.replace(/\s*\((?:GET|POST|PUT|PATCH|DELETE) \/api\/[^)]*\)/g, '');

// competition-service and user-service write readable English messages: show them, else a generic text.
export function apiErrorText(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError && error.kind === 'http' && error.status !== undefined && error.status < 500) {
    const messages = apiErrorMessages(error);
    if (messages.length) return withoutRoute(messages.join(' '));
  }
  return describeApiError(error, fallback);
}

// A safe, generic message for failures a form does not handle specifically.
export function describeApiError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) {
    if (error.kind === 'network') return error.message;
    if (error.status === 502 || error.status === 503 || error.status === 504) {
      return 'This service is temporarily unavailable. Please try again in a moment.';
    }
  }
  return fallback;
}
