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
   * Does this user have an active player profile?
   * Uses the existing public route GET /api/users/players/:userId, with the caller's own
   * token (user-service checks the same JWT). TODO: switch to an /internal route once
   * user-service is updated for the new team model.
   */
  async playerExists(userId: string, authorization: string | undefined): Promise<boolean> {
    const url = `${this.baseUrl}${this.prefix}/players/${encodeURIComponent(userId)}`;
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
