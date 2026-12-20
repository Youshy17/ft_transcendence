'use strict';
const { sequelize } = require('./db');
const rabbit = require('./rabbit');
const { OutboxMessage } = require('../models');

// Publishes rows of matches.outbox that are not published yet.
// - called right after a commit (fast path), and every 5 s by a timer (retry path)
// - FOR UPDATE SKIP LOCKED: two replicas never send the same row at the same time
// - at-least-once: a message can be sent twice (e.g. crash after publish, before the UPDATE);
//   consumers dedupe by messageId = eventId.

const INTERVAL_MS = 5000;
const BATCH = 50;

let timer = null;
let running = false;

async function flush(logger = console) {
  if (!rabbit.enabled || running) return;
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
          break; // RabbitMQ is probably down: stop and try again on the next tick
        }
      }
    });
  } catch (error) {
    logger.error({ err: error }, 'Outbox flush failed');
  } finally {
    running = false;
  }
}

function start(logger) {
  if (!rabbit.enabled || timer) return;
  timer = setInterval(() => flush(logger), INTERVAL_MS);
  timer.unref();
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { flush, start, stop };
