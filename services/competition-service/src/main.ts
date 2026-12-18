import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as client from 'prom-client';
import { DataSource } from 'typeorm';
import { AppModule } from './app.module.js';
import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';
import { validationPipe } from './common/validation.js';
import { RabbitService } from './messaging/rabbit.service.js';
import { setupPublicDocs } from './public-api/docs.js';
import { RedisService } from './redis/redis.service.js';

async function bootstrap() {
  const service = process.env.SERVICE_NAME ?? 'competition-service';
  const prefix = process.env.ROUTE_PREFIX ?? '/api/competitions';
  const port = Number(process.env.PORT ?? 3003);

  const app = await NestFactory.create(AppModule);
  // /internal/... stays at the root: only other containers call it (Caddy forwards /api/... only)
  app.setGlobalPrefix(prefix, {
    exclude: [{ path: 'internal/*path', method: RequestMethod.ALL }],
  });
  app.enableShutdownHooks();
  app.useGlobalPipes(validationPipe());
  app.useGlobalFilters(new ApiExceptionFilter());
  setupPublicDocs(app, prefix);

  const http = app.getHttpAdapter();
  const db = app.get(DataSource);
  const rabbit = app.get(RabbitService);
  const redis = app.get(RedisService);

  const health = async (_req: any, res: any) => {
    const checks: Record<string, string> = { postgres: 'down' };
    try {
      await db.query('SELECT 1');
      checks.postgres = 'up';
    } catch {
      /* stays down */
    }
    if (rabbit.enabled) checks.rabbitmq = rabbit.isUp() ? 'up' : 'down';
    if (redis.enabled) checks.redis = (await redis.isUp()) ? 'up' : 'down';

    const ok = Object.values(checks).every((v) => v === 'up');
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      service,
      uptime: Math.round(process.uptime()),
      checks,
    });
  };
  http.get('/health', health);
  http.get(`${prefix}/health`, health);

  client.collectDefaultMetrics();
  http.get('/metrics', async (_req: any, res: any) => {
    res.set('Content-Type', client.register.contentType);
    res.end(await client.register.metrics());
  });

  await app.listen(port, '0.0.0.0');
}
bootstrap();
