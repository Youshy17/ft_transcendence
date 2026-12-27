// Wire types for competition-service (services/competition-service/src). Dates arrive as ISO strings.
export type TournamentFormat = 'single_elimination' | 'round_robin';
export type TournamentStatus = 'draft' | 'registration_open' | 'registration_closed' | 'in_progress' | 'completed' | 'cancelled';
export type Seeding = 'random' | 'manual';
// who may play: men's take male players, women's female ones, mixed everybody
export type TournamentGender = 'men' | 'women' | 'mixed';
export type TeamStatus = 'forming' | 'pending' | 'approved' | 'rejected';
export type RequestType = 'invite' | 'join';
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';
export type FixtureStatus = 'waiting' | 'scheduled' | 'live' | 'finished' | 'bye' | 'cancelled';

export type Paged<T> = { items: T[]; total: number; page: number; limit: number };

// tournaments.service.ts toResponse
export type Tournament = {
  id: string;
  name: string;
  description: string | null;
  // an uploaded picture (/api/competitions/images/<id>), null without one
  coverUrl: string | null;
  format: TournamentFormat;
  gender: TournamentGender;
  status: TournamentStatus;
  startDate: string;
  endDate: string | null;
  registrationDeadline: string;
  registrationOpen: boolean;
  minTeams: number;
  maxTeams: number;
  minPlayersPerTeam: number;
  maxPlayersPerTeam: number;
  legs: number;
  // minutes in each half, 1 to 45
  halfDurationMinutes: number;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  seeding: Seeding;
  winnerTeamId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  teams: Record<TeamStatus, number>;
  createdById: string;
  createdAt: string;
  updatedAt: string;
};

export type TournamentListItem = Tournament;
export type TournamentPage = Paged<Tournament>;

export type CreateTournament = {
  name: string;
  description?: string;
  format: TournamentFormat;
  gender: TournamentGender;
  startDate: string;
  endDate?: string;
  registrationDeadline: string;
  minTeams?: number;
  maxTeams?: number;
  minPlayersPerTeam?: number;
  maxPlayersPerTeam?: number;
  legs?: number;
  halfDurationMinutes?: number;
  pointsWin?: number;
  pointsDraw?: number;
  pointsLoss?: number;
};

// PATCH /tournaments/:id once registration has opened: only these can change (gender only while it is a draft)
export type UpdateTournament = Partial<Pick<CreateTournament, 'name' | 'gender' | 'startDate' | 'registrationDeadline' | 'halfDurationMinutes'>> & {
  description?: string | null;
  endDate?: string | null;
};

export type Moderator = { tournamentId: string; userId: string; assignedById: string; createdAt: string };

export type TournamentSummary = Pick<Tournament, 'id' | 'name' | 'format' | 'status' | 'startDate' | 'registrationDeadline' | 'registrationOpen'>;

// teams.service.ts summary
export type TeamSummary = {
  id: string;
  tournamentId: string;
  name: string;
  shortName: string | null;
  logoUrl: string | null;
  leaderId: string;
  captainId: string | null;
  status: TeamStatus;
  seed: number | null;
  memberCount: number;
  minPlayers: number;
  maxPlayers: number;
  isFull: boolean;
  acceptsPlayers: boolean;
  submittedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TeamMember = { userId: string; isLeader: boolean; isCaptain: boolean; joinedAt: string };

// GET /teams/:id
export type TeamDetail = TeamSummary & { members: TeamMember[]; tournament: TournamentSummary };

// GET /teams/mine
export type MyTeam = TeamSummary & { myRole: 'leader' | 'member'; tournament: TournamentSummary };

export type CreateTeam = { name: string; shortName?: string; logoUrl?: string };
export type UpdateTeam = { name?: string; shortName?: string | null; logoUrl?: string | null; captainId?: string | null };

// requests.service.ts toResponse
export type TeamRequest = {
  id: string;
  type: RequestType;
  status: RequestStatus;
  teamId: string;
  tournamentId: string;
  userId: string;
  message: string | null;
  createdById: string;
  respondedById: string | null;
  respondedAt: string | null;
  createdAt: string;
  team?: { id: string; name: string; status: TeamStatus; leaderId: string };
  tournament?: { id: string; name: string; status: TournamentStatus };
};

// brackets.service.ts toResponse
export type FixtureTeam = { id: string; name: string; shortName: string | null; logoUrl: string | null } | null;

export type Fixture = {
  id: string;
  tournamentId: string;
  round: number;
  position: number;
  leg: number;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeTeam: FixtureTeam;
  awayTeam: FixtureTeam;
  status: FixtureStatus;
  scheduledAt: string | null;
  homeScore: number | null;
  awayScore: number | null;
  winnerTeamId: string | null;
  decidedBy: 'regular' | 'extra_time' | 'penalties' | null;
  // set when the finished match was corrected; awarded: the win was given whatever the score
  awarded?: boolean;
  correctedAt?: string | null;
};

export type Bracket = {
  tournamentId: string;
  format: TournamentFormat;
  status: TournamentStatus;
  winnerTeamId: string | null;
  rounds: { round: number; name: string; fixtures: Fixture[] }[];
};

export type StandingRow = {
  rank: number;
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
};
