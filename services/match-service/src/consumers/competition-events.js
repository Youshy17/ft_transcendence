'use strict';
const { ROUTES, validateCompetitionEvent, processCompetitionEvent } = require('../lib/fixtures');

const QUEUE = 'matches.competition_events';
const RETRY_DELAY_MS = 3000;

// Same shape as auth-service's user-events consumer.
function createCompetitionConsumer({ exchange = 'ft.events', logger = console } = {}) {
  return async function registerCompetitionConsumer(channel) {
    await channel.assertQueue(QUEUE, { durable: true });
    for (const key of ROUTES) {
      await channel.bindQueue(QUEUE, exchange, key);
    }
    await channel.prefetch(1);

    await channel.consume(QUEUE, (message) => {
      if (!message) {
        logger.error('Competition consumer cancelled by broker');
        channel.close().catch(() => {});
        return;
      }
      handleDelivery(message).catch((error) => logger.error({ err: error }, 'Delivery channel closed or failed'));
    }, { noAck: false });

    async function handleDelivery(message) {
      const key = message.fields.routingKey;

      // 1. Bad message: drop it (no requeue), it will never become valid.
      let event;
      try {
        event = validateCompetitionEvent(key, JSON.parse(message.content.toString('utf8')));
      } catch (error) {
        logger.error({ err: error, routingKey: key }, 'Invalid competition event');
        channel.nack(message, false, false);
        return;
      }

      // 2. Processing failed: a 400 is permanent (drop); anything else is retried after a delay.
      try {
        const result = await processCompetitionEvent(key, event);
        if (result.ignored) {
          logger.info({ eventId: event.eventId, routingKey: key, reason: result.ignored }, 'Competition event ignored');
        }
      } catch (error) {
        logger.error({ err: error, eventId: event.eventId, routingKey: key }, 'Competition event failed');
        const permanent = error.statusCode === 400;
        if (!permanent) await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        channel.nack(message, false, !permanent);
        return;
      }

      // 3. ACK only after the transaction committed.
      channel.ack(message);
    }

    logger.info('Competition consumer registered');
  };
}

module.exports = { QUEUE, createCompetitionConsumer };
