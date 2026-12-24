import { Global, Module } from '@nestjs/common';
import { EventsService } from './events.service.js';
import { RabbitService } from './rabbit.service.js';

@Global()
@Module({
  providers: [RabbitService, EventsService],
  exports: [RabbitService, EventsService],
})
export class MessagingModule {}
