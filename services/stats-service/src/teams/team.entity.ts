import { Column, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export enum TeamStatus {
  REGISTERED = 'registered',
  WITHDRAWN = 'withdrawn',
  DELETED = 'deleted',
}

/** a team belongs to one tournament; kept here for its name */
@Entity('teams')
export class Team {
  @PrimaryColumn({ name: 'team_id', type: 'uuid' })
  teamId: string;

  @Index()
  @Column({ name: 'tournament_id', type: 'uuid' })
  tournamentId: string;

  // null when the team was registered before stats-service first ran
  @Column({ type: 'varchar', length: 255, nullable: true })
  name: string | null;

  @Column({ type: 'enum', enum: TeamStatus })
  status: TeamStatus;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
