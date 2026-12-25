'use strict';
const http = require('node:http');
const express = require('express');
const pino = require('pino');
const pinoHttp = require('pino-http');
const client = require('prom-client');

const db = require('./lib/db');
const store = require('./lib/store');
const rabbit = require('./lib/rabbit');
const realtime = require('./realtime/io');
const routes = require('./routes');
const { notFound, errorHandler } = require('./lib/errors');
const { createHandler } = require('./consumers/events');

const SERVICE = process.env.SERVICE_NAME || 'notification-service';
const PORT = Number(process.env.PORT || 3006);
const PREFIX = process.env.ROUTE_PREFIX || '/api/notifications';
const RETENTION_DAYS = Number(process.env.NOTIFICATION_RETENTION_DAYS || 30);

const logger = pino({ base: { service: SERVICE }, redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'] });
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback, uniquelocal'); // Caddy is in front
app.use(express.json({ limit: '16kb' }));

// ---- JSON request logs on stdout -> Filebeat -> Logstash -> Elasticsearch
const quiet = new Set(['/health', '/metrics', `${PREFIX}/health`]);
app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => quiet.has(req.url) } }));

// ---- Prometheus metrics (scraped by infra/prometheus/prometheus.yml)
client.collectDefaultMetrics();
const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});
app.use((req, res, next) => {
  const stop = httpDuration.startTimer();
  res.on('finish', () => stop({
    method: req.method,
    route: req.route ? req.baseUrl + req.route.path : 'unmatched',
    status_code: res.statusCode,
  }));
  next();
});
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

// ---- Health: 200 only when Postgres and RabbitMQ both work
async function health(_req, res) {
  const checks = { postgres: await db.check(), rabbitmq: rabbit.check() };
  const ok = Object.values(checks).every((v) => v === 'up');
  res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degraded', service: SERVICE, uptime: Math.round(process.uptime()), checks });
}
app.get('/health', health);
app.get(`${PREFIX}/health`, health);

app.use(PREFIX, routes);
app.use(notFound);
app.use(errorHandler);

// ---- Start: table first, then HTTP + Socket.IO, then the RabbitMQ consumer
const server = http.createServer(app);
let purgeTimer;

async function main() {
  for (;;) {
    try {
      await db.migrate();
      break;
    } catch (err) {
      logger.warn({ err: err.message }, 'database not ready, retrying in 3 s');
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  realtime.attach(server, logger);
  server.listen(PORT, () => logger.info({ port: PORT, prefix: PREFIX }, 'service listening'));
  rabbit.start(createHandler(logger), logger);

  // once a day: delete read notifications older than RETENTION_DAYS
  const purge = () => store.purgeOld(RETENTION_DAYS)
    .then((n) => n && logger.info({ deleted: n }, 'old notifications purged'))
    .catch((err) => logger.error({ err }, 'purge failed'));
  purge();
  purgeTimer = setInterval(purge, 24 * 60 * 60 * 1000);
  purgeTimer.unref();
}

async function shutdown(signal) {
  logger.info({ signal }, 'shutting down');
  clearInterval(purgeTimer);
  setTimeout(() => process.exit(1), 10000).unref();
  await rabbit.close();
  await realtime.close().catch(() => {});
  server.close(async () => {
    await db.pool.end().catch(() => {});
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

main().catch((err) => {
  logger.fatal({ err }, 'startup failed');
  process.exit(1);
});
