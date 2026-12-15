import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../session/sessionContext';
import type { MyTeam } from './competitionTypes';
import { useAccountId } from './queryHelpers';
import { ApiError } from './request';
import type { CreateUser, UserProfile } from './userTypes';

export type ProfileResult =
  | { status: 'ready'; profile: UserProfile }
  // No user-service profile yet: the account must complete onboarding.
  | { status: 'missing' }
  // An administrator disabled the account.
  | { status: 'disabled' };

export const profileKey = (accountId: string) => ['private', accountId, 'users', 'me'] as const;
export const myTeamsKey = (accountId: string) => ['private', accountId, 'competitions', 'teams', 'mine'] as const;

export function useMyProfile() {
  const { request } = useSession();
  const accountId = useAccountId();

  return useQuery({
    queryKey: profileKey(accountId ?? 'none'),
    enabled: accountId !== null,
    queryFn: async ({ signal }): Promise<ProfileResult> => {
      try {
        const response = await request<UserProfile>('/api/users/me', { signal });
        if (response.kind !== 'data') throw new ApiError('invalid-response', 'The profile response was empty.');
        return { status: 'ready', profile: response.data };
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return { status: 'missing' };
        if (error instanceof ApiError && error.status === 403) return { status: 'disabled' };
        throw error;
      }
    },
  });
}

export function useCreateProfile() {
  const { request } = useSession();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: CreateUser) => {
      const response = await request<UserProfile, CreateUser>('/api/users/me', { method: 'POST', body });
      if (response.kind !== 'data') throw new ApiError('invalid-response', 'The profile response was empty.');
      return response.data;
    },
    // The key is the profile's own account, so a late answer cannot land in another account's cache.
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKey(profile.id), (): ProfileResult => ({ status: 'ready', profile }));
    },
  });
}

export function useRefreshProfile() {
  const queryClient = useQueryClient();
  const accountId = useAccountId();
  return () => (accountId ? queryClient.invalidateQueries({ queryKey: profileKey(accountId) }) : Promise.resolve());
}

export function useMyTeams() {
  const { request } = useSession();
  const accountId = useAccountId();

  return useQuery({
    queryKey: myTeamsKey(accountId ?? 'none'),
    enabled: accountId !== null,
    queryFn: async ({ signal }) => {
      const response = await request<MyTeam[]>('/api/competitions/teams/mine', { signal });
      return response.kind === 'data' && Array.isArray(response.data) ? response.data : [];
    },
  });
}

export function displayNameFor(profile: UserProfile): string {
  return `${profile.firstName} ${profile.lastName}`.trim() || profile.username;
}
