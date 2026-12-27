import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../session/sessionContext';
import type { Bracket, Paged, Tournament } from './competitionTypes';
import type { Lineup, Lineups, Match, MatchEvent, MatchStatus } from './matchTypes';
import { dataOf, queryString } from './queryHelpers';
import { requestJson } from './request';
import type { ApiPath } from './request';
import type { PublicUser } from './userTypes';

const BASE = '/api/matches';

// Everyone sees the same matches, so these reads send no token and share one cache.
export const matchKeys = {
  all: ['public', 'matches'] as const,
  list: ['public', 'matches', 'list'] as const,
  ofTournament: (id: string) => ['public', 'matches', 'tournament', id] as const,
  one: (id: string) => ['public', 'matches', 'one', id] as const,
  events: (id: string) => ['public', 'matches', 'one', id, 'events'] as const,
  lineups: (id: string) => ['public', 'matches', 'one', id, 'lineups'] as const,
};

async function read<T>(path: ApiPath, signal: AbortSignal): Promise<T> {
  return dataOf(await requestJson<T>(path, { signal }));
}

const PAGE_SIZE = 50;
const MAX_PAGES = 4;

type MatchFilters = { tournamentId?: string; teamId?: string; status?: MatchStatus; sort: 'scheduledAt' | 'startedAt'; order: 'asc' | 'desc' };

async function readMatches(filters: MatchFilters, signal: AbortSignal) {
  const items: Match[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const answer = await read<Paged<Match>>(`${BASE}/${queryString({ ...filters, page, limit: PAGE_SIZE })}`, signal);
    items.push(...answer.items);
    if (page * PAGE_SIZE >= answer.total) break;
  }
  return items;
}

// Live, upcoming and finished matches, at most 200 of each. Read by status and not by day: the service can only filter on
// the planned date, which many matches do not have. The socket keeps them fresh; the interval finds new tournaments.
export function useMatches() {
  return useQuery({
    queryKey: matchKeys.list,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async ({ signal }) => {
      const found = await Promise.all([
        readMatches({ status: 'live', sort: 'startedAt', order: 'desc' }, signal),
        readMatches({ status: 'scheduled', sort: 'scheduledAt', order: 'asc' }, signal),
        readMatches({ status: 'finished', sort: 'startedAt', order: 'desc' }, signal),
      ]);
      // by id: a match can change status between two reads
      return [...new Map(found.flat().map((match) => [match.id, match])).values()];
    },
  });
}

// The matches of one tournament that have both teams, at most 200.
export function useTournamentMatches(tournamentId: string | undefined) {
  return useQuery({
    queryKey: matchKeys.ofTournament(tournamentId ?? 'none'),
    enabled: !!tournamentId,
    refetchInterval: 60_000,
    queryFn: ({ signal }) => readMatches({ tournamentId, sort: 'scheduledAt', order: 'asc' }, signal),
  });
}

// Every match of some teams (a player's teams, one per tournament), at most 200 each.
export function useTeamMatches(teamIds: readonly string[]) {
  const ids = [...new Set(teamIds)].sort();
  return useQuery({
    queryKey: [...matchKeys.all, 'teams', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const lists = await Promise.all(ids.map((teamId) => readMatches({ teamId, sort: 'scheduledAt', order: 'desc' }, signal)));
      return [...new Map(lists.flat().map((match) => [match.id, match])).values()];
    },
  });
}

// The events and lineups of some matches, sharing the cache of the match pages.
export function useMatchDetails(ids: readonly string[]) {
  const unique = [...new Set(ids)];
  return useQueries({
    queries: unique.flatMap((id) => [
      { queryKey: matchKeys.events(id), staleTime: 60_000, queryFn: ({ signal }: { signal: AbortSignal }) => read<MatchEvent[] | Lineups>(`${BASE}/${id}/events`, signal) },
      { queryKey: matchKeys.lineups(id), staleTime: 60_000, queryFn: ({ signal }: { signal: AbortSignal }) => read<MatchEvent[] | Lineups>(`${BASE}/${id}/lineups`, signal) },
    ]),
    combine: (results) => new Map(unique.map((id, index) => [id, {
      events: results[index * 2]?.data as MatchEvent[] | undefined,
      lineups: results[index * 2 + 1]?.data as Lineups | undefined,
    }])),
  });
}

export function useMatch(id: string) {
  return useQuery({ queryKey: matchKeys.one(id), queryFn: ({ signal }) => read<Match>(`${BASE}/${encodeURIComponent(id)}`, signal) });
}

export function useMatchEvents(id: string | undefined) {
  return useQuery({
    queryKey: matchKeys.events(id ?? 'none'),
    enabled: !!id,
    queryFn: ({ signal }) => read<MatchEvent[]>(`${BASE}/${id}/events`, signal),
  });
}

export function useMatchLineups(id: string | undefined) {
  return useQuery({
    queryKey: matchKeys.lineups(id ?? 'none'),
    enabled: !!id,
    queryFn: ({ signal }) => read<Lineups>(`${BASE}/${id}/lineups`, signal),
  });
}

export type TeamInfo = { name: string; logoUrl: string | null };
export type MatchTournament = {
  name: string;
  league: boolean;
  rounds: Map<number, string>;
  teams: Map<string, TeamInfo>;
  status: Tournament['status'];
  startDate: string;
};

