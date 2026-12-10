import { Check, Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** one player in one tournament; career totals are the sum of these rows */
@Entity('player_tournament_stats')
@Check(
  'player_stats_counters',
  `matches_played >= 0 AND starts >= 0 AND goals >= 0 AND own_goals >= 0 AND assists >= 0
   AND yellow_cards >= 0 AND red_cards >= 0`,
)
export class PlayerTournamentStats {
  @PrimaryColumn({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @Index()
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  // null only for an own goal by a player we know nothing else about
  @Column({ name: 'team_id', type: 'uuid', nullable: true })
  teamId: string | null;

  @Column({ name: 'matches_played', type: 'int', default: 0 })
  matchesPlayed: number;

  @Column({ type: 'int', default: 0 })
  starts: number;

  @Column({ type: 'int', default: 0 })
  goals: number;

  @Column({ name: 'own_goals', type: 'int', default: 0 })
  ownGoals: number;

  @Column({ type: 'int', default: 0 })
  assists: number;

  @Column({ name: 'yellow_cards', type: 'int', default: 0 })
  yellowCards: number;

  @Column({ name: 'red_cards', type: 'int', default: 0 })
  redCards: number;
}
