import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProcessedEvent } from './entities/processed-event.entity.js';
import { EventsService } from './events.service.js';
import { RabbitService } from './rabbit.service.js';

// Global: any feature module can publish events and register a consumer.
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([ProcessedEvent])],
  providers: [RabbitService, EventsService],
  exports: [RabbitService, EventsService],
})
export class MessagingModule {}
