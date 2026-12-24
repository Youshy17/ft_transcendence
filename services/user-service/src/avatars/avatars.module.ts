import { Module } from '@nestjs/common';
import { AvatarStorage } from './avatar-storage.js';
import { AvatarsController } from './avatars.controller.js';
import { AvatarsService } from './avatars.service.js';

// Don't import UsersModule here: its GET /:id would be registered before these routes.
@Module({
  controllers: [AvatarsController],
  providers: [AvatarsService, AvatarStorage],
})
export class AvatarsModule {}
