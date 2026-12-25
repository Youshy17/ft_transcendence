import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Bracket, Paged, StandingRow, TeamSummary, Tournament, TournamentFormat, TournamentGender } from './competitionTypes';
import { dataOf, queryString } from './queryHelpers';
import { requestJson } from './request';
import type { ApiPath } from './request';

// What every visitor can read about tournaments: sent without a token, so it matches what a guest sees (no drafts).
const BASE = '/api/competitions/tournaments';
const PAGE_SIZE = 50;
const MAX_PAGES = 4;
const REFRESH_MS = 60_000;

export const tournamentKey = (id: string | undefined) => ['public', 'tournament', id] as const;

async function read<T>(path: ApiPath, signal: AbortSignal): Promise<T> {
  return dataOf(await requestJson<T>(path, { signal }));
}

async function readAll<T>(path: string, filters: Record<string, string | undefined>, signal: AbortSignal): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const answer = await read<Paged<T>>(`${BASE}${path}${queryString({ ...filters, page, limit: PAGE_SIZE })}`, signal);
    items.push(...answer.items);
    if (page * PAGE_SIZE >= answer.total) break;
  }
  return items;
}

// The orders competition-service can sort tournaments in (TournamentSort)
export type TournamentOrder = { sort: 'createdAt' | 'startDate' | 'name'; order: 'asc' | 'desc' };
const NEWEST: TournamentOrder = { sort: 'createdAt', order: 'desc' };

// The tournaments that match, in the order asked (newest first by default), at most 200, without the cancelled ones:
// the service cannot leave those out, so the pages are cut here and not there.
export function usePublicTournaments({ search, format, gender, order = NEWEST }: {
  search?: string; format?: TournamentFormat; gender?: TournamentGender; order?: TournamentOrder;
} = {}) {
  return useQuery({
    queryKey: ['public', 'tournaments', { search, format, gender, ...order }] as const,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const found = await readAll<Tournament>('', { search, format, gender, ...order }, signal);
      return found.filter((tournament) => tournament.status !== 'cancelled' && tournament.status !== 'draft');
    },
  });
}

export function usePublicTournament(id: string) {
  return useQuery({
    queryKey: tournamentKey(id),
    refetchInterval: REFRESH_MS,
    queryFn: ({ signal }) => read<Tournament>(`${BASE}/${encodeURIComponent(id)}`, signal),
  });
}

export function usePublicTeams(id: string | undefined) {
  return useQuery({
    queryKey: [...tournamentKey(id), 'teams'],
    enabled: !!id,
    queryFn: ({ signal }) => readAll<TeamSummary>(`/${id}/teams`, {}, signal),
  });
}

export function usePublicBracket(id: string | undefined) {
  return useQuery({
    queryKey: [...tournamentKey(id), 'bracket'],
    enabled: !!id,
    refetchInterval: REFRESH_MS,
    queryFn: ({ signal }) => read<Bracket>(`${BASE}/${id}/bracket`, signal),
  });
}

export function usePublicStandings(id: string | undefined) {
  return useQuery({
    queryKey: [...tournamentKey(id), 'standings'],
    enabled: !!id,
    refetchInterval: REFRESH_MS,
    queryFn: ({ signal }) => read<StandingRow[]>(`${BASE}/${id}/standings`, signal),
  });
}
