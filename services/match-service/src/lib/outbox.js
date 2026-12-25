'use strict';
const { sequelize } = require('./db');
const rabbit = require('./rabbit');
const { OutboxMessage } = require('../models');

const INTERVAL_MS = 5000;
const BATCH = 50;

let timer = null;
let running = false;
let again = false;

// Saves the messages in the same transaction as the change: they are sent only if it is committed, and never lost.
async function save(events = [], transaction) {
  if (!rabbit.enabled) {
    return;
  }
  for (const { routingKey, payload } of events) {
    await OutboxMessage.create({ id: payload.eventId, routingKey, payload }, { transaction });
  }
}

// Sends one batch, in the order the messages were saved. Returns true when there may be more to send.
async function flushBatch(logger) {
  return sequelize.transaction(async (transaction) => {
    const rows = await OutboxMessage.findAll({
      where: { publishedAt: null },
      order: [[sequelize.literal('seq'), 'ASC']],
      limit: BATCH,
      lock: transaction.LOCK.UPDATE,
      skipLocked: true,
      transaction,
    });

    for (const row of rows) {
      try {
        await rabbit.publish(row.routingKey, row.payload);
        await row.update({ publishedAt: new Date(), attempts: row.attempts + 1 }, { transaction });
      } catch (error) {
        await row.update({ attempts: row.attempts + 1 }, { transaction });
        logger.warn({ err: error, outboxId: row.id }, 'Outbox publish failed, will retry');
        return false;
      }
    }
    return rows.length === BATCH;
  });
}

// Publishes the saved messages that were not sent yet, and keeps them for later if RabbitMQ is down.
// A call made while a flush runs makes it go round once more, so a new message does not wait for the timer.
async function flush(logger = console) {
  if (!rabbit.enabled) {
    return;
  }
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    let more = true;
    while (more || again) {
      again = false;
      more = await flushBatch(logger);
    }
  } catch (error) {
    logger.error({ err: error }, 'Outbox flush failed');
  } finally {
    running = false;
  }
}

// Runs flush every 5 seconds.
function start(logger) {
  if (!rabbit.enabled || timer) {
    return;
  }
  timer = setInterval(() => {
    flush(logger);
  }, INTERVAL_MS);
  timer.unref();
}

// Stops the timer started by start.
function stop() {
  if (timer) {
    clearInterval(timer);
  }
  timer = null;
}

module.exports = { save, flush, start, stop };
