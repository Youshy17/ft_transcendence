import { useQuery } from '@tanstack/react-query';
import { useSession } from '../session/sessionContext';
import { dataOf, queryString } from './queryHelpers';
import { ApiError } from './request';
import type { LeaderboardRow, PlayerStats, TeamStats, TournamentStatsSummary } from './statsTypes';

const BASE = '/api/stats';
// public numbers: one cache for every account
const statsKey = ['public', 'stats'] as const;
const FRESH = 60_000;

// stats-service answers 404 until it has received the first event of a tournament or team:
// that is "no statistics yet", not an error.
async function orNull<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

// An unknown player gets zeros, not 404.
export function usePlayerStats(userId: string | null | undefined) {
  const { request } = useSession();
  return useQuery({
    queryKey: [...statsKey, 'player', userId],
    enabled: !!userId,
    staleTime: FRESH,
    queryFn: async ({ signal }) => dataOf(await request<PlayerStats>(`${BASE}/players/${userId}`, { signal })),
  });
}

export type TournamentStats = {
  summary: TournamentStatsSummary;
  scorers: LeaderboardRow[];
  assists: LeaderboardRow[];
  discipline: LeaderboardRow[];
};

export function useTournamentStats(tournamentId: string | undefined, enabledWhen = true) {
  const { request } = useSession();
  return useQuery({
    queryKey: [...statsKey, 'tournament', tournamentId],
    enabled: !!tournamentId && enabledWhen,
    staleTime: FRESH,
    queryFn: ({ signal }) => orNull(async (): Promise<TournamentStats> => {
      const top = (list: string) => request<LeaderboardRow[]>(`${BASE}/tournaments/${tournamentId}/${list}${queryString({ limit: 5 })}`, { signal });
      const [summary, scorers, assists, discipline] = await Promise.all([
        request<TournamentStatsSummary>(`${BASE}/tournaments/${tournamentId}`, { signal }),
        top('top-scorers'), top('top-assists'), top('discipline'),
      ]);
      return { summary: dataOf(summary), scorers: dataOf(scorers), assists: dataOf(assists), discipline: dataOf(discipline) };
    }),
  });
}

export function useTeamStats(teamId: string | undefined, enabledWhen = true) {
  const { request } = useSession();
  return useQuery({
    queryKey: [...statsKey, 'team', teamId],
    enabled: !!teamId && enabledWhen,
    staleTime: FRESH,
    queryFn: ({ signal }) => orNull(async () => dataOf(await request<TeamStats>(`${BASE}/teams/${teamId}`, { signal }))),
  });
}
