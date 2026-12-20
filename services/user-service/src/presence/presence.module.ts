import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { PresenceController } from './presence.controller.js';
import { PresenceInterceptor } from './presence.interceptor.js';
import { PresenceService } from './presence.service.js';

@Module({
  controllers: [PresenceController],
  providers: [PresenceService, { provide: APP_INTERCEPTOR, useClass: PresenceInterceptor }],
  exports: [PresenceService],   // the friends list reads it
})
export class PresenceModule {}
