import { Check, Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('team_tournament_stats')
@Check(
  'team_stats_counters',
  `played >= 0 AND won >= 0 AND drawn >= 0 AND lost >= 0 AND goals_for >= 0 AND goals_against >= 0
   AND clean_sheets >= 0 AND yellow_cards >= 0 AND red_cards >= 0`,
)
export class TeamTournamentStats {
  @PrimaryColumn({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @PrimaryColumn({ name: 'team_id', type: 'uuid' })
  teamId: string;

  @Column({ type: 'int', default: 0 })
  played: number;

  @Column({ type: 'int', default: 0 })
  won: number;

  @Column({ type: 'int', default: 0 })
  drawn: number;

  @Column({ type: 'int', default: 0 })
  lost: number;

  @Column({ name: 'goals_for', type: 'int', default: 0 })
  goalsFor: number;

  @Column({ name: 'goals_against', type: 'int', default: 0 })
  goalsAgainst: number;

  @Column({ name: 'clean_sheets', type: 'int', default: 0 })
  cleanSheets: number;

  @Column({ name: 'yellow_cards', type: 'int', default: 0 })
  yellowCards: number;

  @Column({ name: 'red_cards', type: 'int', default: 0 })
  redCards: number;
}
