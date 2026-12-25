'use strict';
const crypto = require('node:crypto');
const rabbit = require('./rabbit');

// Builds a RabbitMQ message with its id, its date, its author and the users to notify.
function makeEvent(routingKey, actorId, notify, data) {
  return {
    routingKey,
    payload: {
      ...data,
      eventId: crypto.randomUUID(),
      v: 1,
      occurredAt: new Date().toISOString(),
      actorId: actorId ?? null,
      notify: [...new Set(notify.filter(Boolean))],
    },
  };
}

// Publishes the events to RabbitMQ, without failing the request if RabbitMQ is down.
async function publishAll(events = []) {
  for (const { routingKey, payload } of events) {
    try {
      await rabbit.publish(routingKey, payload);
    } catch (error) {
      console.error('Post-commit publish failed', routingKey, payload.eventId, error.message);
    }
  }
}

module.exports = { makeEvent, publishAll };
