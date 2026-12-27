import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GlobalRole } from '../auth';
import { useSession } from '../session/sessionContext';
import { profileKey } from './accountQueries';
import type { ProfileResult } from './accountQueries';
import { dataOf, dataOrNull, queryString, useAccountId } from './queryHelpers';
import { requestJson } from './request';
import type { BlockedUser, CreatePlayerProfile, Friend, FriendRequest, Paginated, PlayerGender, PlayerProfile, PublicPlayer, PublicUser, Relationship, UpdatePlayerProfile, UpdateUser, UserProfile } from './userTypes';

const playerKey = (accountId: string | null) => ['private', accountId ?? 'none', 'users', 'players', 'me'] as const;
const usersKey = (accountId: string | null) => ['private', accountId ?? 'none', 'users'] as const;
const friendsKey = (accountId: string | null) => [...usersKey(accountId), 'friends'] as const;

export type PlayerResult = { status: 'ready'; player: PlayerProfile } | { status: 'missing' };

export function usePlayerProfile() {
  const { request } = useSession();
  const accountId = useAccountId();
  return useQuery({
    queryKey: playerKey(accountId),
    enabled: accountId !== null,
    queryFn: async ({ signal }): Promise<PlayerResult> => {
      const player = await dataOrNull(() => request<PlayerProfile>('/api/users/players/me', { signal }));
      return player ? { status: 'ready', player } : { status: 'missing' };
    },
  });
}

// Creates the player profile, or updates it when one exists.
export function useSavePlayerProfile(exists: boolean) {
  const { request } = useSession();
  const queryClient = useQueryClient();
  const accountId = useAccountId();
  return useMutation({
    mutationFn: async (body: CreatePlayerProfile | UpdatePlayerProfile) => dataOf(await request<PlayerProfile, typeof body>(
      '/api/users/players/me', { method: exists ? 'PATCH' : 'POST', body },
    )),
    onSuccess: (player) => queryClient.setQueryData(playerKey(accountId), (): PlayerResult => ({ status: 'ready', player })),
  });
}

export function useDeletePlayerProfile() {
  const { request } = useSession();
  const queryClient = useQueryClient();
  const accountId = useAccountId();
  return useMutation({
    mutationFn: () => request('/api/users/players/me', { method: 'DELETE' }),
    onSuccess: () => queryClient.setQueryData(playerKey(accountId), (): PlayerResult => ({ status: 'missing' })),
  });
}

export function useUpdateMe() {
  const { request } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateUser) => dataOf(await request<UserProfile, UpdateUser>('/api/users/me', { method: 'PATCH', body })),
    onSuccess: (profile) => queryClient.setQueryData(profileKey(profile.id), (): ProfileResult => ({ status: 'ready', profile })),
  });
}

// Soft-deletes the profile. The same account can create it again through onboarding.
export function useDeleteMe() {
  const { request } = useSession();
  return useMutation({ mutationFn: () => request('/api/users/me', { method: 'DELETE' }) });
}

// ---------- profile picture ----------

export const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

// user-service always sends avatarUrl: the uploaded picture, or its default one (/api/users/avatars/default.png).
// Initials only show when there is no address or the picture cannot be loaded.
export function avatarSrc(url: string | null | undefined): string | undefined {
  return url || undefined;
}

// the default picture is not an upload: there is nothing to remove
export function isDefaultAvatar(url: string | null | undefined): boolean {
  return !url || /\/avatars\/default\.[a-z]+$/i.test(url);
}

function useAvatarChange<TArg>(send: (arg: TArg) => Promise<unknown>) {
  const queryClient = useQueryClient();
  const accountId = useAccountId();
  return useMutation({
    mutationFn: send,
    // the profile answer carries the new avatarUrl; public copies of my profile are read again too
    onSuccess: () => Promise.all([
      accountId && queryClient.invalidateQueries({ queryKey: profileKey(accountId) }),
      queryClient.invalidateQueries({ queryKey: [...usersKey(accountId), 'public'] }),
    ]),
  });
}

