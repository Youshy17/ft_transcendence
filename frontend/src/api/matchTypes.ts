// Wire types for match-service (services/match-service/src/lib/matchStore.js). Dates arrive as ISO strings.
export type MatchStatus = 'scheduled' | 'live' | 'finished' | 'cancelled';

// A match has the same id as its fixture in competition-service.
export type Match = {
  id: string;
  tournamentId: string;
  round: number | null;
  knockout: boolean;
  // minutes in each half, 1 to 45, from the tournament
  halfDurationMinutes: number;
  homeTeamId: string;
  awayTeamId: string;
  status: MatchStatus;
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  homeScore: number;
  awayScore: number;
  decidedBy: 'regular' | 'extra_time' | 'penalties' | null;
  penaltiesHome: number | null;
  penaltiesAway: number | null;
  winnerTeamId: string | null;
  // set by a correction (POST /:id/corrections). awarded: the win was given to winnerTeamId whatever the score
  awarded: boolean;
  correctedAt: string | null;
  correctedById: string | null;
  correctionReason: string | null;
};

export type MatchEvent = {
  id: string;
  matchId: string;
  type: 'goal' | 'card' | 'substitution';
  // for an own goal, the team that gets the goal
  teamId: string;
  minute: number;
  // the scorer, the booked player, or the player going off
  playerId: string;
  assistPlayerId: string | null;
  ownGoal: boolean;
  card: 'yellow' | 'red' | null;
  playerInId: string | null;
  createdAt: string;
};

export type Lineup = { teamId: string; starters: string[]; bench: string[] };
export type Lineups = { home: Lineup; away: Lineup };
