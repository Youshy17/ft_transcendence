#!/usr/bin/env node
/**
 * Sets the roles of one profile. Use it for the first admin: after that, an admin changes roles
 * with PATCH /api/users/:id/roles. It runs inside the container, with its database and RabbitMQ:
 *
 *   docker compose exec user-service node scripts/set-roles.mjs <email or user id> <roles>
 *   docker compose exec user-service node scripts/set-roles.mjs ana@mail.com player,admin
 *
 * The roles are the full new list (admin, player, organizer). The person needs a profile first
 * (POST /api/users/me). Like the route, it publishes user.roles_changed, so auth-service can copy them.
 */
import { randomUUID } from 'node:crypto';
import amqp from 'amqplib';
import pg from 'pg';

const ROLES = ['admin', 'player', 'organizer'];   // also the order they are saved in
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const [who, list = ''] = process.argv.slice(2);
const wanted = list.split(',').map((r) => r.trim()).filter(Boolean);
if (!who || wanted.length === 0) fail('usage: node scripts/set-roles.mjs <email or user id> <role,role...>  (roles: admin, player, organizer)');
const unknown = wanted.filter((r) => !ROLES.includes(r));
if (unknown.length) fail(`unknown role: ${unknown.join(', ')} (known: ${ROLES.join(', ')})`);
const roles = ROLES.filter((r) => wanted.includes(r));

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query('BEGIN');
const { rows } = await db.query(
  `SELECT id, roles::text[] AS roles FROM users WHERE ${UUID.test(who) ? 'id = $1' : 'lower(email) = lower($1)'} AND is_active FOR UPDATE`,
  [who],
);
if (rows.length === 0) fail(`no active profile for ${who}: the person must create one first (POST /api/users/me)`);
const [{ id, roles: previousRoles }] = rows;
if (previousRoles.join() === roles.join()) {
  console.log(`${id} already has roles ${roles.join(',')}: nothing changed`);
  process.exit(0);
}
await db.query('UPDATE users SET roles = $1::users_roles_enum[], updated_at = now() WHERE id = $2', [roles, id]);
await db.query('COMMIT');
await db.end();

// the same message as the route; there is no admin behind it, so the person is the actor
const conn = await amqp.connect(process.env.RABBITMQ_URL);
const channel = await conn.createConfirmChannel();
await channel.assertExchange('ft.events', 'topic', { durable: true });
const eventId = randomUUID();
const event = { eventId, v: 1, occurredAt: new Date().toISOString(), actorId: id, notify: [id], userId: id, roles, previousRoles };
channel.publish('ft.events', 'user.roles_changed', Buffer.from(JSON.stringify(event)), {
  persistent: true,
  contentType: 'application/json',
  messageId: eventId,
});
await channel.waitForConfirms();
await conn.close();

console.log(`${id}: roles ${previousRoles.join(',')} -> ${roles.join(',')} (user.roles_changed published)`);
