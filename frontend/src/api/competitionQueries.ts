import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../session/sessionContext';
import type { Bracket, CreateTeam, CreateTournament, Fixture, Moderator, MyTeam, Paged, StandingRow, TeamDetail, TeamRequest, TeamSummary, Tournament, UpdateTeam, UpdateTournament } from './competitionTypes';
import { dataOf, queryString, useAccountId, useCanOrganize, useIsAdmin } from './queryHelpers';
import type { ApiPath } from './request';

const BASE = '/api/competitions';

// Every competition read in the workspace is private: the token lets organizers and admins see
// drafts, and lets members see their own team's rejection reason.
const competitionKey = (accountId: string | null) => ['private', accountId ?? 'none', 'competitions'] as const;

function useCompetitionRead() {
  const { request } = useSession();
  const accountId = useAccountId();
  return { request, accountId, base: competitionKey(accountId), enabled: accountId !== null };
}

const MAX_LIST_PAGES = 10;

// The tournaments the caller runs, drafts included, newest first: all of them for an admin, their own for an organizer.
// competition-service cannot filter by creator, so this reads its pages (50 each, at most 500) and filters here.
export function useOrganizedTournaments() {
  const { request, accountId, base, enabled } = useCompetitionRead();
  const canOrganize = useCanOrganize();
  const isAdmin = useIsAdmin();
  return useQuery({
    queryKey: [...base, 'tournaments', 'organized', isAdmin],
    enabled: enabled && canOrganize,
    queryFn: async ({ signal }) => {
      // by id: a tournament created between two reads moves the others to the next page
      const found = new Map<string, Tournament>();
      for (let page = 1; page <= MAX_LIST_PAGES; page++) {
        const { items, total, limit } = dataOf(await request<Paged<Tournament>>(
          `${BASE}/tournaments${queryString({ limit: 50, sort: 'createdAt', order: 'desc', page })}`,
          { signal },
        ));
        for (const t of items) found.set(t.id, t);
        if (page * limit >= total) break;
      }
      const items = [...found.values()];
      return { items: isAdmin ? items : items.filter((t) => t.createdById === accountId) };
    },
  });
}

// The organizer pages show for admins and organizers.
export function useIsOrganizer(): boolean {
  return useCanOrganize();
}

// Is the caller on this tournament's moderator list? competition-service leaves out its creator and the admins.
export function useIsListedModerator(tournamentId: string | undefined, enabledWhen = true) {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'tournament', tournamentId, 'moderators', 'me'],
    enabled: enabled && !!tournamentId && enabledWhen,
    // the moderator list rarely changes; My tournaments may have answered already
    staleTime: 60_000,
    queryFn: async ({ signal }) =>
      dataOf(await request<{ isModerator: boolean }>(`${BASE}/tournaments/${tournamentId}/moderators/me`, { signal })).isModerator,
  });
}

// The tournaments the caller is on the moderator list of, newest first (competition-service's GET tournaments/moderated,
// drafts left out), at most 500. Not for admins: they run every tournament already.
export function useModeratedTournaments() {
  const { request, base, enabled } = useCompetitionRead();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: [...base, 'tournaments', 'moderated'],
    enabled: enabled && !isAdmin,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const found = new Map<string, Tournament>();
      for (let page = 1; page <= MAX_LIST_PAGES; page++) {
        const { items, total, limit } = dataOf(await request<Paged<Tournament>>(
          `${BASE}/tournaments/moderated${queryString({ limit: 50, sort: 'createdAt', order: 'desc', page })}`,
          { signal },
        ));
        for (const t of items) found.set(t.id, t);
        if (page * limit >= total) break;
      }
      // the tournament page then knows without asking again
      for (const id of found.keys()) queryClient.setQueryData([...base, 'tournament', id, 'moderators', 'me'], true);
      return [...found.values()];
    },
  });
}

