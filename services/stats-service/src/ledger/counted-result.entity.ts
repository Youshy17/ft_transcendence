import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** the result each finished match added to the team counters, so a corrected result can take it away again */
@Entity('match_results')
export class CountedResult {
  @PrimaryColumn({ name: 'match_id', type: 'uuid' })
  matchId: string;

  @Index()
  @Column({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @Column({ name: 'home_team_id', type: 'uuid' })
  homeTeamId: string;

  @Column({ name: 'away_team_id', type: 'uuid' })
  awayTeamId: string;

  @Column({ name: 'home_score', type: 'smallint' })
  homeScore: number;

  @Column({ name: 'away_score', type: 'smallint' })
  awayScore: number;

  // null for a league draw
  @Column({ name: 'winner_team_id', type: 'uuid', nullable: true })
  winnerTeamId: string | null;

  @CreateDateColumn({ name: 'counted_at', type: 'timestamptz' })
  countedAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
