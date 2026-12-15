import atlasCover from '../assets/v9/atlas.webp';
import championsCover from '../assets/v9/champions.webp';
import winterCover from '../assets/v9/winter.webp';
import type { TournamentListItem } from '../api/competitionTypes';

export type FeaturedTournament = {
  id: string;
  name: string;
  format: 'League' | 'Knockout';
  status: 'Upcoming' | 'In progress' | 'Completed';
  cover?: string;
};

// The tournament API has no cover images yet: rotate the V9 artwork.
const covers = [championsCover, winterCover, atlasCover] as const;

const statusLabels: Partial<Record<TournamentListItem['status'], FeaturedTournament['status']>> = {
  registration_open: 'Upcoming',
  registration_closed: 'Upcoming',
  in_progress: 'In progress',
  completed: 'Completed',
};

// Drafts are never listed for guests; cancelled tournaments are left out of the homepage.
export function toFeaturedTournaments(items: readonly TournamentListItem[]): FeaturedTournament[] {
  return items.flatMap((item): FeaturedTournament[] => {
    const status = statusLabels[item.status];
    if (!status) return [];
    return [{
      id: item.id,
      name: item.name,
      format: item.format === 'round_robin' ? 'League' : 'Knockout',
      status,
    }];
  }).map((tournament, index) => ({ ...tournament, cover: covers[index % covers.length] }));
}
