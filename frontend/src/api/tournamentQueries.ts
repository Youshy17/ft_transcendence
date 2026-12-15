import { useQuery } from '@tanstack/react-query';
import { toFeaturedTournaments } from '../data/featuredTournaments';
import type { TournamentPage } from './competitionTypes';
import { requestJson } from './request';

const FEATURED_LIMIT = 12;

// Public list: sent without a token so it matches what every guest sees.
export function useFeaturedTournaments() {
  return useQuery({
    queryKey: ['public', 'competitions', 'tournaments', { limit: FEATURED_LIMIT, sort: 'createdAt', order: 'desc' }] as const,
    queryFn: async ({ signal }) => {
      const response = await requestJson<TournamentPage>(
        `/api/competitions/tournaments?limit=${FEATURED_LIMIT}&sort=createdAt&order=desc`,
        { signal },
      );
      const items = response.kind === 'data' && Array.isArray(response.data.items) ? response.data.items : [];
      return toFeaturedTournaments(items);
    },
    staleTime: 60_000,
  });
}
