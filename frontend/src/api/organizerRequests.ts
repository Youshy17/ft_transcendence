import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../session/sessionContext';
import type { Paged } from './competitionTypes';
import { apiErrorCode, apiStatus } from './errors';
import { dataOf, dataOrNull, queryString, useAccountId, useIsAdmin } from './queryHelpers';

// Asking an admin for the organizer role. The routes belong to user-service, which owns the roles:
//   GET   /api/users/me/organizer-request          → { request: OrganizerRequest | null }   (my latest one)
//   POST  /api/users/me/organizer-request          { fullName, email, motivation } → OrganizerRequest
//   GET   /api/users/organizer-requests?status=    → Paged<OrganizerRequest>                (admins)
//   PATCH /api/users/organizer-requests/:id        { status: 'approved' | 'declined' }     (admins; approving adds the role)
// Until user-service has them it answers 404 (or 400 for the admin list): the pages then say requests open soon.

export type OrganizerRequestStatus = 'pending' | 'approved' | 'declined';
export type OrganizerRequest = {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  motivation: string;
  status: OrganizerRequestStatus;
  createdAt: string;
  decidedAt: string | null;
};
export type OrganizerRequestInput = Pick<OrganizerRequest, 'fullName' | 'email' | 'motivation'>;

// the limits of the motivation letter, also given to user-service
export const MOTIVATION_MIN = 80;
export const MOTIVATION_MAX = 2000;

const keys = {
  mine: (accountId: string | null) => ['organizer-request', accountId ?? 'none'] as const,
  list: (status: OrganizerRequestStatus) => ['organizer-requests', status] as const,
};

// available: false while user-service has no such route
export type MyOrganizerRequest = { available: false } | { available: true; request: OrganizerRequest | null };

export function useMyOrganizerRequest() {
  const { request } = useSession();
  const accountId = useAccountId();
  return useQuery({
    queryKey: keys.mine(accountId),
    enabled: accountId !== null,
    queryFn: async ({ signal }): Promise<MyOrganizerRequest> => {
      const answer = await dataOrNull(() => request<{ request: OrganizerRequest | null }>('/api/users/me/organizer-request', { signal }));
      return answer ? { available: true, request: answer.request } : { available: false };
    },
  });
}

export function useSendOrganizerRequest() {
  const { request } = useSession();
  const accountId = useAccountId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: OrganizerRequestInput) =>
      dataOf(await request<OrganizerRequest, OrganizerRequestInput>('/api/users/me/organizer-request', { method: 'POST', body })),
    onSuccess: (saved) => {
      const next: MyOrganizerRequest = { available: true, request: saved };
      queryClient.setQueryData(keys.mine(accountId), next);
    },
  });
}

// Admins: the requests to answer. null while user-service has no such route.
export function useOrganizerRequests(status: OrganizerRequestStatus = 'pending') {
  const { request } = useSession();
  const isAdmin = useIsAdmin();
  return useQuery({
    queryKey: keys.list(status),
    enabled: isAdmin,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      try {
        return await dataOrNull(() => request<Paged<OrganizerRequest>>(`/api/users/organizer-requests${queryString({ status, limit: 50 })}`, { signal }));
      } catch (error) {
        // without the route, the address reaches GET /users/:id, which wants a uuid
        if (apiStatus(error) === 400 && apiErrorCode(error) === 'invalid_input') return null;
        throw error;
      }
    },
  });
}

export function useDecideOrganizerRequest() {
  const { request } = useSession();
  const accountId = useAccountId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'approved' | 'declined' }) =>
      dataOf(await request<OrganizerRequest, { status: string }>(`/api/users/organizer-requests/${id}`, { method: 'PATCH', body: { status } })),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['organizer-requests'] });
      // approving changes the person's roles in the users list
      void queryClient.invalidateQueries({ queryKey: ['private', accountId ?? 'none', 'users'] });
    },
  });
}
