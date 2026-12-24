import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Tournament } from '../../tournaments/entities/tournament.entity.js';

/** A moderator runs the matches of one tournament. It isn't a global role, so it isn't in the token. */
@Entity('tournament_moderators')
@Index('IDX_tournament_moderators_user', ['userId'])
export class TournamentModerator {
  @PrimaryColumn({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => Tournament, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tournament_id' })
  tournament: Relation<Tournament>;

  @Column({ name: 'assigned_by_id', type: 'uuid' })
  assignedById: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
