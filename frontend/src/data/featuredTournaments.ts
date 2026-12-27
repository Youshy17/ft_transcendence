import atlasCover from '../assets/v9/atlas.webp';
import championsCover from '../assets/v9/champions.webp';
import winterCover from '../assets/v9/winter.webp';
import type { TournamentListItem } from '../api/competitionTypes';
import { formatDate, tournamentGenderLabels } from '../components/dashboard/dashboardModel';

export type FeaturedTournament = {
  id: string;
  name: string;
  format: 'League' | 'Knockout';
  // who can play: "Men's", "Women's" or "Mixed"
  gender?: string;
  status: 'Upcoming' | 'In progress' | 'Completed';
  // starting day and teams
  note: string;
  cover?: string;
};

// The organizer's cover picture; a tournament without one gets the V9 artwork, in turn.
const covers = [championsCover, winterCover, atlasCover] as const;

const statusLabels: Partial<Record<TournamentListItem['status'], FeaturedTournament['status']>> = {
  registration_open: 'Upcoming',
  registration_closed: 'Upcoming',
  in_progress: 'In progress',
  completed: 'Completed',
};

// Drafts are never listed for guests; cancelled tournaments are left out.
export function toFeaturedTournaments(items: readonly TournamentListItem[]): FeaturedTournament[] {
  return items.flatMap((item): FeaturedTournament[] => {
    const status = statusLabels[item.status];
    if (!status) return [];
    return [{
      id: item.id,
      name: item.name,
      format: item.format === 'round_robin' ? 'League' : 'Knockout',
      gender: tournamentGenderLabels[item.gender],
      status,
      note: `${formatDate(item.startDate)}, ${item.teams.approved} ${item.teams.approved === 1 ? 'team' : 'teams'}`,
      cover: item.coverUrl ?? undefined,
    }];
  }).map((tournament, index) => ({ ...tournament, cover: tournament.cover ?? covers[index % covers.length] }));
}