// png, jpeg or webp, at most 2 MB; the service reads the type from the bytes
export function useUploadAvatar() {
  const { request } = useSession();
  return useAvatarChange(async (file: File) => {
    const body = new FormData();
    body.append('file', file);
    return request<{ avatarUrl: string }, FormData>('/api/users/me/avatar', { method: 'PUT', body });
  });
}

export function useRemoveAvatar() {
  const { request } = useSession();
  return useAvatarChange(() => request('/api/users/me/avatar', { method: 'DELETE' }));
}

// ---------- other people ----------

const MAX_IDS = 50;

// Public profiles by id (team members, request senders), 50 per request.
// Missing or deleted users resolve to null; undefined while loading.
export function usePublicUsers(ids: readonly string[]) {
  const { request } = useSession();
  const accountId = useAccountId();
  const unique = [...new Set(ids)].sort();
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += MAX_IDS) chunks.push(unique.slice(i, i + MAX_IDS));

  return useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: [...usersKey(accountId), 'public', chunk.join(',')],
      enabled: accountId !== null,
      staleTime: 5 * 60_000,
      // Caddy forwards /api/users/ (with the slash) to user-service; /api/users alone only gets a redirect.
      queryFn: async ({ signal }: { signal: AbortSignal }) => dataOf(await request<Paginated<PublicUser>>(
        `/api/users/${queryString({ ids: chunk.join(','), limit: MAX_IDS })}`,
        { signal },
      )).items,
    })),
    combine: (results) => {
      const byId = new Map<string, PublicUser | null | undefined>();
      chunks.forEach((chunk, index) => {
        const found = results[index]?.data;
        for (const id of chunk) byId.set(id, found ? found.find((user) => user.id === id) ?? null : undefined);
      });
      return byId;
    },
  });
}

// gender: only players with that gender, for the invite search of a men's or women's team
export function useUserSearch(term: string, gender?: PlayerGender) {
  const { request } = useSession();
  const accountId = useAccountId();
  const search = term.trim();
  return useQuery({
    queryKey: [...usersKey(accountId), 'search', search, gender ?? 'all'],
    enabled: accountId !== null && search.length >= 2,
    staleTime: 30_000,
    queryFn: async ({ signal }) => dataOf(await request<Paginated<PublicUser>>(
      `/api/users/${queryString({ search, gender, limit: 8 })}`,
      { signal },
    )),
  });
}

// ---------- public profiles (guests too) ----------

// GET /api/users/:id answers 400 for an id that is not a UUID and 404 for an unknown or deleted user.
// An address that is not a UUID is not asked at all: the page shows it as not found.
export const isUserId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export function usePublicProfile(userId: string) {
  return useQuery({
    queryKey: ['public', 'profile', userId],
    enabled: isUserId(userId),
    staleTime: 60_000,
    queryFn: async ({ signal }) => dataOf(await requestJson<PublicUser>(`/api/users/${encodeURIComponent(userId)}`, { signal })),
  });
}

// null: the user has no player profile (an organizer, or a player who has not filled it in)
// GET /users/players/:id answers 404 for someone with no player profile, and the browser prints every 404 in its
// console. So the page asks for it only once it knows there is one: someone in a tournament team has one, and the
// user list filtered by player gender only returns people who have one (like usePlayerGenders). A profile from
// before gender existed, of someone in no tournament, is missed: the page then shows that person as not playing.
// inTournament: undefined while the statistics load.
export function usePublicPlayer(userId: string, found: boolean, inTournament: boolean | undefined) {
  const check = useQuery({
    queryKey: ['public', 'profile', userId, 'has-player'],
    enabled: found && inTournament === false,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const answers = await Promise.all((['male', 'female'] as const).map((gender) =>
        requestJson<Paginated<PublicUser>>(`/api/users/${queryString({ ids: userId, gender, limit: 1 })}`, { signal })));
      return answers.some((answer) => dataOf(answer).items.length > 0);
    },
  });
  // if the check itself fails, ask for the profile anyway: a 404 still means no player profile
  const exists = inTournament === true || check.data === true || check.isError;
  const player = useQuery({
    queryKey: ['public', 'profile', userId, 'player'],
    enabled: found && exists,
    staleTime: 60_000,
    queryFn: ({ signal }) => dataOrNull(() => requestJson<PublicPlayer>(`/api/users/players/${encodeURIComponent(userId)}`, { signal })),
  });
  const none = inTournament === false && check.data === false;
  return { data: none ? null : player.data, isPending: !none && player.isPending };
}

