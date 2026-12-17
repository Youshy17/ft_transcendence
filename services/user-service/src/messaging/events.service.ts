import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { RabbitService } from './rabbit.service.js';

/** every event this service publishes (catalog: platform contracts, "Events and sockets") */
export type UserEvent = `user.${
  | 'profile_created' | 'profile_updated' | 'user_deleted' | 'user_restored' | 'roles_changed'
  | 'player_profile_created' | 'player_profile_updated' | 'player_profile_deleted'
  | 'friend_request_sent' | 'friend_request_accepted' | 'friend_request_rejected' | 'friend_request_cancelled'
  | 'friend_removed' | 'user_blocked' | 'user_unblocked'}`;

export interface EventInput {
  /** who did it */
  actorId: string;
  /** who gets a notification; may be empty (someone who deletes their own account) */
  notify: string[];
  data: Record<string, unknown>;
}

export type Emit = (key: UserEvent, event: EventInput) => void;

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
    const queue: [UserEvent, EventInput][] = [];
    const result = await this.dataSource.transaction((m) => fn(m, (key, event) => queue.push([key, event])));
    for (const [key, event] of queue) this.publish(key, event);
    return result;
  }

  /** a failed publish is logged and never fails the request: the data is already saved */
  private publish(key: UserEvent, { actorId, notify, data }: EventInput): void {
    try {
      this.rabbit.publish(key, { actorId, notify, ...data });
    } catch (err) {
      this.logger.error(`${key} not published (${(err as Error).message}): ${JSON.stringify(data)}`);
    }
  }
}
