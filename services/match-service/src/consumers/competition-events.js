'use strict';
const { ROUTES, validateCompetitionEvent, processCompetitionEvent } = require('../lib/fixtures');

const QUEUE = 'matches.competition_events';
const RETRY_DELAY_MS = 3000;

// Builds the consumer that applies the competition-service events to the matches.
function createCompetitionConsumer({ exchange = 'ft.events', logger = console } = {}) {
  // Creates the queue, binds it to the competition events and starts reading the messages.
  return async function registerCompetitionConsumer(channel) {
    await channel.assertQueue(QUEUE, { durable: true });
    for (const key of ROUTES) {
      await channel.bindQueue(QUEUE, exchange, key);
    }
    await channel.prefetch(1);

    await channel.consume(
      QUEUE,
      (message) => {
        if (!message) {
          logger.error('Competition consumer cancelled by broker');
          channel.close().catch(() => {});
          return;
        }
        handleDelivery(message).catch((error) => {
          logger.error({ err: error }, 'Delivery channel closed or failed');
        });
      },
      { noAck: false },
    );

    // Processes one message, then confirms it, retries it after 3 seconds or rejects it.
    async function handleDelivery(message) {
      const key = message.fields.routingKey;

      let event;
      try {
        event = validateCompetitionEvent(key, JSON.parse(message.content.toString('utf8')));
      } catch (error) {
        logger.error({ err: error, routingKey: key }, 'Invalid competition event');
        channel.nack(message, false, false);
        return;
      }

      try {
        const result = await processCompetitionEvent(key, event);
        if (result.ignored) {
          logger.info({ eventId: event.eventId, routingKey: key, reason: result.ignored }, 'Competition event ignored');
        }
      } catch (error) {
        logger.error({ err: error, eventId: event.eventId, routingKey: key }, 'Competition event failed');
        const permanent = error.statusCode === 400;
        if (!permanent) {
          await new Promise((resolve) => {
            setTimeout(resolve, RETRY_DELAY_MS);
          });
        }
        channel.nack(message, false, !permanent);
        return;
      }

      channel.ack(message);
    }

    logger.info('Competition consumer registered');
  };
}

module.exports = { QUEUE, createCompetitionConsumer };
