import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Team } from '../../teams/entities/team.entity.js';
import { Tournament } from '../../tournaments/entities/tournament.entity.js';
import { DecidedBy, FixtureStatus, NextSlot } from '../fixture.types.js';

/** One match of a tournament. match-service uses the same id for its match. */
@Entity('fixtures')
@Index('UQ_fixtures_slot', ['tournamentId', 'round', 'position', 'leg'], { unique: true })
@Index('IDX_fixtures_tournament_status', ['tournamentId', 'status'])
export class Fixture {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @ManyToOne(() => Tournament, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tournament_id' })
  tournament: Relation<Tournament>;

  @Column({ type: 'smallint' })
  round: number;

  @Column({ type: 'smallint' })
  position: number;

  @Column({ type: 'smallint', default: 1 })
  leg: number;

  @Column({ name: 'home_team_id', type: 'uuid', nullable: true })
  homeTeamId: string | null;

  @ManyToOne(() => Team)
  @JoinColumn({ name: 'home_team_id' })
  homeTeam: Relation<Team> | null;

  @Column({ name: 'away_team_id', type: 'uuid', nullable: true })
  awayTeamId: string | null;

  @ManyToOne(() => Team)
  @JoinColumn({ name: 'away_team_id' })
  awayTeam: Relation<Team> | null;

  @Column({ type: 'enum', enum: FixtureStatus })
  status: FixtureStatus;

  @Column({ name: 'scheduled_at', type: 'timestamptz', nullable: true })
  scheduledAt: Date | null;

  @Column({ name: 'home_score', type: 'smallint', nullable: true })
  homeScore: number | null;

  @Column({ name: 'away_score', type: 'smallint', nullable: true })
  awayScore: number | null;

  // null for a league draw
  @Column({ name: 'winner_team_id', type: 'uuid', nullable: true })
  winnerTeamId: string | null;

  @Column({ name: 'decided_by', type: 'enum', enum: DecidedBy, nullable: true })
  decidedBy: DecidedBy | null;

  // set when a finished match is corrected; awarded: the win was given to winnerTeamId whatever the score
  @Column({ type: 'boolean', default: false })
  awarded: boolean;

  @Column({ name: 'corrected_at', type: 'timestamptz', nullable: true })
  correctedAt: Date | null;

  @Column({ name: 'corrected_by_id', type: 'uuid', nullable: true })
  correctedById: string | null;

  @Column({ name: 'correction_reason', type: 'varchar', length: 500, nullable: true })
  correctionReason: string | null;

  // knockout: the winner goes to this fixture, on this side
  @Column({ name: 'next_fixture_id', type: 'uuid', nullable: true })
  nextFixtureId: string | null;

  @Column({ name: 'next_slot', type: 'enum', enum: NextSlot, nullable: true })
  nextSlot: NextSlot | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
