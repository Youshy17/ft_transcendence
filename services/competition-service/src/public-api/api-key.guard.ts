import { CanActivate, createParamDecorator, ExecutionContext, HttpException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { errorBody, forbidden, unauthorized } from '../common/errors.js';
import { RedisService } from '../redis/redis.service.js';
import { ApiKeysService } from './api-keys.service.js';
import { ApiKey, ApiScope } from './entities/api-key.entity.js';

export const RATE_LIMIT = 60; // requests per minute and per key
const SCOPE_KEY = 'apiScope';

/** the scope a route needs (read when not set) */
export const NeedsScope = (scope: ApiScope) => SetMetadata(SCOPE_KEY, scope);

/** the key used for this request */
export const CurrentApiKey = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): ApiKey => ctx.switchToHttp().getRequest().apiKey,
);

/** X-API-Key: valid and not revoked, then under the rate limit, then allowed to do this */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly apiKeys: ApiKeysService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const header = req.headers['x-api-key'];
    const key = typeof header === 'string' && header ? await this.apiKeys.findActive(header) : null;
    if (!key) throw unauthorized('invalid_api_key', 'Send a valid API key in the X-API-Key header.');

    await this.limit(key, ctx.switchToHttp().getResponse());

    const scope = this.reflector.get<ApiScope>(SCOPE_KEY, ctx.getHandler()) ?? ApiScope.READ;
    if (!key.scopes.includes(scope)) {
      throw forbidden('insufficient_scope', `This key does not have the ${scope} scope.`, { required: scope, scopes: key.scopes });
    }
    req.apiKey = key;
    return true;
  }

  private async limit(key: ApiKey, res: any): Promise<void> {
    const now = Date.now();
    const minute = Math.floor(now / 60_000);
    const count = await this.redis.increment(`competition:ratelimit:${key.id}:${minute}`, 60);
    res.setHeader('X-RateLimit-Limit', RATE_LIMIT);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, RATE_LIMIT - count));
    if (count <= RATE_LIMIT) return;

    const retryAfter = Math.ceil(((minute + 1) * 60_000 - now) / 1000);
    res.setHeader('Retry-After', retryAfter);
    throw new HttpException(
      errorBody(429, 'rate_limited', `Limit of ${RATE_LIMIT} requests per minute reached.`, { retryAfter }),
      429,
    );
  }
}
