import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum TournamentFormat {
  SINGLE_ELIMINATION = 'single_elimination',
  ROUND_ROBIN = 'round_robin',
}

/** who may play: men's tournaments take male players, women's female ones, mixed both */
export enum TournamentGender {
  MEN = 'men',
  WOMEN = 'women',
  MIXED = 'mixed',
}

/** how teams are placed in the bracket: shuffled, or in the order of their seeds */
export enum Seeding {
  RANDOM = 'random',
  MANUAL = 'manual',
}

export enum TournamentStatus {
  DRAFT = 'draft', // only admins see it
  REGISTRATION_OPEN = 'registration_open', // players create teams, invite, join, submit
  REGISTRATION_CLOSED = 'registration_closed', // admin finishes reviewing
  IN_PROGRESS = 'in_progress', // bracket generated, matches are played
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Entity('tournaments')
@Index('IDX_tournaments_status', ['status'])
export class Tournament {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** an uploaded picture (`/api/competitions/images/<id>`), set by PUT /tournaments/:id/cover */
  @Column({ name: 'cover_url', type: 'varchar', length: 500, nullable: true })
  coverUrl: string | null;

  @Column({ type: 'enum', enum: TournamentFormat })
  format: TournamentFormat;

  // checked when a player joins a team (teams/gender-rule.ts), and locked once registration opens.
  // The default is only for tournaments created before this field existed; new ones must choose.
  @Column({ type: 'enum', enum: TournamentGender, default: TournamentGender.MIXED })
  gender: TournamentGender;

  @Column({ type: 'enum', enum: TournamentStatus, default: TournamentStatus.DRAFT })
  status: TournamentStatus;

  @Column({ name: 'start_date', type: 'timestamptz' })
  startDate: Date;

  @Column({ name: 'end_date', type: 'timestamptz', nullable: true })
  endDate: Date | null;

  // after this moment: no new teams, invites, joins or submissions
  @Column({ name: 'registration_deadline', type: 'timestamptz' })
  registrationDeadline: Date;

  @Column({ name: 'min_teams', type: 'smallint', default: 2 })
  minTeams: number;

  @Column({ name: 'max_teams', type: 'smallint', default: 16 })
  maxTeams: number;

  // the leader counts as one of the players
  @Column({ name: 'min_players_per_team', type: 'smallint', default: 1 })
  minPlayersPerTeam: number;

  @Column({ name: 'max_players_per_team', type: 'smallint', default: 11 })
  maxPlayersPerTeam: number;

  // league only: 1 = every pair meets once, 2 = home and away
  @Column({ type: 'smallint', default: 1 })
  legs: number;

  // each half of a match, in minutes; match-service gets it with every fixture
  @Column({ name: 'half_duration_minutes', type: 'smallint', default: 45 })
  halfDurationMinutes: number;

  @Column({ name: 'points_win', type: 'smallint', default: 3 })
  pointsWin: number;

  @Column({ name: 'points_draw', type: 'smallint', default: 1 })
  pointsDraw: number;

  @Column({ name: 'points_loss', type: 'smallint', default: 0 })
  pointsLoss: number;

  @Column({ type: 'enum', enum: Seeding, default: Seeding.RANDOM })
  seeding: Seeding;

  @Column({ name: 'winner_team_id', type: 'uuid', nullable: true })
  winnerTeamId: string | null;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
