'use strict';
const amqp = require('amqplib');

const enabled = Boolean(process.env.RABBITMQ_URL);
const EXCHANGE = 'ft.events';
let connection = null;
let channel = null;
let consumer = null;
let closing = false;
let loop = null;
let markReady;
const ready = new Promise(resolve => { markReady = resolve; });

// Connects to RabbitMQ and reconnects every time the connection is lost.
function connect(registerConsumer) {
  if (!enabled || closing) return Promise.resolve();
  if (loop) return loop;
  loop = (async () => {
    while (!closing) {
      let conn;
      try {
        conn = await amqp.connect(process.env.RABBITMQ_URL, { timeout: 5000 });
        connection = conn;
        conn.on('error', error => console.error('RabbitMQ connection error:', error.code || error.name));
        const disconnected = new Promise(resolve => conn.once('close', resolve));
        if (closing) break;

        let channelClosed = false;

        // Logs the channel errors and closes the connection when a channel closes, so that it reconnects.
        function watchChannel(ch) {
          ch.on('error', error => console.error('RabbitMQ channel error:', error.code || error.name));
          ch.once('close', () => {
            channelClosed = true;
            channel = null;
            consumer = null;
            if (!closing) void conn.close().catch(() => {});
          });
          return ch;
        }

        const pub = watchChannel(await conn.createConfirmChannel());
        const sub = watchChannel(await conn.createChannel());
        await pub.assertExchange(EXCHANGE, 'topic', { durable: true });
        if (registerConsumer) await registerConsumer(sub);
        if (closing) break;
        if (channelClosed) throw new Error('RabbitMQ channel closed during setup');
        channel = pub;
        consumer = sub;
        markReady();
        console.log('RabbitMQ connected');
        await disconnected;
      } catch (error) {
        console.error('RabbitMQ setup failed:', error.code || error.name);
      } finally {
        channel = null;
        consumer = null;
        connection = null;
        if (conn) await conn.close().catch(() => {});
      }
      if (!closing) await new Promise(resolve => setTimeout(resolve, 3000));
    }
  })();
  return loop;
}

// Tells if RabbitMQ is "up", "down" or "disabled".
async function check() {
  if (!enabled) return 'disabled';
  return connection && channel && consumer ? 'up' : 'down';
}

// Publishes an event and waits until RabbitMQ confirms that it received it.
async function publish(routingKey, payload) {
  const ch = channel;
  if (!ch) throw new Error('RabbitMQ publisher not ready');
  let timer;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('RabbitMQ confirm timeout')), 3000);
      ch.publish(EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), {
        persistent: true,
        contentType: 'application/json',
        messageId: payload.eventId,
      }, error => error ? reject(error) : resolve());
    });
  } finally {
    clearTimeout(timer);
  }
}

// Closes the connection and stops the reconnections.
async function close() {
  closing = true;
  const conn = connection;
  if (conn) await conn.close().catch(() => {});
}

module.exports = { enabled, EXCHANGE, ready, connect, check, publish, close, getChannel: () => channel };