// May run this tournament's matches, as match-service decides: an admin, the tournament's creator or one of its
// moderators. undefined while that isn't known yet.
export function useCanRunMatches(tournament: { id: string; createdById: string } | undefined): boolean | undefined {
  const isAdmin = useIsAdmin();
  const accountId = useAccountId();
  const known = !!tournament && accountId !== null && (isAdmin || tournament.createdById === accountId);
  const listed = useIsListedModerator(tournament?.id, !!tournament && !known);
  if (accountId === null) return false;
  if (!tournament) return undefined;
  if (known) return true;
  // 404: a tournament the caller can't see
  if (listed.isError) return false;
  return listed.data;
}

export function useModerators(tournamentId: string | undefined, enabledWhen = true) {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'tournament', tournamentId, 'moderators'],
    enabled: enabled && !!tournamentId && enabledWhen,
    queryFn: async ({ signal }) => dataOf(await request<Moderator[]>(`${BASE}/tournaments/${tournamentId}/moderators`, { signal })),
  });
}

export function useTournament(id: string | undefined) {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'tournament', id],
    enabled: enabled && !!id,
    queryFn: async ({ signal }) => dataOf(await request<Tournament>(`${BASE}/tournaments/${id}`, { signal })),
  });
}

// Tournament names by id (statistics rows carry only ids). Shares the cache of useTournament.
export function useTournamentNames(ids: readonly string[]) {
  const { request, base, enabled } = useCompetitionRead();
  const unique = [...new Set(ids)];
  return useQueries({
    queries: unique.map((id) => ({
      queryKey: [...base, 'tournament', id],
      enabled,
      staleTime: 5 * 60_000,
      queryFn: async ({ signal }: { signal: AbortSignal }) => dataOf(await request<Tournament>(`${BASE}/tournaments/${id}`, { signal })),
    })),
    combine: (results) => new Map(unique.map((id, index) => [id, results[index]?.data?.name])),
  });
}

export function useTournamentTeams(id: string | undefined) {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'tournament', id, 'teams'],
    enabled: enabled && !!id,
    queryFn: async ({ signal }) => dataOf(await request<Paged<TeamSummary>>(`${BASE}/tournaments/${id}/teams?limit=50`, { signal })),
  });
}

export function useBracket(id: string | undefined, enabledWhen = true) {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'tournament', id, 'bracket'],
    enabled: enabled && !!id && enabledWhen,
    queryFn: async ({ signal }) => dataOf(await request<Bracket>(`${BASE}/tournaments/${id}/bracket`, { signal })),
  });
}

export function useStandings(id: string | undefined, enabledWhen = true) {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'tournament', id, 'standings'],
    enabled: enabled && !!id && enabledWhen,
    queryFn: async ({ signal }) => dataOf(await request<StandingRow[]>(`${BASE}/tournaments/${id}/standings`, { signal })),
  });
}

export function useTeam(id: string | undefined) {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'team', id],
    enabled: enabled && !!id,
    queryFn: async ({ signal }) => dataOf(await request<TeamDetail>(`${BASE}/teams/${id}`, { signal })),
  });
}

// Leader view of a team's invites and join requests.
export function useTeamRequests(id: string | undefined, enabledWhen = true) {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'team', id, 'requests'],
    enabled: enabled && !!id && enabledWhen,
    queryFn: async ({ signal }) => dataOf(await request<TeamRequest[]>(`${BASE}/teams/${id}/requests?status=pending`, { signal })),
  });
}

// Invites I received and join requests I sent.
export function useMyRequests() {
  const { request, base, enabled } = useCompetitionRead();
  return useQuery({
    queryKey: [...base, 'requests', 'mine'],
    enabled,
    queryFn: async ({ signal }) => dataOf(await request<TeamRequest[]>(`${BASE}/requests/mine`, { signal })),
  });
}

export type UpcomingFixture = Fixture & { tournamentName: string };

