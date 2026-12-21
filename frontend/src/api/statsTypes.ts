// Wire types for stats-service (read only, no token needed). Rows carry ids; names come from
// user-service and competition-service.

export type Counters = {
  matchesPlayed: number;
  starts: number;
  goals: number;
  ownGoals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
};

export type PlayerStats = {
  userId: string;
  totals: Counters;
  byTournament: (Counters & { tournamentId: string; teamId: string | null; teamName: string | null })[];
};

export type LeaderboardRow = Counters & {
  rank: number;
  userId: string;
  tournamentId: string | null;
  teamId: string | null;
  teamName: string | null;
};

export type TournamentStatsSummary = {
  tournamentId: string;
  name: string | null;
  status: string;
  teams: number;
  matchesPlayed: number;
  goals: number;
  goalsPerMatch: number;
  winnerTeamId: string | null;
  topScorer: { userId: string; goals: number } | null;
};

export type TeamStats = {
  teamId: string;
  // null until the team's first match event
  tournamentId: string | null;
  teamName: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
};
