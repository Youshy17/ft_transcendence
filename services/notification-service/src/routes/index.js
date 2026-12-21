'use strict';
const { Router } = require('express');
const store = require('../lib/store');
const realtime = require('../realtime/io');
const { AppError } = require('../lib/errors');
const { isUUID } = require('../lib/jwt');
const { requireAuth } = require('../lib/auth');

const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

router.get('/ping', (_req, res) => res.json({ pong: true, service: process.env.SERVICE_NAME }));

router.use(requireAuth);

function idParam(req) {
  if (!isUUID(req.params.id)) {
    throw new AppError(400, 'invalid_input', 'Invalid request input.', { fields: { id: 'Expected a UUID' } });
  }
  return req.params.id.toLowerCase();
}

// GET /api/notifications?limit=20&before=<createdAt>&unread=true
// -> { items: Notification[], unreadCount, nextCursor }   (nextCursor: pass it as ?before= for the next page)
router.get('/', wrap(async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
  let before = null;
  if (req.query.before !== undefined) {
    before = new Date(String(req.query.before));
    if (Number.isNaN(before.getTime())) {
      throw new AppError(400, 'invalid_input', 'Invalid request input.', { fields: { before: 'Expected an ISO date' } });
    }
  }
  const unreadOnly = req.query.unread === 'true';
  const [page, unreadCount] = await Promise.all([
    store.list(req.user.sub, { limit, before, unreadOnly }),
    store.unreadCount(req.user.sub),
  ]);
  res.json({ ...page, unreadCount });
}));

// GET /api/notifications/unread-count -> { unreadCount }   (for the bell badge)
router.get('/unread-count', wrap(async (req, res) => {
  res.json({ unreadCount: await store.unreadCount(req.user.sub) });
}));

// POST /api/notifications/read-all -> { updated, unreadCount: 0 }
router.post('/read-all', wrap(async (req, res) => {
  const updated = await store.markAllRead(req.user.sub);
  realtime.toUser(req.user.sub, 'notification:read', { ids: 'all', unreadCount: 0 });
  res.json({ updated, unreadCount: 0 });
}));

// PATCH /api/notifications/:id/read -> { notification, unreadCount }
router.patch('/:id/read', wrap(async (req, res) => {
  const notification = await store.markRead(req.user.sub, idParam(req));
  if (!notification) throw new AppError(404, 'notification_not_found', 'Notification not found.');
  const unreadCount = await store.unreadCount(req.user.sub);
  realtime.toUser(req.user.sub, 'notification:read', { ids: [notification.id], unreadCount });
  res.json({ notification, unreadCount });
}));

// DELETE /api/notifications/:id -> 204
router.delete('/:id', wrap(async (req, res) => {
  const id = idParam(req);
  if (!(await store.remove(req.user.sub, id))) {
    throw new AppError(404, 'notification_not_found', 'Notification not found.');
  }
  const unreadCount = await store.unreadCount(req.user.sub);
  realtime.toUser(req.user.sub, 'notification:deleted', { id, unreadCount });
  res.status(204).end();
}));

module.exports = router;
