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

// May create tournaments: admins and organizers.
export function useCanOrganize(): boolean {
  const { auth } = useSession();
  return auth.status === 'authenticated' && auth.identity.roles.some((role) => role === 'admin' || role === 'organizer');
}

// May run this tournament (same rule as competition-service): an admin, or the organizer who created it.
export function useCanManage(tournament: { createdById: string } | undefined): boolean {
  const isAdmin = useIsAdmin();
  const canOrganize = useCanOrganize();
  const accountId = useAccountId();
  return !!tournament && (isAdmin || (canOrganize && tournament.createdById === accountId));
}

// "Nothing there yet": 204 No Content, or 404 from a service that still answers that way.
export async function dataOrNull<T>(load: () => Promise<ApiResponse<T>>): Promise<T | null> {
  try {
    const response = await load();
    return response.kind === 'data' ? response.data : null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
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
