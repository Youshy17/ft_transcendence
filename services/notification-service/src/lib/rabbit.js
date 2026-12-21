'use strict';
const amqp = require('amqplib');

// notification-service only CONSUMES ft.events (it publishes nothing).
const EXCHANGE = 'ft.events';
const QUEUE = 'notifications.events';
const BINDINGS = ['user.*', 'competition.*', 'match.*', 'auth.*'];

let connection = null;
let channel = null;
let closing = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// onMessage(routingKey, payload) must resolve when the message is saved.
// Reconnects forever (every 3 s) until close() is called.
async function start(onMessage, logger) {
  while (!closing) {
    try {
      connection = await amqp.connect(process.env.RABBITMQ_URL);
      connection.on('error', (err) => logger.error({ err }, 'RabbitMQ connection error'));
      const closed = new Promise((resolve) => connection.once('close', resolve));

      channel = await connection.createChannel();
      await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
      await channel.assertQueue(QUEUE, { durable: true });
      for (const key of BINDINGS) await channel.bindQueue(QUEUE, EXCHANGE, key);
      await channel.prefetch(10);

      await channel.consume(QUEUE, async (msg) => {
        if (!msg) return; // consumer cancelled by the broker: the close handler reconnects
        let payload;
        try {
          payload = JSON.parse(msg.content.toString('utf8'));
        } catch (_err) {
          logger.error({ routingKey: msg.fields.routingKey }, 'event is not JSON: dropped');
          return channel.nack(msg, false, false);
        }
        try {
          await onMessage(msg.fields.routingKey, payload);
          channel.ack(msg);
        } catch (err) {
          // database down or similar: try again later
          logger.error({ err, routingKey: msg.fields.routingKey }, 'event not saved: will retry');
          await sleep(3000);
          channel.nack(msg, false, true);
        }
      });
      logger.info({ queue: QUEUE, bindings: BINDINGS }, 'RabbitMQ consumer ready');
      await closed;
    } catch (err) {
      logger.warn({ err: err.message }, 'RabbitMQ not reachable yet');
    }
    connection = null;
    channel = null;
    if (!closing) await sleep(3000);
  }
}

function check() {
  return connection && channel ? 'up' : 'down';
}

async function close() {
  closing = true;
  try { if (connection) await connection.close(); } catch (_e) { /* ignore */ }
}

module.exports = { QUEUE, start, check, close };
