import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { PresenceService } from './presence.service.js';

/**
 * Any call with a valid token counts as a sign of life, not only the heartbeat.
 * Interceptors run after the guards, so req.user is only set when the token was accepted.
 * It runs before the route: DELETE /me/presence still ends offline.
 */
@Injectable()
export class PresenceInterceptor implements NestInterceptor {
  constructor(private readonly presence: PresenceService) {}

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const user: JwtUser | undefined = ctx.switchToHttp().getRequest()?.user;
    if (user?.sub) this.presence.seen(user.sub);
    return next.handle();
  }
}
