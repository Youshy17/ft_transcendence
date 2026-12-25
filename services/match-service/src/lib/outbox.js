'use strict';
const { sequelize } = require('./db');
const rabbit = require('./rabbit');
const { OutboxMessage } = require('../models');

const INTERVAL_MS = 5000;
const BATCH = 50;

let timer = null;
let running = false;

// Publishes the saved messages that were not sent yet, and keeps them for later if RabbitMQ is down.
async function flush(logger = console) {
  if (!rabbit.enabled || running) {
    return;
  }
  running = true;
  try {
    await sequelize.transaction(async (transaction) => {
      const rows = await OutboxMessage.findAll({
        where: { publishedAt: null },
        order: [['createdAt', 'ASC']],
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
          break;
        }
      }
    });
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

module.exports = { flush, start, stop };
