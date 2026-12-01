import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { PlayerProfile } from './player-profile.entity.js';
import type { Relation } from 'typeorm';   // separate line, with "type"

@Entity('player_stats')
export class PlayerStats {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id', type: 'uuid' })
  playerId: string;

  @OneToOne(() => PlayerProfile, (profile) => profile.stats, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'player_id' })
  player: Relation<PlayerProfile>;

  @Column({ type: 'int', default: 0 })
  goals: number;

  @Column({ type: 'int', default: 0 })
  starts: number;

  @Column({ type: 'int', default: 0 })
  assists: number;

  @Column({ name: 'yellow_cards', type: 'int', default: 0 })
  yellowCards: number;

  @Column({ name: 'red_cards', type: 'int', default: 0 })
  redCards: number;

  @Column({ name: 'matches_played', type: 'int', default: 0 })
  matchesPlayed: number;
}