// Scheduled or live fixtures of my teams, across the tournaments that are being played.
export function useMyUpcomingFixtures(teams: readonly MyTeam[] | undefined) {
  const { request, base, enabled } = useCompetitionRead();
  const playing = (teams ?? []).filter((team) => team.tournament.status === 'in_progress');
  const tournamentIds = [...new Set(playing.map((team) => team.tournamentId))];
  const myTeamIds = new Set(playing.map((team) => team.id));

  return useQueries({
    queries: tournamentIds.map((id) => ({
      queryKey: [...base, 'tournament', id, 'fixtures'],
      enabled,
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        dataOf(await request<Fixture[]>(`${BASE}/tournaments/${id}/fixtures`, { signal })),
    })),
    combine: (results) => {
      const names = new Map(playing.map((team) => [team.tournamentId, team.tournament.name]));
      const fixtures: UpcomingFixture[] = results
        .flatMap((result) => result.data ?? [])
        .filter((f) => (f.status === 'scheduled' || f.status === 'live')
          && ((f.homeTeamId && myTeamIds.has(f.homeTeamId)) || (f.awayTeamId && myTeamIds.has(f.awayTeamId))))
        .map((f) => ({ ...f, tournamentName: names.get(f.tournamentId) ?? 'Tournament' }))
        .sort((a, b) => (a.scheduledAt ?? '9999').localeCompare(b.scheduledAt ?? '9999'));
      return {
        fixtures,
        isPending: results.some((result) => result.isPending),
        isError: results.some((result) => result.isError),
      };
    },
  });
}

// ---------- writes ----------

// Every write refreshes the competition data of this account and the public homepage list.
// `first` runs before the lists are read again, e.g. to leave the page of a tournament that no longer exists.
function useCompetitionWrite<TVariables, TResult>(write: (variables: TVariables) => Promise<TResult>, first?: (variables: TVariables) => void) {
  const queryClient = useQueryClient();
  const accountId = useAccountId();
  return useMutation({
    mutationFn: write,
    onSuccess: async (_result, variables) => {
      first?.(variables);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: competitionKey(accountId) }),
        queryClient.invalidateQueries({ queryKey: ['public', 'competitions'] }),
      ]);
    },
  });
}

function usePost() {
  const { request } = useSession();
  return async <T = unknown, TBody = never>(path: ApiPath, body?: TBody, method: 'POST' | 'PATCH' | 'DELETE' = 'POST') => {
    const response = await request<T, TBody>(path, { method, body });
    return response.kind === 'data' ? response.data : undefined;
  };
}

export function useCreateTeam(tournamentId: string) {
  const send = usePost();
  return useCompetitionWrite((body: CreateTeam) => send<TeamSummary, CreateTeam>(`${BASE}/tournaments/${tournamentId}/teams`, body));
}

export function useUpdateTeam(teamId: string) {
  const send = usePost();
  return useCompetitionWrite((body: UpdateTeam) => send<TeamSummary, UpdateTeam>(`${BASE}/teams/${teamId}`, body, 'PATCH'));
}

// ---------- pictures ----------

// competition-service takes PNG, JPEG or WebP (it reads the real type from the bytes, and never takes SVG): a logo up
// to 2 MB, a cover up to 4 MB. Each upload gets a new address; sending no file removes the picture.
export const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const COVER_MAX_BYTES = 4 * 1024 * 1024;

function usePicture() {
  const { request } = useSession();
  return async (path: ApiPath, file: File | null) => {
    if (!file) {
      await request(path, { method: 'DELETE' });
      return;
    }
    const body = new FormData();
    body.append('file', file);
    await request<unknown, FormData>(path, { method: 'PUT', body });
  };
}

// the team leader, while the team is forming (an admin at any time)
export function useTeamLogo() {
  const send = usePicture();
  return useCompetitionWrite(({ teamId, file }: { teamId: string; file: File | null }) => send(`${BASE}/teams/${teamId}/logo`, file));
}

// the organizer who created the tournament, or an admin
export function useTournamentCover() {
  const send = usePicture();
  return useCompetitionWrite(({ tournamentId, file }: { tournamentId: string; file: File | null }) => (
    send(`${BASE}/tournaments/${tournamentId}/cover`, file)
  ));
}

