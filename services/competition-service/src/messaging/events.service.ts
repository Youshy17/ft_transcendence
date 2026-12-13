import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { RabbitService } from './rabbit.service.js';

/** every event this service publishes (catalog: platform contracts, "Events and sockets") */
export type CompetitionEvent = `competition.${
  | 'tournament_created' | 'tournament_updated' | 'tournament_deleted' | 'tournament_approved'
  | 'tournament_started' | 'tournament_completed' | 'tournament_cancelled'
  | 'team_created' | 'team_updated' | 'team_deleted' | 'team_member_joined' | 'team_member_left'
  | 'team_request_created' | 'team_request_answered'
  | 'team_submitted' | 'team_registered' | 'team_rejected' | 'team_withdrawn'
  | 'moderator_assigned' | 'moderator_removed'
  | 'fixture_ready' | 'fixture_scheduled'}`;

export interface EventInput {
  /** who did it; null when no user did (a match result) */
  actorId: string | null;
  /** who gets a notification; the actor when nobody else is concerned */
  notify: string[];
  data: Record<string, unknown>;
}

export type Emit = (key: CompetitionEvent, event: EventInput) => void;

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly rabbit: RabbitService,
  ) {}

  /**
   * A transaction that can emit events. They are published only after the commit, in order:
   * a rolled back change never reaches the other services.
   */
  async transaction<T>(fn: (m: EntityManager, emit: Emit) => Promise<T>): Promise<T> {
    const queue: [CompetitionEvent, EventInput][] = [];
    const result = await this.dataSource.transaction((m) => fn(m, (key, event) => queue.push([key, event])));
    for (const [key, event] of queue) this.publish(key, event);
    return result;
  }

  /** a failed publish is logged and never fails the request: the data is already saved */
  private publish(key: CompetitionEvent, { actorId, notify, data }: EventInput): void {
    const ids = [...new Set(notify.length ? notify : [actorId])].filter(Boolean);
    try {
      this.rabbit.publish(key, { actorId, notify: ids, ...data });
    } catch (err) {
      this.logger.error(`${key} not published (${(err as Error).message}): ${JSON.stringify(data)}`);
    }
  }
}
