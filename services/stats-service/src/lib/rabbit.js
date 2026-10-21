'use strict';
const amqp = require('amqplib');

const enabled = Boolean(process.env.RABBITMQ_URL);
const EXCHANGE = 'ft.events'; // one topic exchange for the whole platform
let connection = null;
let channel = null;
let closing = false;
let markReady;
const ready = new Promise((resolve) => { markReady = resolve; }); // `await rabbit.ready` in consumers

async function connect() {
  if (!enabled) return;
  for (;;) {
    try {
      connection = await amqp.connect(process.env.RABBITMQ_URL);
      connection.on('error', () => {});
      connection.on('close', () => {
        connection = null;
        channel = null;
        if (!closing) setTimeout(connect, 3000);
      });
      channel = await connection.createChannel();
      await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
      markReady();
      return;
    } catch (_err) {
      await new Promise((r) => setTimeout(r, 3000)); // broker not ready yet -> retry
    }
  }
}

async function check() {
  if (!enabled) return 'disabled';
  return connection && channel ? 'up' : 'down';
}

// publish('match.goal_scored', { matchId: 1, ... })
function publish(routingKey, payload) {
  if (!channel) throw new Error('RabbitMQ channel not ready');
  return channel.publish(EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), {
    persistent: true,
    contentType: 'application/json',
  });
}

async function close() {
  closing = true;
  try { if (channel) await channel.close(); } catch (_e) { /* ignore */ }
  try { if (connection) await connection.close(); } catch (_e) { /* ignore */ }
}

module.exports = { enabled, EXCHANGE, ready, connect, check, publish, close, getChannel: () => channel };