export type TeamAction = 'submit' | 'withdraw' | 'approve' | 'disband';

export function useTeamAction(teamId: string) {
  const send = usePost();
  return useCompetitionWrite((action: TeamAction) => (action === 'disband'
    ? send(`${BASE}/teams/${teamId}`, undefined, 'DELETE')
    : send(`${BASE}/teams/${teamId}/${action}`)));
}

export function useRejectTeam(teamId: string) {
  const send = usePost();
  return useCompetitionWrite((reason: string) => send<TeamSummary, { reason?: string }>(
    `${BASE}/teams/${teamId}/reject`, reason ? { reason } : {},
  ));
}

export function useRemoveMember(teamId: string) {
  const send = usePost();
  return useCompetitionWrite((userId: string) => send(`${BASE}/teams/${teamId}/members/${userId}`, undefined, 'DELETE'));
}

export function useInvitePlayer(teamId: string) {
  const send = usePost();
  return useCompetitionWrite((userId: string) => send<TeamRequest, { userId: string }>(`${BASE}/teams/${teamId}/invites`, { userId }));
}

export function useJoinRequest() {
  const send = usePost();
  return useCompetitionWrite((teamId: string) => send<TeamRequest, Record<string, never>>(`${BASE}/teams/${teamId}/join-requests`, {}));
}

export type RequestAction = 'accept' | 'reject' | 'cancel';

export function useAnswerRequest() {
  const send = usePost();
  return useCompetitionWrite(({ id, action }: { id: string; action: RequestAction }) => send(`${BASE}/requests/${id}/${action}`));
}

export function useCreateTournament() {
  const send = usePost();
  return useCompetitionWrite((body: CreateTournament) => send<Tournament, CreateTournament>(`${BASE}/tournaments`, body));
}

export function useUpdateTournament(tournamentId: string) {
  const send = usePost();
  return useCompetitionWrite((body: UpdateTournament) => send<Tournament, UpdateTournament>(`${BASE}/tournaments/${tournamentId}`, body, 'PATCH'));
}

export function useScheduleFixture(fixtureId: string) {
  const send = usePost();
  return useCompetitionWrite((scheduledAt: string) => send<Fixture, { scheduledAt: string }>(
    `${BASE}/fixtures/${fixtureId}/schedule`, { scheduledAt }, 'PATCH',
  ));
}

export function useAddModerator(tournamentId: string) {
  const send = usePost();
  return useCompetitionWrite((userId: string) => send<Moderator, { userId: string }>(`${BASE}/tournaments/${tournamentId}/moderators`, { userId }));
}

export function useRemoveModerator(tournamentId: string) {
  const send = usePost();
  return useCompetitionWrite((userId: string) => send(`${BASE}/tournaments/${tournamentId}/moderators/${userId}`, undefined, 'DELETE'));
}

export type TournamentAction = 'open' | 'close-registration' | 'start' | 'cancel' | 'delete';

// onDeleted runs before the data is read again: the deleted tournament would only answer "not found".
export function useTournamentAction(tournamentId: string, onDeleted?: () => void) {
  const send = usePost();
  const queryClient = useQueryClient();
  const accountId = useAccountId();
  return useCompetitionWrite((action: TournamentAction) => (action === 'delete'
    ? send(`${BASE}/tournaments/${tournamentId}`, undefined, 'DELETE')
    : send(`${BASE}/tournaments/${tournamentId}/${action}`)), (action) => {
    if (action !== 'delete') return;
    // off the organizer list at once, not only after it is read again
    queryClient.setQueriesData<{ items: Tournament[] }>({ queryKey: [...competitionKey(accountId), 'tournaments', 'organized'] },
      (list) => list && { items: list.items.filter((t) => t.id !== tournamentId) });
    onDeleted?.();
  });
}

// Opens registration of a tournament chosen at call time (e.g. right after creating it).
export function useOpenTournament() {
  const send = usePost();
  return useCompetitionWrite((tournamentId: string) => send<Tournament>(`${BASE}/tournaments/${tournamentId}/open`));
}
