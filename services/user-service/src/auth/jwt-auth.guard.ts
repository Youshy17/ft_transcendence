import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { OPTIONAL_AUTH_KEY } from '../common/decorators/optional-auth.decorator.js';
import { unauthorized } from '../common/errors.js';

/**
 * Needs a valid token, except on @OptionalAuth() routes called without one.
 * A bad or expired token always gets 401, so the app knows it has to refresh it.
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

  // err comes from loading the roles from the database, not from a bad token
  handleRequest(err: unknown, user: any) {
    if (err) throw err;
    if (!user) throw unauthorized('invalid_token', 'The access token is invalid or has expired.');
    return user;
  }
}
