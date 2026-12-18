'use strict';
const express = require('express');
const pino = require('pino');
const pinoHttp = require('pino-http');
const client = require('prom-client');

const db = require('./lib/db');
const redis = require('./lib/redis');
const rabbit = require('./lib/rabbit');
const { createUserConsumer } = require('./consumers/user-events');
const routes = require('./routes');
const { errorBody, errorHandler } = require('./lib/errors');

const SERVICE = process.env.SERVICE_NAME || 'unnamed-service';
const PORT = Number(process.env.PORT || 3000);
const PREFIX = process.env.ROUTE_PREFIX || '/api/unnamed';

const logger = pino({ base: { service: SERVICE }, redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', 'res.headers.location'] });
const app = express();
app.disable('x-powered-by');
// nginx (on the private Docker network) terminates HTTPS: trust its X-Forwarded-Proto
// so req.secure is right and the refresh cookie gets the Secure flag.
app.set('trust proxy', 'loopback, linklocal, uniquelocal');
app.use(express.json());

// ---- structured request logs (JSON on stdout -> Filebeat -> Logstash -> Elasticsearch)
const quiet = new Set(['/health', '/metrics', `${PREFIX}/health`]);
app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => quiet.has(req.url) }, serializers: {
  req(req) {
    // OAuth callback query strings contain authorization codes and state.
    if (typeof req.url === 'string' && req.url.split('?')[0].includes('/oauth/google')) {
      return { id: req.id, method: req.method, url: req.url.split('?')[0] };
    }
    return req;
  },
} }));

// ---- Prometheus metrics
client.collectDefaultMetrics();
const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});
app.use((req, res, next) => {
  const stop = httpDuration.startTimer();
  res.on('finish', () => {
    stop({
      method: req.method,
      route: req.route ? req.baseUrl + req.route.path : 'unmatched',
      status_code: res.statusCode,
    });
  });
  next();
});

app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

// ---- Health
async function health(_req, res) {
  const checks = { postgres: await db.check() };
  if (redis.enabled) checks.redis = await redis.check();
  if (rabbit.enabled) checks.rabbitmq = await rabbit.check();
  const ok = Object.values(checks).every((v) => v === 'up');
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'degraded',
    service: SERVICE,
    uptime: Math.round(process.uptime()),
    checks,
  });
}
app.get('/health', health);
app.get(`${PREFIX}/health`, health);

// ---- Business routes (devs: work in ./routes)
app.use(PREFIX, routes);

// ---- 404 + error handlers
app.use((req, res) => res.status(404).json(errorBody(404, 'not_found', 'Route not found.')));
app.use(errorHandler);

// ---- Start / stop
let server;

async function start() {
  await db.initialize();
  logger.info('postgres orm initialized');

  server = app.listen(PORT, () => logger.info({ port: PORT, prefix: PREFIX }, 'service listening'));
  rabbit.connect(createUserConsumer({ exchange: rabbit.EXCHANGE, logger })); // no-op without RABBITMQ_URL
}

async function shutdown(signal) {
  logger.info({ signal }, 'shutting down');
  server.close(async () => {
    await rabbit.close();
    await db.sequelize.close().catch(() => {});
    if (redis.client) redis.client.disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((err) => {
  logger.error({ name: err.name, message: err.message }, 'failed to start service');
  process.exit(1);
});