'use strict';
const { randomUUID } = require('node:crypto');
function makeEvent(routingKey, actorId, notify, data) {
  return { routingKey, payload: { ...data, eventId:randomUUID(), v:1, occurredAt:new Date().toISOString(), actorId:actorId??null, notify:[...new Set(notify.filter(Boolean))] } };
}
// Source design: best effort after commit, failure is logged, not an HTTP failure.
function createPublisher(rabbit, logger=console) {
  return async function publishAll(events) {
    for (const {routingKey,payload} of events) {
      try { await rabbit.publish(routingKey,payload); }
      catch (error) { logger.error('Post-commit publish failed',routingKey,payload.eventId,error.message); }
    }
  };
}
module.exports = { makeEvent, createPublisher };
