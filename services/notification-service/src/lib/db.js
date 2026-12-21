'use strict';
const { Pool } = require('pg');

// The role notifications_svc only sees its own schema "notifications" (infra/postgres/init).
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

// Creates the table on start. "IF NOT EXISTS": safe to run at every restart.
// (event_id, user_id) is unique, so a RabbitMQ redelivery never creates a duplicate.
async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id     uuid NOT NULL,
      event_id    uuid NOT NULL,
      type        text NOT NULL,
      actor_id    uuid,
      title       text NOT NULL,
      link        text,
      data        jsonb NOT NULL DEFAULT '{}',
      read_at     timestamptz,
      created_at  timestamptz NOT NULL DEFAULT now(),
      UNIQUE (event_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS notifications_user_created ON notifications (user_id, created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS notifications_user_unread ON notifications (user_id) WHERE read_at IS NULL;
  `);
}

async function check() {
  try {
    await pool.query('SELECT 1');
    return 'up';
  } catch (_err) {
    return 'down';
  }
}

module.exports = { pool, migrate, check };
