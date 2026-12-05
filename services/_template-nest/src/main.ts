import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import * as client from 'prom-client';
import { AppModule } from './app.module';

async function bootstrap() {
  const service = process.env.SERVICE_NAME ?? 'unnamed-service';
  const prefix = process.env.ROUTE_PREFIX ?? '/api/unnamed';
  const port = Number(process.env.PORT ?? 3000);

  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix(prefix); // every controller route now lives under the prefix
  app.enableShutdownHooks(); // clean stop on SIGTERM

  const http = app.getHttpAdapter();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  const health = async (_req: any, res: any) => {
    let postgres = 'down';
    try {
      await pool.query('SELECT 1');
      postgres = 'up';
    } catch {
      /* stays down */
    }
    const ok = postgres === 'up';
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      service,
      uptime: Math.round(process.uptime()),
      checks: { postgres }, // add redis / rabbitmq here if this service uses them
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
