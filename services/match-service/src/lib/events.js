'use strict';
const crypto = require('node:crypto');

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

module.exports = { makeEvent };
