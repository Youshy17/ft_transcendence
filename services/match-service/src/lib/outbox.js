'use strict';

const { sequelize } = require('./db');
const rabbit = require('./rabbit');
const { OutboxMessage } = require('../models');

// Every match.* message goes through matches.outbox:
// - save() writes the rows in the same transaction as the change, so a message is never lost
//   and is never sent for a change that was rolled back
// - flush() publishes rows not published yet, in the order they were written (seq), right after
//   a commit and every 5 s, so a message waits while RabbitMQ is down
// - FOR UPDATE SKIP LOCKED: two replicas never send the same row at the same time
// - at-least-once: a message can be sent twice (e.g. crash after publish, before the UPDATE);
//   consumers dedupe by eventId.

const INTERVAL_MS = 5000;
const BATCH = 50;

let timer = null;
let running = false;
let again = false;

// events = [{ routingKey, payload }] from makeEvent(). One row each, in order.
async function save(events = [], transaction) {
  if (!rabbit.enabled) return; // without RabbitMQ nobody would ever read them
  for (const { routingKey, payload } of events) {
    await OutboxMessage.create({ id: payload.eventId, routingKey, payload }, { transaction });
  }
}

// Sends one batch. Returns true when there may be more to send.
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
        return false; // RabbitMQ is probably down: stop and try again on the next tick
      }
    }
    return rows.length === BATCH;
  });
}

// Never throws. A call made while a flush runs makes that flush go round once more,
// so a message saved meanwhile does not wait for the timer.
async function flush(logger = console) {
  if (!rabbit.enabled) return;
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

function start(logger) {
  if (!rabbit.enabled || timer) return;
  timer = setInterval(() => flush(logger), INTERVAL_MS);
  timer.unref();
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { save, flush, start, stop };
