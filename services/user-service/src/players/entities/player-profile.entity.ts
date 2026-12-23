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
import { PlayerPosition } from '../../common/enums/player-position.enum.js';
import { PreferredFoot } from '../../common/enums/preferred-foot.enum.js';
import { Gender } from '../../common/enums/gender.enum.js';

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

  @Column({ type: 'real' })
  height: number;

  @Column({ type: 'real' })
  weight: number;

  @Column({ name: 'jersey_number', type: 'smallint' })
  jerseyNumber: number;

  // A player chooses it once; after that only an admin changes it (PlayersService.updateProfile).
  // null only on player profiles made before it existed (December 2026).
  @Column({ type: 'enum', enum: Gender, nullable: true })
  gender: Gender | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}