export function publicName(user: PublicUser | null | undefined, fallback = 'Unknown player'): string {
  if (!user) return fallback;
  return `${user.firstName} ${user.lastName}`.trim() || user.username;
}

// ---------- friends and blocks ----------

function usePaged<T>(path: '/api/users/friends' | '/api/users/friends/requests/incoming' | '/api/users/friends/requests/outgoing' | '/api/users/friends/blocks', part: string, refetchInterval?: number, enabledWhen = true) {
  const { request } = useSession();
  const accountId = useAccountId();
  return useQuery({
    queryKey: [...friendsKey(accountId), part],
    enabled: accountId !== null && enabledWhen,
    refetchInterval,
    queryFn: async ({ signal }) => dataOf(await request<Paginated<T>>(`${path}${queryString({ limit: 50 })}`, { signal })),
  });
}

// read again every 30 s, so the Online/Offline labels change without a reload
export const useFriends = (enabledWhen = true) => usePaged<Friend>('/api/users/friends', 'list', 30_000, enabledWhen);
export const useIncomingFriendRequests = () => usePaged<FriendRequest>('/api/users/friends/requests/incoming', 'incoming');
export const useOutgoingFriendRequests = () => usePaged<FriendRequest>('/api/users/friends/requests/outgoing', 'outgoing');
export const useBlockedUsers = () => usePaged<BlockedUser>('/api/users/friends/blocks', 'blocks');

export function useRelationship(userId: string) {
  const { request } = useSession();
  const accountId = useAccountId();
  return useQuery({
    queryKey: [...friendsKey(accountId), 'relationship', userId],
    enabled: accountId !== null && userId !== accountId,
    queryFn: async ({ signal }) => dataOf(await request<Relationship>(`/api/users/friends/relationship/${userId}`, { signal })),
  });
}

export type FriendAction =
  | { kind: 'send'; userId: string }
  | { kind: 'accept' | 'reject' | 'reopen' | 'cancel'; requestId: string }
  | { kind: 'unfriend' | 'block' | 'unblock'; userId: string };

export function useFriendAction() {
  const { request } = useSession();
  const queryClient = useQueryClient();
  const accountId = useAccountId();
  return useMutation({
    mutationFn: (action: FriendAction) => {
      switch (action.kind) {
        case 'send':
          return request<FriendRequest, { addresseeId: string }>('/api/users/friends/requests', { method: 'POST', body: { addresseeId: action.userId } });
        case 'accept':
        case 'reject':
        case 'reopen':
          return request(`/api/users/friends/requests/${action.requestId}/${action.kind}`, { method: 'PATCH' });
        case 'cancel':
          return request(`/api/users/friends/requests/${action.requestId}`, { method: 'DELETE' });
        case 'unfriend':
          return request(`/api/users/friends/${action.userId}`, { method: 'DELETE' });
        case 'block':
          return request(`/api/users/friends/blocks/${action.userId}`, { method: 'POST' });
        case 'unblock':
          return request(`/api/users/friends/blocks/${action.userId}`, { method: 'DELETE' });
      }
    },
    // every list and relationship can change: read them again
    onSettled: () => queryClient.invalidateQueries({ queryKey: friendsKey(accountId) }),
  });
}

// ---------- administration ----------

export type UserListStatus = 'active' | 'deleted';
// user-service sorts by username or sign-up date (UserSort)
export type AdminUserFilters = { search?: string; status: UserListStatus; page: number; sort: 'createdAt' | 'username'; order: 'asc' | 'desc' };
// auth-service's view of an account
export type AuthAccount = { id: string; email: string; roles: GlobalRole[]; createdAt: string };

