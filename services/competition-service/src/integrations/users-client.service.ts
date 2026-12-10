import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { errorBody } from '../common/errors.js';

const TIMEOUT_MS = 3000;

/**
 * HTTP calls to user-service, inside the Docker network (never through nginx).
 * Any failure (down, timeout, odd answer) becomes 503 dependency_unavailable.
 */
@Injectable()
export class UsersClient {
  private readonly logger = new Logger(UsersClient.name);
  private readonly baseUrl = (process.env.USER_SERVICE_URL ?? 'http://user-service:3002').replace(/\/+$/, '');
  private readonly prefix = process.env.USER_SERVICE_PREFIX ?? '/api/users';

  /**
   * These use user-service's public routes with the caller's own token.
   * TODO: playerExists moves to GET /internal/players/:userId once user-service has it
   * (platform contracts: no tokens between services).
   */

  /** does this user have an active player profile? */
  playerExists(userId: string, authorization?: string): Promise<boolean> {
    return this.exists(`/players/${encodeURIComponent(userId)}`, authorization);
  }

  /** does this user have an active profile (player or not)? */
  userExists(userId: string, authorization?: string): Promise<boolean> {
    return this.exists(`/${encodeURIComponent(userId)}`, authorization);
  }

  private async exists(path: string, authorization?: string): Promise<boolean> {
    const url = `${this.baseUrl}${this.prefix}${path}`;
    let res: Response;
    try {
      res = await fetch(url, {
        headers: authorization ? { Authorization: authorization } : {},
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw this.unavailable(url, (err as Error).message);
    }
    if (res.status === 404) return false;
    if (!res.ok) throw this.unavailable(url, `HTTP ${res.status}`);
    return true;
  }

  private unavailable(url: string, reason: string) {
    this.logger.warn(`GET ${url} failed: ${reason}`);
    return new ServiceUnavailableException(
      errorBody(503, 'dependency_unavailable', 'user-service is not reachable, try again later.', {
        dependency: 'user-service',
      }),
    );
  }
}
