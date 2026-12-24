// Plain types without TypeORM: the generators and their tests only need these.

export enum FixtureStatus {
  WAITING = 'waiting',
  SCHEDULED = 'scheduled',
  LIVE = 'live',
  FINISHED = 'finished',
  BYE = 'bye',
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
  round: number;
  position: number;
  leg: number;
  homeTeamId: string | null;
  awayTeamId: string | null;
  status: FixtureStatus;
  winnerTeamId: string | null;
  nextFixtureId: string | null;
  nextSlot: NextSlot | null;
}
