import { Check, Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export enum TournamentStatus {
  REGISTRATION_OPEN = 'registration_open',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

/** what competition-service said about a tournament, plus the totals of its finished matches */
@Entity('tournaments')
@Check('tournaments_counters', 'matches_played >= 0 AND goals >= 0')
export class Tournament {
  @PrimaryColumn({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  // null when the tournament was opened before stats-service first ran
  @Column({ type: 'varchar', length: 255, nullable: true })
  name: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  format: string | null;

  @Column({ type: 'enum', enum: TournamentStatus })
  status: TournamentStatus;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ name: 'winner_team_id', type: 'uuid', nullable: true })
  winnerTeamId: string | null;

  @Column({ name: 'matches_played', type: 'int', default: 0 })
  matchesPlayed: number;

  @Column({ type: 'int', default: 0 })
  goals: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
