import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Team } from './team.entity.js';

/**
 * invite: the leader asks a player. The player accepts or rejects; the leader can cancel.
 * join: a player asks the team. The leader accepts or rejects; the player can cancel.
 */
export enum RequestType {
  INVITE = 'invite',
  JOIN = 'join',
}

export enum RequestStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled', // by its sender, or by the system (player joined another team, roster locked, team disbanded)
}

@Entity('team_requests')
// at most one open request (invite OR join) between a team and a player
@Index('UQ_team_requests_pending', ['teamId', 'userId'], { unique: true, where: `"status" = 'pending'` })
@Index('IDX_team_requests_user_status', ['userId', 'status'])
@Index('IDX_team_requests_team_status', ['teamId', 'status'])
export class TeamRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: RequestType })
  type: RequestType;

  @Column({ type: 'enum', enum: RequestStatus, default: RequestStatus.PENDING })
  status: RequestStatus;

  @Column({ name: 'team_id', type: 'uuid' })
  teamId: string;

  @ManyToOne(() => Team, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'team_id' })
  team: Relation<Team>;

  @Column({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  // the player concerned (invited, or asking to join)
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  message: string | null;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById: string;

  @Column({ name: 'responded_by_id', type: 'uuid', nullable: true })
  respondedById: string | null;

  @Column({ name: 'responded_at', type: 'timestamptz', nullable: true })
  respondedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
