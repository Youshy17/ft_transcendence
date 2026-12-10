import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as client from 'prom-client';
import { DataSource } from 'typeorm';
import { AppModule } from './app.module.js';
import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';
import { validationPipe } from './common/validation.js';

async function bootstrap() {
  const service = process.env.SERVICE_NAME ?? 'user-service';
  const prefix = process.env.ROUTE_PREFIX ?? '/api/users';
  const port = Number(process.env.PORT ?? 3002);

  const app = await NestFactory.create(AppModule);
  // /internal/... stays at the root: only other containers call it (nginx forwards /api/... only)
  app.setGlobalPrefix(prefix, {
    exclude: [{ path: 'internal/*path', method: RequestMethod.ALL }],
  });
  app.enableShutdownHooks();
  app.useGlobalPipes(validationPipe());
  app.useGlobalFilters(new ApiExceptionFilter());

  const http = app.getHttpAdapter();
  const db = app.get(DataSource);

  const health = async (_req: any, res: any) => {
    let postgres = 'down';
    try {
      await db.query('SELECT 1');
      postgres = 'up';
    } catch {
      /* stays down */
    }
    const ok = postgres === 'up';
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      service,
      uptime: Math.round(process.uptime()),
      checks: { postgres },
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
