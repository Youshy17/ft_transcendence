'use strict';
const crypto = require('node:crypto');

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

module.exports = { makeEvent };
