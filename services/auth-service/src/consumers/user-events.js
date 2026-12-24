'use strict';

const authStore = require('../lib/authStore');
const { validRoles } = require('../lib/roles');

const QUEUE = 'auth.user_events';
const ROUTES = ['user.roles_changed', 'user.user_deleted', 'user.user_restored'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Checks the content of a user event and puts its ids in lowercase.
function validateUserEvent(key, event) {
  if (!ROUTES.includes(key) || !event || typeof event !== 'object'
      || event.v !== 1 || typeof event.eventId !== 'string' || !UUID.test(event.eventId)
      || typeof event.userId !== 'string' || !UUID.test(event.userId)
      || typeof event.occurredAt !== 'string' || !Number.isFinite(Date.parse(event.occurredAt))) {
    throw new Error('Invalid user event envelope');
  }

  if (key === 'user.roles_changed' && !validRoles(event.roles)) {
    throw new Error('Expected a nonempty unique roles array: admin, player, organizer');
  }
  const actor = key === 'user.user_deleted' ? 'deletedById'
    : key === 'user.user_restored' ? 'restoredById' : null;
  if (actor && (typeof event[actor] !== 'string' || !UUID.test(event[actor]))) {
    throw new Error('Invalid user event actor');
  }

  return {
    ...event,
    eventId: event.eventId.toLowerCase(),
    userId: event.userId.toLowerCase(),
    ...(actor ? { [actor]: event[actor].toLowerCase() } : {}),
  };
}

// Builds the consumer that applies the user-service events to the accounts.
function createUserConsumer({ exchange = 'ft.events', logger = console,
  processEvent = authStore.applyUserEvent, retryDelay = 3000 } = {}) {
  // Creates the queue, binds it to the user events and starts reading the messages.
  return async function registerUserConsumer(channel) {
    await channel.assertQueue(QUEUE, { durable: true });
    for (const key of ROUTES) {
      await channel.bindQueue(QUEUE, exchange, key);
    }
    await channel.prefetch(1);
    await channel.consume(QUEUE, (message) => {
      if (!message) {
        logger.error('User event consumer cancelled');
        void channel.close().catch(() => {});
        return;
      }
      void handleDelivery(message).catch(() => logger.error('User event delivery channel closed'));
    }, { noAck: false });

    // Processes one message, then confirms it, retries it or rejects it.
    async function handleDelivery(message) {
      const key = message.fields.routingKey;
      let event;
      try {
        event = validateUserEvent(key, JSON.parse(message.content.toString('utf8')));
      } catch (error) {
        logger.error({ routingKey: key, message: error.message }, 'invalid user event');
        channel.nack(message, false, false);
        return;
      }

      let result;
      try {
        result = await processEvent(key, event);
      } catch (error) {
        const permanent = error.code === 'unknown_event_user' || error.code === 'unknown_event_type';
        logger.error({ routingKey: key, eventId: event.eventId, code: error.code || error.name }, 'user event failed');
        if (!permanent) await new Promise(resolve => setTimeout(resolve, retryDelay));
        channel.nack(message, false, !permanent);
        return;
      }

      channel.ack(message);
      logger.info({ routingKey: key, eventId: event.eventId, result }, 'user event processed');
    }
    logger.info('RabbitMQ auth.user_events consumer registered');
  };
}

module.exports = { QUEUE, ROUTES, validateUserEvent, createUserConsumer };
