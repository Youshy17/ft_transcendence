export type FeatureId = 'competitions' | 'teams' | 'matches' | 'standings';

type FeatureSlide = {
  id: FeatureId;
  label: string;
  heading: [string, string];
  description: string;
  benefits: readonly string[];
};

export const featureSlides: readonly FeatureSlide[] = [
  {
    id: 'competitions',
    label: 'Competitions',
    heading: ['Your competition.', 'Your format.'],
    description: 'From a local knockout cup to a full football league, build a competition that works for your community.',
    benefits: ['League and knockout formats', 'Tournament configuration', 'Centralized competition management'],
  },
  {
    id: 'teams',
    label: 'Teams & players',
    heading: ['Build a team.', 'Bring it together.'],
    description: 'Manage participating teams, their players and lineups from a single competition workspace.',
    benefits: ['Team registrations', 'Player lists and profiles', 'Team lineups'],
  },
  {
    id: 'matches',
    label: 'Matches',
    heading: ['Every match.', 'Perfectly organized.'],
    description: 'Plan fixtures, keep track of matchdays and record results in one place.',
    benefits: ['Match schedules', 'Fixture management', 'Score recording'],
  },
  {
    id: 'standings',
    label: 'Standings & stats',
    heading: ['Follow the game.', 'Beyond the score.'],
    description: 'Keep the competition visible with league tables, match results and player statistics.',
    benefits: ['Tournament standings', 'Match results', 'Player statistics'],
  },
];
