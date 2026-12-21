# notification-service (Express, port 3006)

Turns the RabbitMQ events the other services already publish into notifications that a user
can list, mark as read and receive live.

```
user / competition / match / auth service
   └─ publish on ft.events  { eventId, occurredAt, actorId, notify: [userId, ...], ...data }
        └─ queue notifications.events ─► this service
              ├─ one row per user in notify (minus the actor) ─► Postgres schema "notifications"
              └─ Socket.IO push "notification:new" to that user's open tabs
```

## Which events become notifications

Only the events listed in [`src/lib/catalog.js`](src/lib/catalog.js), each with its text (`title`)
and the front-end page to open (`link`). Rules:

- Who is told = the event's `notify` list. **The actor is removed**: nobody is notified about their
  own action (so `notify: [actorId]` alone creates nothing).
- An event not in the catalog is ignored. To add one: one line in `catalog.js`.
- `eventId` must be a UUID. A redelivered event never creates a second row (`UNIQUE (event_id, user_id)`).

## REST API (Caddy: `https://localhost:8443/api/notifications/...`)

Every route except `/ping` and `/health` needs `Authorization: Bearer <access token>`.
Errors use the platform shape `{ statusCode, error, message, details }`.

| Method and path | Answer |
|---|---|
| `GET /api/notifications?limit=20&before=<cursor>&unread=true` | `{ items: Notification[], unreadCount, nextCursor }`. Newest first. `limit` 1-100 (default 20). `nextCursor` is `null` on the last page, otherwise pass it as `before` |
| `GET /api/notifications/unread-count` | `{ unreadCount }` (for the bell badge) |
| `PATCH /api/notifications/:id/read` | `{ notification, unreadCount }`; 404 `notification_not_found` if it is not yours |
| `POST /api/notifications/read-all` | `{ updated, unreadCount: 0 }` |
| `DELETE /api/notifications/:id` | `204` |

```ts
type Notification = {
  id: string;            // uuid
  type: string;          // the routing key, e.g. "competition.team_request_created"
  title: string;         // ready-to-show English text
  link: string | null;   // front-end route, e.g. "/account/teams/<teamId>"
  actorId: string | null;// who did it (fetch the name from user-service if you want to show it)
  data: Record<string, unknown>; // the event's own fields (teamId, matchId, type, status...)
  read: boolean;
  readAt: string | null;
  createdAt: string;     // ISO date
};
```

## Live updates (Socket.IO)

```ts
import { io } from 'socket.io-client';
const socket = io({
  path: '/ws/notifications/socket.io',
  auth: (cb) => cb({ token: currentAccessToken() }), // a function: each reconnect sends a fresh token
  transports: ['websocket', 'polling'],
});
```

- A token is **required**; a missing or bad one gives `connect_error` with message `invalid_token`.
  socket.io does not retry after that error: refresh the session, then call `socket.connect()`.
- The server closes the connection when the token expires; socket.io reconnects by itself and
  calls the `auth` function again, so always return the latest token.
- After every `connect` (also a reconnect), refetch the list or the count: pushes sent while the
  socket was down are not replayed.

| Server event | Body |
|---|---|
| `notification:new` | `{ notification: Notification, unreadCount }` |
| `notification:read` | `{ ids: string[] \| 'all', unreadCount }` (another tab marked them read) |
| `notification:deleted` | `{ id, unreadCount }` |

The client sends nothing on the socket: all actions go through REST.

## Operations

- Health: `GET /health` is 200 only when Postgres and RabbitMQ are both up.
- Metrics: `/metrics` (scraped by Prometheus), including `notifications_created_total{type}`.
- Read notifications older than `NOTIFICATION_RETENTION_DAYS` (default 30) are deleted once a day.
- Database: role `notifications_svc`, schema `notifications` (`infra/postgres/init/02-notifications.sh`).
  The table is created by the service at start (`src/lib/db.js`). On a database that existed
  before this service, `make up` adds the role (`make db-update`).
- Tests: `npm test` (catalog rules, no database needed).
