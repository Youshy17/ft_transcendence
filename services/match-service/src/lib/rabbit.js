'use strict';
const amqp = require('amqplib');

const enabled = Boolean(process.env.RABBITMQ_URL);
const EXCHANGE = 'ft.events'; // one topic exchange for the whole platform
let connection = null;
let channel = null;
let closing = false;
let markReady;
const ready = new Promise((resolve) => { markReady = resolve; }); // `await rabbit.ready` in consumers

async function connect(registerConsumer) {
  if (!enabled) return;

  while (!closing) {
    let conn;

    try {
      conn = await amqp.connect(process.env.RABBITMQ_URL);
      connection = conn;

      const disconnected = new Promise((resolve) => {
        conn.once('close', resolve);
      });

      conn.on('error', (error) => {
        console.error('RabbitMQ connection error:', error.message);
      });

      channel = await conn.createChannel();

      channel.on('error', (error) => {
        console.error('RabbitMQ channel error:', error.message);
      });

      channel.once('close', () => {
        conn.close().catch(() => {});
      });

      await channel.assertExchange(EXCHANGE, 'topic', {
        durable: true,
      });

      if (registerConsumer) {
        await registerConsumer(channel);
      }

      markReady();

      console.log('RabbitMQ connected');

      await disconnected;

    } catch (error) {
      console.error('RabbitMQ setup failed:', error.message);

    } finally {
      if (conn) {
        await conn.close().catch(() => {});
      }

      connection = null;
      channel = null;
    }

    if (!closing) {
      await new Promise((resolve) => {
        setTimeout(resolve, 3000);
      });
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