export function matchTournamentFrom(tournament: Tournament, bracket: Bracket | undefined): MatchTournament {
  const teams = new Map<string, TeamInfo>();
  for (const { homeTeam, awayTeam } of bracket?.rounds.flatMap((round) => round.fixtures) ?? []) {
    for (const team of [homeTeam, awayTeam]) if (team) teams.set(team.id, { name: team.name, logoUrl: team.logoUrl });
  }
  return {
    name: tournament.name,
    league: tournament.format === 'round_robin',
    rounds: new Map(bracket?.rounds.map((round) => [round.round, round.name])),
    teams,
    status: tournament.status,
    startDate: tournament.startDate,
  };
}

// match-service only knows ids. The bracket has the names of the teams and rounds.
export function useMatchTournaments(ids: readonly string[]): Map<string, MatchTournament | undefined> {
  const unique = [...new Set(ids)];
  return useQueries({
    queries: unique.map((id) => ({
      queryKey: ['public', 'match-tournament', id],
      staleTime: 5 * 60_000,
      queryFn: async ({ signal }: { signal: AbortSignal }): Promise<MatchTournament> => {
        const path = `/api/competitions/tournaments/${id}` as const;
        const [tournament, bracket] = await Promise.all([read<Tournament>(path, signal), read<Bracket>(`${path}/bracket`, signal)]);
        return matchTournamentFrom(tournament, bracket);
      },
    })),
    combine: (results) => new Map(unique.map((id, index) => [id, results[index]?.data])),
  });
}

const MAX_IDS = 50;

// Public profiles of the players in a match, by id.
export function useMatchPlayers(ids: readonly string[]) {
  const unique = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ['public', 'match-players', unique.join(',')],
    enabled: unique.length > 0,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const chunks: string[][] = [];
      for (let i = 0; i < unique.length; i += MAX_IDS) chunks.push(unique.slice(i, i + MAX_IDS));
      const pages = await Promise.all(chunks.map((chunk) => read<Paged<PublicUser>>(
        `/api/users/${queryString({ ids: chunk.join(','), limit: MAX_IDS })}`, signal,
      )));
      return new Map(pages.flatMap((page) => page.items).map((user) => [user.id, user]));
    },
  });
}

// ---------- match control: an admin, the tournament's organizer or one of its moderators (checked by match-service) ----------

export type GoalInput = { teamId: string; playerId: string; assistPlayerId: string | null; minute: number; ownGoal: boolean };
export type CardInput = { teamId: string; playerId: string; card: 'yellow' | 'red'; minute: number };
export type SubstitutionInput = { teamId: string; playerOutId: string; playerInId: string; minute: number };
export type MatchEventInput =
  | { kind: 'goals'; body: GoalInput }
  | { kind: 'cards'; body: CardInput }
  | { kind: 'substitutions'; body: SubstitutionInput };
export type FinishInput = { decidedBy?: 'regular' | 'extra_time' | 'penalties'; penaltiesHome?: number; penaltiesAway?: number };

type Send = <T>(path: ApiPath, body?: unknown, method?: 'POST' | 'PUT' | 'DELETE') => Promise<T | undefined>;

// Every write changes the match, its events or its lineups: read them again (the socket usually got there first).
function useMatchWrite<TVariables, TResult>(write: (send: Send, variables: TVariables) => Promise<TResult>) {
  const { request } = useSession();
  const queryClient = useQueryClient();
  const send: Send = async <T>(path: ApiPath, body?: unknown, method: 'POST' | 'PUT' | 'DELETE' = 'POST') => {
    const response = await request<T, unknown>(path, { method, body });
    return response.kind === 'data' ? response.data : undefined;
  };
  return useMutation({
    mutationFn: (variables: TVariables) => write(send, variables),
    onSettled: () => queryClient.invalidateQueries({ queryKey: matchKeys.all }),
  });
}

export function useSaveLineup(matchId: string) {
  return useMatchWrite((send, { teamId, starters, bench }: Lineup) =>
    send<Lineup>(`${BASE}/${matchId}/lineups/${teamId}`, { starters, bench }, 'PUT'));
}

export function useStartMatch(matchId: string) {
  return useMatchWrite<void, Match | undefined>((send) => send<Match>(`${BASE}/${matchId}/start`));
}

// Answers the saved event; sentOff is true for a red card or a second yellow.
export function useRecordEvent(matchId: string) {
  return useMatchWrite((send, { kind, body }: MatchEventInput) =>
    send<MatchEvent & { sentOff?: boolean }>(`${BASE}/${matchId}/${kind}`, body));
}

export function useRemoveEvent(matchId: string) {
  return useMatchWrite((send, eventId: string) => send(`${BASE}/${matchId}/events/${eventId}`, undefined, 'DELETE'));
}

export function useFinishMatch(matchId: string) {
  return useMatchWrite((send, body: FinishInput) => send<Match>(`${BASE}/${matchId}/finish`, body));
}

// ---------- corrections: a finished match, by an admin or the organizer who created the tournament ----------

export type CorrectionInput = {
  reason: string;
  removeEventIds: string[];
  addGoals: GoalInput[];
  addCards: CardInput[];
  decidedBy?: 'regular' | 'extra_time' | 'penalties';
  penaltiesHome?: number | null;
  penaltiesAway?: number | null;
  // a team id gives that team the win whatever the score; null takes an earlier award back
  awardedTo?: string | null;
};

// competition-service and stats-service follow from match-service's messages, a moment later.
const FOLLOW_UP_MS = 2_000;

export function useCorrectMatch(matchId: string) {
  const { request } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CorrectionInput) => dataOf(await request<Match, CorrectionInput>(`${BASE}/${matchId}/corrections`, { method: 'POST', body })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: matchKeys.all }),
    onSuccess: () => {
      // the table, the bracket and the player statistics
      window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ['public'] });
        void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === 'private' && queryKey[2] === 'competitions' });
      }, FOLLOW_UP_MS);
    },
  });
}
