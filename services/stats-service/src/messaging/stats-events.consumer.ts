import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { competitionHandlers } from './handlers/competition.handlers.js';
import { EventHandler } from './handlers/handler.js';
import { matchHandlers } from './handlers/match.handlers.js';
import { insertMissing } from './handlers/rows.js';
import { ProcessedEvent } from './processed-event.entity.js';
import { RabbitService } from './rabbit.service.js';

export const QUEUE = 'stats.events';
export const DEAD_QUEUE = 'stats.events.dead';

const handlers: Record<string, EventHandler> = { ...competitionHandlers, ...matchHandlers };

/** the only way into the database: one transaction per event, each event applied once */
@Injectable()
export class StatsEventsConsumer implements OnModuleInit {
  constructor(
    private readonly rabbit: RabbitService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    if (!this.rabbit.enabled) return;
    await this.rabbit.consume({
      queue: QUEUE,
      keys: Object.keys(handlers),
      deadQueue: DEAD_QUEUE,
      handler: (key, event) => this.handle(key, event),
      isReady: () => this.dataSource.query('SELECT 1').then(() => true, () => false),
    });
  }

  /**
   * The event id is saved in the same transaction as the counters. Delivered twice, the event changes nothing;
   * if its handler fails, the id is rolled back too, so the event can be tried again.
   */
  async handle(routingKey: string, raw: unknown): Promise<void> {
    const handler = handlers[routingKey];
    if (!handler) return; // a binding left by an older version
    const { eventId, apply } = handler(raw);
    await this.dataSource.transaction(async (m) => {
      if (await insertMissing(m, ProcessedEvent, [{ eventId }])) await apply(m);
    });
  }
}
