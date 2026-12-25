'use strict';
const amqp = require('amqplib');

const enabled = Boolean(process.env.RABBITMQ_URL);
const EXCHANGE = 'ft.events';

let connection = null;
let channel = null;
let consumer = null;
let closing = false;
let loop = null;

// Waits for the given number of milliseconds.
function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// Connects to RabbitMQ, starts the consumer and waits until the connection is lost.
async function connectOnce(registerConsumer) {
  let conn;
  try {
    conn = await amqp.connect(process.env.RABBITMQ_URL);
    connection = conn;
    conn.on('error', (error) => {
      console.error('RabbitMQ connection error:', error.message);
    });
    const disconnected = new Promise((resolve) => {
      conn.once('close', resolve);
    });
    if (closing) {
      return;
    }

    const pub = await conn.createConfirmChannel();
    const sub = await conn.createChannel();
    for (const ch of [pub, sub]) {
      ch.on('error', (error) => {
        console.error('RabbitMQ channel error:', error.message);
      });
      ch.once('close', () => {
        channel = null;
        consumer = null;
        conn.close().catch(() => {});
      });
    }

    await pub.assertExchange(EXCHANGE, 'topic', { durable: true });
    channel = pub;
    consumer = sub;
    if (registerConsumer) {
      await registerConsumer(sub);
    }
    if (!channel || !consumer) {
      throw new Error('RabbitMQ closed during setup');
    }

    console.log('RabbitMQ connected');
    await disconnected;
  } catch (error) {
    console.error('RabbitMQ setup failed:', error.message);
  } finally {
    channel = null;
    consumer = null;
    connection = null;
    if (conn) {
      await conn.close().catch(() => {});
    }
  }
}

// Connects to RabbitMQ and reconnects every time the connection is lost.
function connect(registerConsumer) {
  if (!enabled || closing) {
    return Promise.resolve();
  }
  if (loop) {
    return loop;
  }

  loop = (async () => {
    while (!closing) {
      await connectOnce(registerConsumer);
      if (!closing) {
        await sleep(3000);
      }
    }
  })();
  return loop;
}

// Tells if RabbitMQ is "up", "down" or "disabled".
async function check() {
  if (!enabled) {
    return 'disabled';
  }
  return connection && channel && consumer ? 'up' : 'down';
}

// Publishes an event and waits until RabbitMQ confirms that it received it.
async function publish(routingKey, payload) {
  const ch = channel;
  if (!ch) {
    throw new Error('RabbitMQ publisher not ready');
  }

  let timer;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error('RabbitMQ confirm timeout'));
      }, 3000);
      const body = Buffer.from(JSON.stringify(payload));
      const options = { persistent: true, contentType: 'application/json', messageId: payload.eventId };
      ch.publish(EXCHANGE, routingKey, body, options, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  } finally {
    clearTimeout(timer);
  }
}

// Closes the connection and stops the reconnections.
async function close() {
  closing = true;
  if (connection) {
    await connection.close().catch(() => {});
  }
}

module.exports = { enabled, EXCHANGE, connect, check, publish, close };
