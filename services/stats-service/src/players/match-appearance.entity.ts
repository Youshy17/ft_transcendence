import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** a player who was on the pitch: a starter, or a substitute who came on */
@Entity('match_appearances')
export class MatchAppearance {
  @PrimaryColumn({ name: 'match_id', type: 'uuid' })
  matchId: string;

  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  @Column({ name: 'team_id', type: 'uuid' })
  teamId: string;

  @Column({ type: 'boolean' })
  started: boolean;

  // the substitution that brought the player on (null for a starter): its undo deletes this row
  @Index()
  @Column({ name: 'match_event_id', type: 'uuid', nullable: true })
  matchEventId: string | null;

  // true once the match finished and matchesPlayed (and starts) were added
  @Column({ type: 'boolean', default: false })
  counted: boolean;
}
