import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { OPTIONAL_AUTH_KEY } from '../common/decorators/optional-auth.decorator.js';
import { unauthorized } from '../common/errors.js';

/**
 * Requires a valid token, except on routes marked @OptionalAuth() called without one (guests).
 * A bad or expired token is always 401, so the frontend knows it must refresh.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(ctx: ExecutionContext) {
    const optional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!ctx.switchToHttp().getRequest().headers.authorization) {
      if (optional) return true;
      throw unauthorized('missing_token', 'Log in first: this route needs an access token.');
    }
    return super.canActivate(ctx);
  }

  // err is a failure while reading the caller's roles (the database): it is not the token's fault
  handleRequest(err: unknown, user: any) {
    if (err) throw err;
    if (!user) throw unauthorized('invalid_token', 'The access token is invalid or has expired.');
    return user;
  }
}
