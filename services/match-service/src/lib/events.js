'use strict';
const crypto = require('node:crypto');
const rabbit = require('./rabbit');

// Builds one ft.events message with the common envelope from the design.
// notify = user ids that notification-service should tell about it (duplicates removed).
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

// Called AFTER the DB commit. Best effort: a failed publish is logged, never an HTTP error.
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
