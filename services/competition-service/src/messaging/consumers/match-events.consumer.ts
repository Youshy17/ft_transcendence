import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FixtureStatus } from '../../brackets/fixture.types.js';
import { FixturesService } from '../../brackets/fixtures.service.js';
import { ProcessedEvent } from '../entities/processed-event.entity.js';
import { BadMessageError, RabbitService } from '../rabbit.service.js';
import { MatchFinishedEvent, MatchResultCorrectedEvent, MatchStartedEvent, parseEvent } from './match-events.js';

const QUEUE = 'competition.match_events';

/**
 * match.started marks the fixture as live. match.finished saves the result, then moves the winner on
 * or completes the tournament. match.result_corrected replaces that result (FixturesService.correctResult).
 * The event id is saved in the same transaction, so a duplicate changes nothing.
 */
@Injectable()
export class MatchEventsConsumer implements OnModuleInit {
  private readonly logger = new Logger(MatchEventsConsumer.name);

  constructor(
    private readonly rabbit: RabbitService,
    private readonly fixtures: FixturesService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    if (!this.rabbit.enabled) return;
    await this.rabbit.consume({
      queue: QUEUE,
      keys: ['match.started', 'match.finished', 'match.result_corrected'],
      handler: (key, event) => {
        if (key === 'match.started') return this.started(event);
        if (key === 'match.finished') return this.finished(event);
        return this.corrected(event);
      },
      isReady: () => this.dataSource.query('SELECT 1').then(() => true, () => false),
    });
  }

  private async started(raw: unknown): Promise<void> {
    const event = parseEvent(MatchStartedEvent, raw);
    await this.fixtures.lockedFixture(event.matchId, async (m, _t, f) => {
      if (!(await this.isNew(m, event.eventId))) return;
      // a late match.started must not bring a finished or cancelled match back
      if (f.status !== FixtureStatus.SCHEDULED) {
        this.logger.warn(`match.started ignored: fixture ${f.id} is ${f.status}`);
        return;
      }
      f.status = FixtureStatus.LIVE;
      await m.save(f);
    });
  }

  private async finished(raw: unknown): Promise<void> {
    const event = parseEvent(MatchFinishedEvent, raw);
    await this.fixtures.lockedFixture(event.matchId, async (m, t, f, emit) => {
      if (!(await this.isNew(m, event.eventId))) return;
      if ((event.homeTeamId ?? f.homeTeamId) !== f.homeTeamId || (event.awayTeamId ?? f.awayTeamId) !== f.awayTeamId) {
        throw new BadMessageError('the teams are not those of the fixture');
      }
      await this.fixtures.applyResult(m, t, f, event, event.actorId ?? null, emit);
    });
  }

  private async corrected(raw: unknown): Promise<void> {
    const event = parseEvent(MatchResultCorrectedEvent, raw);
    await this.fixtures.lockedFixture(event.matchId, async (m, t, f, emit) => {
      if (!(await this.isNew(m, event.eventId))) return;
      if (event.homeTeamId !== f.homeTeamId || event.awayTeamId !== f.awayTeamId) {
        throw new BadMessageError('the teams are not those of the fixture');
      }
      await this.fixtures.correctResult(m, t, f, event, emit);
    });
  }

  private async isNew(m: EntityManager, eventId: string): Promise<boolean> {
    const res = await m
      .createQueryBuilder()
      .insert()
      .into(ProcessedEvent)
      .values({ eventId })
      .orIgnore()
      .returning('event_id')
      .execute();
    return res.raw.length === 1;
  }
}
