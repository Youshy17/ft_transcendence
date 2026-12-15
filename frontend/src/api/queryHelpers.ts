import { useSession } from '../session/sessionContext';
import { ApiError } from './request';
import type { ApiResponse } from './request';

// The signed-in account's id, used as the second part of every private query key.
export function useAccountId(): string | null {
  const { auth } = useSession();
  return auth.status === 'authenticated' ? auth.identity.sub : null;
}

export function useIsAdmin(): boolean {
  const { auth } = useSession();
  return auth.status === 'authenticated' && auth.identity.roles.includes('admin');
}

// competition-service lets only admins create and run tournaments (it does not use the organizer role yet).
// Kept apart from useIsAdmin so organizers can be added here once the service supports them.
export function useCanOrganize(): boolean {
  return useIsAdmin();
}

export function dataOf<T>(response: ApiResponse<T>): T {
  if (response.kind !== 'data') throw new ApiError('invalid-response', 'The service returned no data.');
  return response.data;
}

export function queryString(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
