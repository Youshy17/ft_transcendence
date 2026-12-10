import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { Redis } from 'ioredis';
import { errorBody } from '../common/errors.js';

/** Only the public API's rate limit uses Redis: everything else works without it. */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis | null = null;

  constructor() {
    const url = process.env.REDIS_URL;
    if (!url) return;
    // fail fast instead of queueing commands while Redis is away
    this.client = new Redis(url, { enableOfflineQueue: false, maxRetriesPerRequest: 1, commandTimeout: 2000 });
    this.client.on('error', (err) => this.logger.warn(`redis: ${err.message}`));
    this.client.on('ready', () => this.logger.log('connected'));
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  async isUp(): Promise<boolean> {
    return this.client?.ping().then(() => true, () => false) ?? false;
  }

  /** adds 1 to a counter that expires by itself, and returns its value */
  async increment(key: string, ttlSeconds: number): Promise<number> {
    try {
      if (!this.client) throw new Error('REDIS_URL is not set');
      const [[err, count]] = await this.client.multi().incr(key).expire(key, ttlSeconds).exec();
      if (err) throw err;
      return Number(count);
    } catch (err) {
      this.logger.warn(`increment failed: ${(err as Error).message}`);
      throw new ServiceUnavailableException(
        errorBody(503, 'dependency_unavailable', 'The public API is not available right now, try again later.', {
          dependency: 'redis',
        }),
      );
    }
  }

  onModuleDestroy() {
    this.client?.disconnect();
  }
}
