import { Module } from '@nestjs/common';
import { UsersClient } from './users-client.service.js';

@Module({
  providers: [UsersClient],
  exports: [UsersClient],
})
export class IntegrationsModule {}
