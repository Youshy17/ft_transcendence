import { Module } from '@nestjs/common';
import { AvatarStorage } from './avatar-storage.js';
import { AvatarsController } from './avatars.controller.js';
import { AvatarsService } from './avatars.service.js';

// Does not import UsersModule: that would register its GET /:id before the other routes.
@Module({
  controllers: [AvatarsController],
  providers: [AvatarsService, AvatarStorage],
})
export class AvatarsModule {}
