import { Global, Module } from '@nestjs/common';
import { RabbitService } from './rabbit.service.js';

// Global: any feature module can inject RabbitService to publish events.
@Global()
@Module({
  providers: [RabbitService],
  exports: [RabbitService],
})
export class MessagingModule {}
