// No TypeORM here: the generators and their unit tests only need these plain types.

export enum FixtureStatus {
  WAITING = 'waiting', // knockout: one or both teams not known yet
  SCHEDULED = 'scheduled', // both teams known, can be played
  LIVE = 'live',
  FINISHED = 'finished',
  BYE = 'bye', // one team only: it goes through without playing
  CANCELLED = 'cancelled',
}

export enum NextSlot {
  HOME = 'home',
  AWAY = 'away',
}

export enum DecidedBy {
  REGULAR = 'regular',
  EXTRA_TIME = 'extra_time',
  PENALTIES = 'penalties',
}

/** what a generator returns: one row of the fixtures table, without the tournament */
export interface PlannedFixture {
  id: string;
  round: number; // from 1
  position: number; // from 0, inside the round
  leg: number; // 1, or 2 for the second half of a home-and-away league
  homeTeamId: string | null;
  awayTeamId: string | null;
  status: FixtureStatus;
  winnerTeamId: string | null;
  nextFixtureId: string | null; // knockout: where the winner goes
  nextSlot: NextSlot | null;
}