export function useAdminUsers(filters: AdminUserFilters) {
  const { request } = useSession();
  const accountId = useAccountId();
  return useQuery({
    queryKey: [...usersKey(accountId), 'admin', filters],
    enabled: accountId !== null,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => dataOf(await request<Paginated<PublicUser>>(
      `/api/users/${queryString({ ...filters, limit: 20 })}`,
      { signal },
    )),
  });
}

// email and roles of the listed accounts (auth-service, admins only)
export function useAuthAccounts(ids: readonly string[]) {
  const { request } = useSession();
  const accountId = useAccountId();
  const list = [...new Set(ids)].sort().slice(0, MAX_IDS);
  return useQuery({
    queryKey: [...usersKey(accountId), 'admin', 'accounts', list.join(',')],
    enabled: accountId !== null && list.length > 0,
    queryFn: async ({ signal }) => {
      const { items } = dataOf(await request<{ items: AuthAccount[] }>(`/api/auth/users${queryString({ ids: list.join(',') })}`, { signal }));
      return new Map(items.map((account) => [account.id, account]));
    },
  });
}

// The gender of the listed players who have one (user-service filters users by player gender).
// The others have no player profile, or one from before gender existed: those players choose it themselves.
export function usePlayerGenders(ids: readonly string[]) {
  const { request } = useSession();
  const accountId = useAccountId();
  const list = [...new Set(ids)].sort().slice(0, MAX_IDS);
  return useQuery({
    queryKey: [...usersKey(accountId), 'admin', 'genders', list.join(',')],
    enabled: accountId !== null && list.length > 0,
    // while a new page or search loads, keep the genders already known, so a gender being edited does not vanish
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const genders = new Map<string, PlayerGender>();
      await Promise.all((['male', 'female'] as const).map(async (gender) => {
        const { items } = dataOf(await request<Paginated<PublicUser>>(
          `/api/users/${queryString({ ids: list.join(','), gender, limit: MAX_IDS })}`, { signal },
        ));
        for (const user of items) genders.set(user.id, gender);
      }));
      return genders;
    },
  });
}

export type AdminUserAction =
  | { kind: 'disable' | 'restore'; userId: string }
  // only an admin changes a gender once it is set
  | { kind: 'gender'; userId: string; gender: PlayerGender }
  // the full new list, which replaces the saved one
  | { kind: 'roles'; userId: string; roles: GlobalRole[] };

export function useAdminUserAction() {
  const { request } = useSession();
  const queryClient = useQueryClient();
  const accountId = useAccountId();
  return useMutation({
    mutationFn: (action: AdminUserAction) => {
      switch (action.kind) {
        case 'disable':
          return request(`/api/users/${action.userId}`, { method: 'DELETE' });
        case 'restore':
          return request(`/api/users/${action.userId}/restore`, { method: 'PATCH' });
        case 'roles':
          return request<unknown, { roles: GlobalRole[] }>(`/api/users/${action.userId}/roles`, { method: 'PATCH', body: { roles: action.roles } });
        case 'gender':
          return request<unknown, { gender: PlayerGender }>(`/api/users/players/${action.userId}`, { method: 'PATCH', body: { gender: action.gender } });
      }
    },
    onSuccess: (_answer, action) => {
      if (action.kind === 'gender') {
        return queryClient.setQueriesData<Map<string, PlayerGender>>({ queryKey: [...usersKey(accountId), 'admin', 'genders'] },
          (genders) => (genders?.has(action.userId) ? new Map(genders).set(action.userId, action.gender) : genders));
      }
      if (action.kind !== 'roles') return queryClient.invalidateQueries({ queryKey: [...usersKey(accountId), 'admin'] });
      // auth-service copies the roles a moment later: show the saved ones instead of reading its old copy.
      queryClient.setQueriesData<Map<string, AuthAccount>>({ queryKey: [...usersKey(accountId), 'admin', 'accounts'] }, (accounts) => {
        const account = accounts?.get(action.userId);
        return accounts && account ? new Map(accounts).set(account.id, { ...account, roles: action.roles }) : accounts;
      });
    },
  });
}
