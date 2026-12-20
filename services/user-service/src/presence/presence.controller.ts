import { Controller, Delete, HttpCode, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { PresenceService } from './presence.service.js';

@UseGuards(JwtAuthGuard)
@Controller('me/presence')
export class PresenceController {
  constructor(private readonly presence: PresenceService) {}

  // the heartbeat: the app calls it every 30 s while someone is logged in
  @Put()
  @HttpCode(204)
  here(@CurrentUser('sub') userId: string): void {
    this.presence.seen(userId);
  }

  // at logout, so friends see "offline" at once
  @Delete()
  @HttpCode(204)
  gone(@CurrentUser('sub') userId: string): void {
    this.presence.leave(userId);
  }
}
