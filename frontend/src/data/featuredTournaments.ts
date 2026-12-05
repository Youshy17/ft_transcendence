import atlasCover from '../assets/v9/atlas.webp';
import championsCover from '../assets/v9/champions.webp';
import winterCover from '../assets/v9/winter.webp';
import type { Tournament } from './tournaments';

export type FeaturedTournament = Pick<Tournament, 'id' | 'name' | 'format' | 'status'> & {
  cover?: string;
};

export const featuredTournaments: readonly FeaturedTournament[] = [
  { id: 'champions-cup', name: 'Champions Cup', format: 'Knockout', status: 'Upcoming', cover: championsCover },
  { id: 'winter-league', name: 'Winter League', format: 'League', status: 'In progress', cover: winterCover },
  { id: 'atlas-trophy', name: 'Atlas Trophy', format: 'Knockout', status: 'Completed', cover: atlasCover },
];
