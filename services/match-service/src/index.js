'use strict';
const express = require('express');
const http = require('node:http');
const pino = require('pino');
const pinoHttp = require('pino-http');
const client = require('prom-client');

const db = require('./lib/db');
const redis = require('./lib/redis');
const rabbit = require('./lib/rabbit');
const routes = require('./routes');
const wiring = require('./lib/wiring');
const jwt = require('./lib/jwt');
const { createMatchesService } = require('./services/matches');
const { createRealtime } = require('./realtime/io');
const { initializeBroadcast } = require('./realtime/broadcast');
const { notFound, errorHandler } = require('./lib/errors');

const SERVICE = process.env.SERVICE_NAME || 'unnamed-service';
const PORT = Number(process.env.PORT || 3000);
const PREFIX = process.env.ROUTE_PREFIX || '/api/unnamed';

const logger = pino({ base: { service: SERVICE }, redact: ['req.headers.authorization','req.headers.cookie','res.headers["set-cookie"]'] });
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

// ---- Business routes (devs: work in ./routes)
app.use(PREFIX, routes);

// ---- 404 + error handlers
app.use(notFound);
app.use(errorHandler);

// ---- Start / stop
let server, realtime;
let stopping = false;

async function start() {
  try {
    jwt.initialize();
    await db.initialize();

    logger.info('PostgreSQL connection established');

    server = http.createServer(app);
    realtime = await createRealtime(server, {
      redis, verifyAccessToken: jwt.verifyAccessToken,
      getMatch: createMatchesService(wiring.models).getMatch, logger,
    });
    initializeBroadcast(realtime.io);
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(PORT, () => {
        server.removeListener('error', reject);
        resolve();
      });
    });
    logger.info(
      { port: PORT, prefix: PREFIX },
      'service listening'
    );

    rabbit.connect(wiring.registerCompetitionConsumer);
  } catch (error) {
    logger.error({ err: error }, 'Service startup failed');
    process.exit(1);
  }
}

start();

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'shutting down');
  setTimeout(() => process.exit(1), 10000).unref();
  try {
    await rabbit.close();
    initializeBroadcast(null);
    // Socket.IO closes its transports and the shared HTTP server.
    if (realtime) await realtime.close();
    else if (server?.listening) await new Promise(resolve => server.close(resolve));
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
