'use strict';
const express = require('express');
const http = require('node:http');
const pino = require('pino');
const pinoHttp = require('pino-http');
const client = require('prom-client');

const db = require('./lib/db');
const redis = require('./lib/redis');
const rabbit = require('./lib/rabbit');
const outbox = require('./lib/outbox');
const jwt = require('./lib/jwt');
const routes = require('./routes');
const { createCompetitionConsumer } = require('./consumers/competition-events');
const { createRealtime } = require('./realtime/io');
const { notFound, errorHandler } = require('./lib/errors');

const SERVICE = process.env.SERVICE_NAME || 'unnamed-service';
const PORT = Number(process.env.PORT || 3000);
const PREFIX = process.env.ROUTE_PREFIX || '/api/unnamed';

const logger = pino({ base: { service: SERVICE }, redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'] });
const app = express();
app.disable('x-powered-by');
app.use(express.json());

// ---- structured request logs (JSON on stdout -> Filebeat -> Logstash -> Elasticsearch)
const quiet = new Set(['/health', '/metrics', `${PREFIX}/health`]);
app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => quiet.has(req.url) } }));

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

// ---- Business routes (all in ./routes/index.js)
app.use(PREFIX, routes);

// ---- 404 + error handlers
app.use(notFound);
app.use(errorHandler);

// ---- Start / stop
let server;
let realtime;
let stopping = false;

function listen(httpServer) {
  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(PORT, () => {
      httpServer.removeListener('error', reject);
      resolve();
    });
  });
}

async function start() {
  jwt.initialize();            // fail fast if the public key is missing
  await db.initialize();
  logger.info('PostgreSQL connection established');

  // Express and Socket.IO share one HTTP server.
  server = http.createServer(app);
  realtime = await createRealtime(server, { redis, logger });
  await listen(server);
  logger.info({ port: PORT, prefix: PREFIX }, 'service listening');

  rabbit.connect(createCompetitionConsumer({ exchange: rabbit.EXCHANGE, logger })); // no-op without RABBITMQ_URL
  outbox.start(logger); // retries match.finished messages that could not be published yet
}

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'shutting down');
  setTimeout(() => process.exit(1), 10000).unref();
  try {
    outbox.stop();
    await rabbit.close();
    // Socket.IO also closes the HTTP server it is attached to.
    if (realtime) await realtime.close();
    else if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await db.close();
    if (redis.client) redis.client.disconnect();
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Shutdown failed');
    process.exit(1);
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((error) => {
  logger.error({ err: error }, 'Service startup failed');
  process.exit(1);
});
