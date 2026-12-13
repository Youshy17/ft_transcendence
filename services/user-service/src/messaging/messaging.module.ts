import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthEventsConsumer } from './consumers/auth-events.consumer.js';
import { ProcessedEvent } from './entities/processed-event.entity.js';
import { EventsService } from './events.service.js';
import { RabbitService } from './rabbit.service.js';

// Global: any feature module can publish events and register a consumer.
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([ProcessedEvent])],
  providers: [RabbitService, EventsService, AuthEventsConsumer],
  exports: [RabbitService, EventsService],
})
export class MessagingModule {}
