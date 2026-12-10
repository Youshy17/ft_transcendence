import {
  BeforeInsert,
  BeforeUpdate,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Tournament } from '../../tournaments/entities/tournament.entity.js';
import { TeamMember } from './team-member.entity.js';

/**
 * The team's own status IS its registration:
 *   forming  -> leader invites, players ask to join (roster open)
 *   pending  -> submitted, waiting for the admin (roster locked)
 *   approved -> registered in the tournament (roster locked)
 *   rejected -> admin said no (roster open again; fix and resubmit)
 * withdraw: pending/approved -> forming.  disband: soft delete.
 */
export enum TeamStatus {
  FORMING = 'forming',
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

// new table name: the Step 2 "teams" table (global teams) is no longer used
@Entity('tournament_teams')
// a name is unique inside one tournament (case-insensitive); a disbanded team frees it
@Index('UQ_tournament_teams_name', ['tournamentId', 'nameKey'], { unique: true, where: '"deleted_at" IS NULL' })
@Index('IDX_tournament_teams_status', ['tournamentId', 'status'])
export class Team {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @ManyToOne(() => Tournament, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tournament_id' })
  tournament: Relation<Tournament>;

  @Column({ type: 'varchar', length: 50 })
  name: string;

  // lower-case copy of name, only used by the unique index
  @Column({ name: 'name_key', type: 'varchar', length: 50 })
  nameKey: string;

  @Column({ name: 'short_name', type: 'varchar', length: 5, nullable: true })
  shortName: string | null;

  @Column({ name: 'logo_url', type: 'varchar', length: 500, nullable: true })
  logoUrl: string | null;

  // the player who created the team; also a member
  @Column({ name: 'leader_id', type: 'uuid' })
  leaderId: string;

  // a member chosen by the leader (a label: the leader keeps all rights)
  @Column({ name: 'captain_id', type: 'uuid', nullable: true })
  captainId: string | null;

  @Column({ type: 'enum', enum: TeamStatus, default: TeamStatus.FORMING })
  status: TeamStatus;

  // bracket seed set by an admin (1 = strongest); only used when the tournament's seeding is manual
  @Column({ type: 'smallint', nullable: true })
  seed: number | null;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'reviewed_by_id', type: 'uuid', nullable: true })
  reviewedById: string | null;

  @Column({ name: 'rejection_reason', type: 'varchar', length: 300, nullable: true })
  rejectionReason: string | null;

  @OneToMany(() => TeamMember, (m) => m.team)
  members: Relation<TeamMember[]>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  // soft delete (disband): normal finds skip these rows automatically
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;

  @BeforeInsert()
  @BeforeUpdate()
  setNameKey() {
    if (this.name) this.nameKey = this.name.toLowerCase();
  }
}

/** roster can change (invites, joins, leaving) */
export const rosterOpen = (team: Team) =>
  team.status === TeamStatus.FORMING || team.status === TeamStatus.REJECTED;
