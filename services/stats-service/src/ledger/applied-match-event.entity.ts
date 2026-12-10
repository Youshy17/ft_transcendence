import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

export enum LedgerType {
  GOAL = 'goal',
  CARD = 'card',
}

export enum Card {
  YELLOW = 'yellow',
  RED = 'red',
}

/** every goal and card that was added to the counters, so that an undo takes away exactly the same */
@Entity('applied_match_events')
export class AppliedMatchEvent {
  @PrimaryColumn({ name: 'match_event_id', type: 'uuid' })
  matchEventId: string;

  @Index()
  @Column({ name: 'match_id', type: 'uuid' })
  matchId: string;

  @Column({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @Column({ type: 'enum', enum: LedgerType })
  type: LedgerType;

  // goal: the team that gets it (for an own goal, not the team of the player); card: the player's team
  @Column({ name: 'team_id', type: 'uuid' })
  teamId: string;

  @Column({ name: 'player_id', type: 'uuid' })
  playerId: string;

  @Column({ name: 'assist_player_id', type: 'uuid', nullable: true })
  assistPlayerId: string | null;

  @Column({ name: 'own_goal', type: 'boolean', default: false })
  ownGoal: boolean;

  @Column({ type: 'enum', enum: Card, nullable: true })
  card: Card | null;

  // set when the event was undone, or its match cancelled
  @Column({ name: 'reversed_at', type: 'timestamptz', nullable: true })
  reversedAt: Date | null;
}
