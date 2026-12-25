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

const logger = pino({
  base: { service: SERVICE },
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
});
const app = express();
app.disable('x-powered-by');
app.use(express.json());

const quiet = new Set(['/health', '/metrics', `${PREFIX}/health`]);
app.use(
  pinoHttp({
    logger,
    autoLogging: {
      ignore: (req) => {
        return quiet.has(req.url);
      },
    },
  }),
);

client.collectDefaultMetrics();
const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});
// Measures the duration of every request for Prometheus.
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

// GET /metrics: returns the metrics read by Prometheus.
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

// GET /health: answers 200 if Postgres, Redis and RabbitMQ are up, otherwise 503.
async function health(_req, res) {
  const checks = { postgres: await db.check() };
  if (redis.enabled) {
    checks.redis = await redis.check();
  }
  if (rabbit.enabled) {
    checks.rabbitmq = await rabbit.check();
  }
  const ok = Object.values(checks).every((v) => {
    return v === 'up';
  });
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'degraded',
    service: SERVICE,
    uptime: Math.round(process.uptime()),
    checks,
  });
}
app.get('/health', health);
app.get(`${PREFIX}/health`, health);

app.use(PREFIX, routes);

app.use(notFound);
app.use(errorHandler);

let server;
let realtime;
let stopping = false;

// Opens the HTTP port, and fails if the port cannot be used.
function listen(httpServer) {
  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(PORT, () => {
      httpServer.removeListener('error', reject);
      resolve();
    });
  });
}

// Loads the JWT key, prepares the database, starts HTTP and Socket.IO, then connects to RabbitMQ.
async function start() {
  jwt.initialize();
  await db.initialize();
  logger.info('PostgreSQL connection established');

  server = http.createServer(app);
  realtime = await createRealtime(server, { redis, logger });
  await listen(server);
  logger.info({ port: PORT, prefix: PREFIX }, 'service listening');

  rabbit.connect(createCompetitionConsumer({ exchange: rabbit.EXCHANGE, logger }));
  outbox.start(logger);
}

// Closes the server and all the connections before the process exits.
async function shutdown(signal) {
  if (stopping) {
    return;
  }
  stopping = true;
  logger.info({ signal }, 'shutting down');
  setTimeout(() => {
    process.exit(1);
  }, 10000).unref();
  try {
    outbox.stop();
    await rabbit.close();
    if (realtime) {
      await realtime.close();
    } else if (server?.listening) {
      await new Promise((resolve) => {
        server.close(resolve);
      });
    }
    await db.close();
    if (redis.client) {
      redis.client.disconnect();
    }
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Shutdown failed');
    process.exit(1);
  }
}
process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  shutdown('SIGINT');
});

start().catch((error) => {
  logger.error({ err: error }, 'Service startup failed');
  process.exit(1);
});
