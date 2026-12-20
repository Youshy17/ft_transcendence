import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../session/sessionContext';
import type { AuthUser, TwoFactorChallenge } from './authTypes';
import { dataOf, useAccountId } from './queryHelpers';

const securityKey = (accountId: string | null) => ['private', accountId ?? 'none', 'auth', 'me'] as const;

export type TwoFactorPurpose = 'enable' | 'disable';

// How the signed-in account logs in: password, Google, 2FA.
export function useAccountSecurity() {
  const { request } = useSession();
  const accountId = useAccountId();
  return useQuery({
    queryKey: securityKey(accountId),
    enabled: accountId !== null,
    queryFn: async ({ signal }) => dataOf(await request<{ user: AuthUser }>('/api/auth/me', { signal })).user,
  });
}

// Plain functions, not mutations: passwords and codes must stay out of the query cache.
export function useSecurityActions() {
  const { request } = useSession();
  const queryClient = useQueryClient();
  const key = securityKey(useAccountId());
  const save = (change: Partial<AuthUser>) => {
    queryClient.setQueryData<AuthUser>(key, (user) => user && { ...user, ...change });
  };

  return {
    reload: () => queryClient.invalidateQueries({ queryKey: key }),
    // Sends a code by email. Calling it again sends a new one.
    startTwoFactor: async (purpose: TwoFactorPurpose) => dataOf(
      await request<TwoFactorChallenge>(`/api/auth/2fa/${purpose}`, { method: 'POST' }),
    ),
    confirmTwoFactor: async (purpose: TwoFactorPurpose, challengeId: string, code: string) => {
      save(dataOf(await request<{ twoFactorEnabled: boolean }, { challengeId: string; code: string }>(
        `/api/auth/2fa/${purpose}/confirm`, { method: 'POST', body: { challengeId, code } },
      )));
    },
    // Also logs out every other device.
    changePassword: async (currentPassword: string | undefined, newPassword: string) => {
      await request<never, { currentPassword?: string; newPassword: string }>(
        '/api/auth/me/password', { method: 'PUT', body: { currentPassword, newPassword } },
      );
      save({ hasPassword: true });
    },
    // This device too. Call logout() afterwards to end the session on the page.
    logoutEverywhere: async () => { await request('/api/auth/logout-all', { method: 'POST' }); },
  };
}
