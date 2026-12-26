import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Tournament } from '../tournaments/entities/tournament.entity.js';

/**
 * An uploaded picture: a team logo or a tournament cover. It lives in the database, so backups have it and
 * it needs no volume. Deleting the tournament deletes its pictures.
 */
@Entity('images')
@Index('IDX_images_tournament', ['tournamentId'])
export class Image {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @ManyToOne(() => Tournament, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tournament_id' })
  tournament: Relation<Tournament>;

  @Column({ name: 'content_type', type: 'varchar', length: 20 })
  contentType: string;

  /** not loaded unless asked for, so a query never pulls the bytes by mistake */
  @Column({ type: 'bytea', select: false })
  data: Buffer;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
