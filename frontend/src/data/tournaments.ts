export type Tournament = {
  id: string;
  name: string;
  description: string;
  format: 'League' | 'Knockout';
  status: 'In progress' | 'Upcoming' | 'Completed';
  teamCount: number;
  monogram: string;
  accent: 'blue' | 'green' | 'orange';
};

export const mockTournaments: readonly Tournament[] = [
  {
    id: 'interdepartment-league',
    name: 'Interdepartment League',
    description: 'Department teams play a round-robin season for the campus title.',
    format: 'League',
    status: 'In progress',
    teamCount: 8,
    monogram: 'IL',
    accent: 'blue',
  },
  {
    id: 'campus-cup',
    name: 'Campus Cup',
    description: 'A single-elimination cup open to teams from across campus.',
    format: 'Knockout',
    status: 'Upcoming',
    teamCount: 16,
    monogram: 'CC',
    accent: 'green',
  },
  {
    id: 'five-a-side-shield',
    name: 'Five-a-Side Shield',
    description: 'A short knockout tournament for five-player teams.',
    format: 'Knockout',
    status: 'Completed',
    teamCount: 8,
    monogram: '5S',
    accent: 'orange',
  },
];
