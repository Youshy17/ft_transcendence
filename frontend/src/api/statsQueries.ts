import { useQuery } from '@tanstack/react-query';
import { useSession } from '../session/sessionContext';
import { dataOf, dataOrNull, queryString } from './queryHelpers';
import { requestJson } from './request';
import type { LeaderboardRow, PlayerStats, TeamStats, TournamentStatsSummary } from './statsTypes';

const BASE = '/api/stats';
// public numbers: one cache for every account
const statsKey = ['public', 'stats'] as const;
const FRESH = 60_000;

// An unknown player gets zeros, not 404. No token: public profiles show these to guests too.
export function usePlayerStats(userId: string | null | undefined) {
  return useQuery({
    queryKey: [...statsKey, 'player', userId],
    enabled: !!userId,
    staleTime: FRESH,
    queryFn: async ({ signal }) => dataOf(await requestJson<PlayerStats>(`${BASE}/players/${userId}`, { signal })),
  });
}

export type TournamentStats = {
  summary: TournamentStatsSummary;
  scorers: LeaderboardRow[];
  assists: LeaderboardRow[];
  discipline: LeaderboardRow[];
};

// No token: the public tournament page shows these to guests too.
export function useTournamentStats(tournamentId: string | undefined, enabledWhen = true) {
  return useQuery({
    queryKey: [...statsKey, 'tournament', tournamentId],
    enabled: !!tournamentId && enabledWhen,
    staleTime: FRESH,
    // stats-service knows a tournament once it opens: before that there is nothing (404, or 204 later)
    queryFn: async ({ signal }): Promise<TournamentStats | null> => {
      const summary = await dataOrNull(() => requestJson<TournamentStatsSummary>(`${BASE}/tournaments/${tournamentId}`, { signal }));
      if (!summary) return null;
      const top = async (list: string) => dataOf(await requestJson<LeaderboardRow[]>(`${BASE}/tournaments/${tournamentId}/${list}${queryString({ limit: 5 })}`, { signal }));
      const [scorers, assists, discipline] = await Promise.all([top('top-scorers'), top('top-assists'), top('discipline')]);
      return { summary, scorers, assists, discipline };
    },
  });
}

export function useTeamStats(teamId: string | undefined, enabledWhen = true) {
  const { request } = useSession();
  return useQuery({
    queryKey: [...statsKey, 'team', teamId],
    enabled: !!teamId && enabledWhen,
    staleTime: FRESH,
    // Before its first match event a team has no statistics: zeros with "tournamentId": null (older versions: 404).
    queryFn: async ({ signal }) => {
      const stats = await dataOrNull(() => request<TeamStats>(`${BASE}/teams/${teamId}`, { signal }));
      return stats?.tournamentId ? stats : null;
    },
  });
}
