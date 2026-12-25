'use strict';
const Redis = require('ioredis');

const enabled = Boolean(process.env.REDIS_URL);
const client = enabled ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 3 }) : null;

// Tells if Redis is "up", "down" or "disabled".
async function check() {
  if (!enabled) {
    return 'disabled';
  }
  try {
    return (await client.ping()) === 'PONG' ? 'up' : 'down';
  } catch (_err) {
    return 'down';
  }
}

module.exports = { enabled, client, check };
