import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/users.entity.js';
import { PlayerStats } from './player-stats.entity.js';
import { PlayerPosition } from '../../common/enums/player-position.enum.js';
import { PreferredFoot } from '../../common/enums/preferred-foot.enum.js';
import type { Relation } from 'typeorm';   // separate line, with "type"

@Entity('player_profiles')
export class PlayerProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: PlayerPosition })
  position: PlayerPosition;

  @Column({ name: 'preferred_foot', type: 'enum', enum: PreferredFoot })
  preferredFoot: PreferredFoot;

  // centimeters
  @Column({ type: 'real' })
  height: number;

  // kilograms
  @Column({ type: 'real' })
  weight: number;

  @Column({ name: 'jersey_number', type: 'smallint' })
  jerseyNumber: number;

  // a player can belong to many teams
  @Column({ name: 'team_ids', type: 'uuid', array: true, default: () => "'{}'" })
  teamIds: string[];

  @OneToOne(() => PlayerStats, (stats) => stats.player)
  stats: Relation<PlayerStats>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}