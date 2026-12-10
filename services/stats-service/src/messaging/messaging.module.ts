import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppliedMatchEvent } from '../ledger/applied-match-event.entity.js';
import { ProcessedEvent } from './processed-event.entity.js';
import { RabbitService } from './rabbit.service.js';
import { StatsEventsConsumer } from './stats-events.consumer.js';

@Module({
  imports: [TypeOrmModule.forFeature([ProcessedEvent, AppliedMatchEvent])],
  providers: [RabbitService, StatsEventsConsumer],
  exports: [RabbitService],
})
export class MessagingModule {}
