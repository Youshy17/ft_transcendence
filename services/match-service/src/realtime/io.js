'use strict';
const { Server } = require('socket.io');
const { isUUID } = require('../middleware/validate');
const { AppError } = require('../lib/errors');
const { verifyAccessToken } = require('../lib/jwt');
const store = require('../lib/matchStore');
const { matchRoom, tournamentRoom, setServer } = require('./broadcast');

const PATH = '/ws/matches/socket.io';
const MAX_QUEUED = 32;
const MAX_ROOMS = 101;

// Accepts a guest without a token, but refuses a connection with a bad token.
function authenticateSocket(socket, next) {
  const token = socket.handshake.auth?.token;
  if (token === undefined) {
    socket.data.auth = null;
    return next();
  }
  try {
    if (typeof token !== 'string' || !token) {
      throw new Error('Invalid token');
    }
    socket.data.auth = verifyAccessToken(token);
    return next();
  } catch (_error) {
    return next(new Error('invalid_token'));
  }
}

// Handles the watch and unwatch requests of one connected browser.
function onConnection(socket, logger) {
  let queue = Promise.resolve();
  let queued = 0;

  // Listens to one request type, checks its id, and runs the requests of this browser one by one.
  function listen(eventName, idField, handler) {
    socket.on(eventName, (body, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};

      const validBody = body && typeof body === 'object' && !Array.isArray(body) && isUUID(body[idField]);
      if (!validBody) {
        return reply({ ok: false, error: 'invalid_input' });
      }
      if (queued >= MAX_QUEUED) {
        return reply({ ok: false, error: 'too_many_requests' });
      }

      const id = body[idField].toLowerCase();
      queued++;
      queue = queue
        .then(async () => {
          if (!socket.connected) {
            return;
          }
          try {
            const result = await handler(id);
            if (socket.connected) {
              reply(result);
            }
          } catch (error) {
            if (!(error instanceof AppError)) {
              logger.error({ err: error, eventName }, 'Socket.IO room operation failed');
            }
            if (socket.connected) {
              reply({ ok: false, error: error instanceof AppError ? error.code : 'internal_error' });
            }
          }
        })
        .catch((error) => {
          logger.error({ err: error }, 'Socket.IO acknowledgement failed');
        })
        .finally(() => {
          queued--;
        });
    });
  }

  // Adds the browser to a room, with a limit of 100 rooms.
  async function join(room) {
    if (socket.rooms.has(room)) {
      return;
    }
    if (socket.rooms.size >= MAX_ROOMS) {
      throw new AppError(429, 'too_many_rooms', 'Too many room subscriptions.');
    }
    await socket.join(room);
  }

  // match:watch: joins the match room, then answers with the current match.
  listen('match:watch', 'matchId', async (id) => {
    const room = matchRoom(id);
    const alreadyIn = socket.rooms.has(room);
    await join(room);
    try {
      const match = store.publicMatch(await store.findMatch(id));
      return { ok: true, match };
    } catch (error) {
      if (!alreadyIn) {
        await socket.leave(room);
      }
      throw error;
    }
  });

  // match:unwatch: leaves the match room.
  listen('match:unwatch', 'matchId', async (id) => {
    await socket.leave(matchRoom(id));
    return { ok: true };
  });

  // tournament:watch: joins the tournament room.
  listen('tournament:watch', 'tournamentId', async (id) => {
    await join(tournamentRoom(id));
    return { ok: true };
  });

  // tournament:unwatch: leaves the tournament room.
  listen('tournament:unwatch', 'tournamentId', async (id) => {
    await socket.leave(tournamentRoom(id));
    return { ok: true };
  });
}

// Connects Socket.IO to Redis, so that several match-service containers share the same rooms.
async function attachRedisAdapter(io, redis, logger) {
  const { createAdapter } = require('@socket.io/redis-adapter');
  const pubClient = redis.client.duplicate({ lazyConnect: true, connectTimeout: 5000 });
  const subClient = redis.client.duplicate({ lazyConnect: true, connectTimeout: 5000 });
  const clients = [pubClient, subClient];
  for (const c of clients) {
    c.on('error', (error) => {
      logger.error({ err: error }, 'Socket.IO Redis connection error');
    });
  }

  let timer;
  try {
    await Promise.race([
      Promise.all([pubClient.connect(), subClient.connect()]),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Socket.IO Redis startup timeout'));
        }, 8000);
      }),
    ]);
  } catch (error) {
    for (const c of clients) {
      c.disconnect();
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }

  io.adapter(createAdapter(pubClient, subClient, { key: 'matches:io' }));
  logger.info('Socket.IO Redis adapter initialized');
  return clients;
}

// Creates the Socket.IO server on top of the HTTP server.
async function createRealtime(httpServer, { redis, logger = console }) {
  const io = new Server(httpServer, { path: PATH, maxHttpBufferSize: 64 * 1024 });
  let redisClients = [];

  try {
    if (redis.enabled) {
      redisClients = await attachRedisAdapter(io, redis, logger);
    } else {
      logger.warn('REDIS_URL missing: Socket.IO is local-only');
    }

    io.use(authenticateSocket);
    io.on('connection', (socket) => {
      onConnection(socket, logger);
    });
  } catch (error) {
    await io.close().catch(() => {});
    throw error;
  }

  setServer(io);

  // Closes the Socket.IO server and its Redis connections.
  async function close() {
    setServer(null);
    try {
      await io.close();
    } finally {
      for (const c of redisClients) {
        c.disconnect();
      }
    }
  }

  return { io, close };
}

module.exports = { PATH, createRealtime };
