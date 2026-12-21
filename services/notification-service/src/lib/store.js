'use strict';
const { pool } = require('./db');

// The shape the API and the socket send (camelCase, like the other services).
function toPublic(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    link: row.link,
    actorId: row.actor_id,
    data: row.data,
    read: row.read_at !== null,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

// Saves one row per user. Returns [{ userId, notification }] for the rows really created
// (a redelivered event creates nothing).
async function createMany(userIds, { eventId, type, actorId, title, link, data, createdAt }) {
  if (userIds.length === 0) return [];
  const { rows } = await pool.query(
    `INSERT INTO notifications (user_id, event_id, type, actor_id, title, link, data, created_at)
     SELECT u, $2, $3, $4, $5, $6, $7, $8 FROM unnest($1::uuid[]) AS u
     ON CONFLICT (event_id, user_id) DO NOTHING
     RETURNING *`,
    [userIds, eventId, type, actorId, title, link, data, createdAt],
  );
  return rows.map((row) => ({ userId: row.user_id, notification: toPublic(row) }));
}

// Newest first. `before` = the createdAt of the last item of the previous page.
async function list(userId, { limit, before, unreadOnly }) {
  const params = [userId, limit + 1];
  let where = 'user_id = $1';
  if (before) { params.push(before); where += ` AND created_at < $${params.length}`; }
  if (unreadOnly) where += ' AND read_at IS NULL';
  const { rows } = await pool.query(
    `SELECT * FROM notifications WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT $2`,
    params,
  );
  const items = rows.slice(0, limit).map(toPublic);
  const nextCursor = rows.length > limit ? items[items.length - 1].createdAt : null;
  return { items, nextCursor };
}

async function unreadCount(userId) {
  const { rows } = await pool.query(
    'SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL',
    [userId],
  );
  return rows[0].n;
}

// Returns the notification, or null when it is not this user's.
async function markRead(userId, id) {
  const { rows } = await pool.query(
    `UPDATE notifications SET read_at = COALESCE(read_at, now())
     WHERE id = $1 AND user_id = $2 RETURNING *`,
    [id, userId],
  );
  return rows[0] ? toPublic(rows[0]) : null;
}

async function markAllRead(userId) {
  const { rowCount } = await pool.query(
    'UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL',
    [userId],
  );
  return rowCount;
}

async function remove(userId, id) {
  const { rowCount } = await pool.query('DELETE FROM notifications WHERE id = $1 AND user_id = $2', [id, userId]);
  return rowCount > 0;
}

// Housekeeping: read notifications older than RETENTION_DAYS are deleted.
async function purgeOld(days) {
  const { rowCount } = await pool.query(
    "DELETE FROM notifications WHERE read_at IS NOT NULL AND created_at < now() - make_interval(days => $1)",
    [days],
  );
  return rowCount;
}

module.exports = { createMany, list, unreadCount, markRead, markAllRead, remove, purgeOld };
