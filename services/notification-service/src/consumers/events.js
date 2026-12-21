'use strict';
const client = require('prom-client');
const { build } = require('../lib/catalog');
const store = require('../lib/store');
const realtime = require('../realtime/io');
const { isUUID } = require('../lib/jwt');

const created = new client.Counter({
  name: 'notifications_created_total',
  help: 'Notifications saved, by event type',
  labelNames: ['type'],
});

// Called for every ft.events message. Throwing = RabbitMQ delivers it again later.
function createHandler(logger) {
  return async function handleEvent(routingKey, event) {
    const result = build(routingKey, event);
    if (!result) return; // not a notification, or nobody to tell
    if (!isUUID(result.notification.eventId)) {
      logger.warn({ routingKey }, 'event without a valid eventId: ignored');
      return;
    }

    const rows = await store.createMany(result.userIds, result.notification);
    created.inc({ type: routingKey }, rows.length);

    // live push to the open tabs of each user
    await Promise.all(rows.map(async ({ userId, notification }) => {
      const unreadCount = await store.unreadCount(userId);
      realtime.toUser(userId, 'notification:new', { notification, unreadCount });
    }));
  };
}

module.exports = { createHandler };
