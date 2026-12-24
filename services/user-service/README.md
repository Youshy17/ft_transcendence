# user-service

Profiles, global roles, player profiles, avatars, friends and blocks for the platform.
NestJS 12 + TypeORM + Postgres, port 3002, routes under `/api/users`.

It does not handle logins and tokens (auth-service), team membership (competition-service) or statistics (stats-service).

## Features

- **Profiles:** each logged-in user creates one profile (name, username, birth date, nationality, bio). Guests can read public profiles.
- **Global roles:** `admin`, `player` and `organizer`. user-service is where they are saved, and only an admin can change them.
- **Player profiles:** position, jersey number, preferred foot, height, weight and gender, for users who play.
- **Avatars:** a picture per profile, with a default one.
- **Friends and blocks:** requests, a 30-day wait after a rejection, blocking, and who is online.
- **Events:** every change is published on RabbitMQ so other services can react (auth-service, notification-service).

### How a profile lives

1. After the first login there is no profile yet: `GET /me` answers 204 with no body, and the app shows the onboarding form.
2. `POST /me` creates it with the roles `["player"]`. The id and email come from the token. Until then, player and friend routes answer 404 `profile_required`.
3. `DELETE /me` hides the profile everywhere. `POST /me` brings it back.
4. When an admin deletes a user, only an admin can restore them. `POST /me` then answers 403 `account_disabled_by_admin`.

"Nothing yet" is a normal state, not an error, so `GET /me` and `GET /players/me` answer 204. Chrome logs every 4xx answer in red in the console.

Only the owner and admins see the email, birth date, roles and weight.

Rules for `POST /me` and `PATCH /me` (400 `invalid_input` otherwise):

- `firstName`, `lastName`: letters of any alphabet, with one hyphen, space or apostrophe (`'` or `’`) between two letters, such as `Jean-Luc`, `Mary Ann` or `O'Brien`. Extra spaces are cleaned first. At most 100 characters.
- `dateOfBirth`: `YYYY-MM-DD`, a real day, for an age from 12 to 120 on the day of the request (UTC). Someone born on 29 February has their birthday on 1 March in other years.

Profiles saved before these rules keep their values until they are changed.

### Gender

A player profile has a `gender`, `male` or `female`. competition-service checks it when the player joins a team: men's tournaments take male players, women's tournaments female players, and mixed ones anyone.

- `POST /players/me` requires it (400 `invalid_input` otherwise).
- Everyone can see it, guests too.
- The player sets it once. After that, `PATCH /players/me` only accepts the same value (403 `gender_locked` otherwise), and an admin can change it with `PATCH /players/:userId`. Deleting the player profile and creating a new one lets the player choose again.
- Player profiles created before this field existed have `null` until their player sets it. Until then they can only join mixed tournaments.
- `GET /?gender=female` lists only users whose player profile has that gender, for the invite search of a men's or women's team.

### Roles

- A new profile gets `["player"]`. An admin sets the full list with `PATCH /:id/roles` and `{ "roles": ["player", "organizer"] }`. It answers the profile and publishes `user.roles_changed`.
- Errors: 400 `invalid_input` (unknown role, empty list, a role twice), 404 `user_not_found`, 409 `cannot_remove_own_admin` (so there is always an admin left).
- Each request here runs with the roles saved in the caller's profile, not the token's `roles`. The token is a copy made by auth-service at login and can be out of date, so a change counts here at once. A caller without an active profile has no role.
- Other services read `roles` from the token. auth-service copies them from `user.roles_changed` into the next token.
- `PATCH /:id` can't change roles.
- A database from before `roles` is renamed in place at startup (`role` to `roles`, `manager` to `organizer`) by `src/database/rename-roles.ts`.

### Friends

- A rejected sender waits 30 days before asking again (409 `cooldown_active`). The person who rejected can end the wait with `reopen`, or send a request themselves.
- A blocked person can't tell they were blocked: they get the same answers as for an unknown user, and the relationship `none`.
- `GET /friends/relationship/:userId` tells a profile page which buttons to show:

| `status` | Also sent |
|---|---|
| `none` | `cooldownUntil` if they rejected me and I have to wait; `requestId` if I rejected them and can reopen |
| `pending_outgoing`, `pending_incoming` | `requestId` |
| `friends`, `blocked_by_me` | |

### Online status

`GET /friends` gives each friend `online: true | false`. Someone is online when they called user-service in the last 90 seconds.

- `PUT /me/presence` is the heartbeat; the app calls it every 30 seconds while someone is logged in.
- `DELETE /me/presence` is for logout, so friends see "offline" at once.
- Any other call with a valid token counts too.
- Only friends see it; public profiles don't show it.
- It's kept in memory, so after a restart people show offline until their next call (30 seconds at most). This works because only one copy of user-service runs. With several copies it would have to move to Redis.

### Avatars

`PUT /me/avatar` takes multipart form data with one field, `file`: png, jpeg or webp, up to 2 MB by default. The type is read from the file's bytes, not its name. Every profile has an `avatarUrl`; without a picture it points to the default one.

Files are stored in the Docker volume `user-avatars`. Caddy refuses bodies over 5 MB itself, with a 413 and an empty body instead of our JSON error.

## Setup

user-service runs with the rest of the stack:

```bash
docker compose up -d
```

In development the container runs `nest start --watch` on the mounted `src/`, so a saved file restarts the service. At each start it runs the pending database migrations (see [Database](#database)).

| What | Where |
|---|---|
| Test page (every route) | https://localhost:8443/test/users.html |
| Health | https://localhost:8443/api/users/health |

Make a test token (the `roles` in it are ignored here, see [Roles](#roles)):

```bash
node services/user-service/scripts/fake-token.cjs player
```

The first admin needs a profile first, then:

```bash
docker compose exec user-service node scripts/set-roles.mjs <email or user id> player,admin
```

After that, admins change roles with `PATCH /api/users/:id/roles`.

## Environment variables

| Name | Default | Used for |
|---|---|---|
| `DATABASE_URL` | none | Postgres connection. The database role's `search_path` puts the tables in the `users` schema |
| `RABBITMQ_URL` | none | RabbitMQ connection. Without it the service runs but publishes no events |
| `JWT_PUBLIC_KEY_PATH` | `keys/public.pem` | Public key that checks auth-service's RS256 tokens |
| `AVATAR_DIR` | `/data/avatars` | Folder for uploaded pictures |
| `AVATAR_MAX_BYTES` | `2097152` (2 MB) | Largest picture accepted |
| `PORT` | `3002` | HTTP port |
| `ROUTE_PREFIX` | `/api/users` | Prefix of the public routes |
| `SERVICE_NAME` | `user-service` | Name shown by `/health` and `/ping` |

`docker-compose.yml` sets them all.

## API

Every route below is under `/api/users`. "Logged in" means a valid token. Friend and player routes also need a profile (404 `profile_required` otherwise).

**Profiles**

| Method | Route | Who | What it does |
|---|---|---|---|
| GET | `/me` | logged in | Your profile; 204 when you have none yet |
| POST | `/me` | logged in | Creates your profile, or brings back one you deleted |
| PATCH | `/me` | logged in | Edits your profile |
| DELETE | `/me` | logged in | Deletes (hides) your profile; 204 |
| GET | `/` | everyone | Lists users: `search`, `ids` (up to 50, comma-separated), `nationality`, `gender`, `sort` (`createdAt` or `username`), `order`, `page`, `limit`. `status=deleted` is for admins |
| GET | `/:id` | everyone | One profile; the owner and admins see more fields |
| PATCH | `/:id` | admin | Edits any profile, except its roles |
| PATCH | `/:id/roles` | admin | Sets the roles |
| DELETE | `/:id` | admin | Deletes a user; 204 |
| PATCH | `/:id/restore` | admin | Restores a deleted user |

Keep the slash in `GET /api/users/?search=…`. Without it Caddy redirects.

**Player profiles**

| Method | Route | Who | What it does |
|---|---|---|---|
| GET | `/players/me` | logged in | Your player profile; 204 when you have none |
| POST | `/players/me` | logged in | Creates your player profile (`gender` required) |
| PATCH | `/players/me` | logged in | Edits it; the gender only while it isn't set |
| DELETE | `/players/me` | logged in | Deletes it; 204 |
| GET | `/players` | everyone | Lists players: `search`, `position`, `sort` (`createdAt` or `jerseyNumber`), `order`, `page`, `limit` |
| GET | `/players/:userId` | everyone | One player profile |
| PATCH | `/players/:userId` | admin | Edits any player profile, gender included |
| DELETE | `/players/:userId` | admin | Deletes it; 204 |

**Avatars**

| Method | Route | Who | What it does |
|---|---|---|---|
| PUT | `/me/avatar` | logged in | Uploads your picture (multipart field `file`) |
| DELETE | `/me/avatar` | logged in | Back to the default picture; 204 |
| GET | `/avatars/:file` | everyone | The picture file. No token, since `<img>` tags don't send one |

**Friends and blocks**

| Method | Route | What it does |
|---|---|---|
| GET | `/friends` | Your friends, with `online` (`search`, `page`, `limit`) |
| GET | `/friends/relationship/:userId` | What is between you and this person |
| POST | `/friends/requests` | Sends a request: `{ "addresseeId": "<uuid>" }` |
| GET | `/friends/requests/incoming` | Requests sent to you |
| GET | `/friends/requests/outgoing` | Requests you sent |
| PATCH | `/friends/requests/:id/accept` | The receiver accepts |
| PATCH | `/friends/requests/:id/reject` | The receiver rejects; the sender waits 30 days |
| PATCH | `/friends/requests/:id/reopen` | The one who rejected ends the wait |
| DELETE | `/friends/requests/:id` | The sender cancels; 204 |
| DELETE | `/friends/:userId` | Unfriends; 204 |
| GET | `/friends/blocks` | People you blocked |
| POST | `/friends/blocks/:userId` | Blocks someone; 204 |
| DELETE | `/friends/blocks/:userId` | Unblocks; 204 |

All of them need you to be logged in.

**Online status**

| Method | Route | What it does |
|---|---|---|
| PUT | `/me/presence` | Heartbeat, every 30 seconds; 204 |
| DELETE | `/me/presence` | At logout: offline now; 204 |

**Service routes:** `GET /health` (Postgres and RabbitMQ status, 503 when one is down), `GET /ping`, and `GET /metrics` for Prometheus (at the root, not under the prefix).

## Errors

Every error is `{ statusCode, error, message, details? }`. Programs should read `error`, which never changes. For example:

```json
{ "statusCode": 409, "error": "cooldown_active", "message": "…", "details": { "until": "2027-01-09T10:00:00.000Z" } }
```

An invalid body or query answers 400 `invalid_input`, with the problem of each field in `details.fields`.

## Other services

**Internal routes.** They have no token and sit outside `/api`, so Caddy doesn't expose them and only containers on the Docker network can call them.

| Route | Answer | Called by |
|---|---|---|
| `GET /internal/players/:userId` | userId, username, position, jerseyNumber, gender (`null` on an old profile); 404 `player_not_found` | competition-service, when a player creates, is invited to or joins a team |
| `GET /internal/users/:id/friend-ids` | `{ userId, friendIds }`; empty for an unknown user | nobody (it was for chat-service, which was removed) |
| `GET /internal/blocks/:userA/:userB` | `{ blocked, blockedById }`; 404 `user_not_found` | nobody (same) |

competition-service also reads public profiles (`GET /api/users/:id`) on the Docker network, to check a user before making them a moderator.

**Events published** on the `ft.events` topic exchange. Each one has `eventId`, `v`, `occurredAt`, `actorId` and `notify` (the users to tell).

| Event | Data | `notify` |
|---|---|---|
| `user.profile_created` | userId, username | the user |
| `user.profile_updated` | userId, fields[] (only what changed) | the user |
| `user.user_deleted` | userId, deletedById | the admin; nobody when users delete themselves |
| `user.user_restored` | userId, restoredById | the user |
| `user.roles_changed` | userId, roles[], previousRoles[] | the user |
| `user.player_profile_created`, `_updated`, `_deleted` | userId, position, jerseyNumber | the user |
| `user.friend_request_sent` | requestId, requesterId, addresseeId | the addressee |
| `user.friend_request_accepted` | same | the requester |
| `user.friend_request_rejected` | same | the addressee (the sender isn't told) |
| `user.friend_request_cancelled` | same | the requester |
| `user.friend_removed` | userId, friendId | the one who did it |
| `user.user_blocked`, `user.user_unblocked` | blockerId, blockedId | the blocker |

auth-service reads `user.roles_changed`, `user.user_deleted` and `user.user_restored`. notification-service turns some of them into notifications.

**Events consumed:** none. A stack started before this change may still have the old, unread queue `users.auth_events`. Delete it once with `docker compose exec rabbitmq rabbitmqctl delete_queue users.auth_events`.

**If a dependency is down**

| Down | What happens |
|---|---|
| Postgres | `/health` answers 503 and requests fail |
| RabbitMQ | Requests still work, but events from that time are lost (logged as `not published`) |

## Database

Tables change only through migrations, in `src/migrations/`. `synchronize` is off, in development too. At each start, before answering, user-service runs the migrations its database hasn't run yet, each in its own transaction (`src/database/open-database.ts`). The `migrations` table lists the ones done.

To change an entity:

1. Change the entity. If you deleted or renamed an entity file, restart user-service first, so `dist/` keeps no old copy.
2. Generate the migration from the difference with the database:

   ```bash
   docker compose exec user-service npm run migration:generate -- src/migrations/AddNickname
   ```

3. Read the new file, add its class at the end of `src/migrations/index.ts`, and restart user-service.

`npm run migration:create -- src/migrations/Name` makes an empty one, for data changes. `npm run migration:revert` undoes the last one.

A database from before migrations has no `migrations` table. On its first start the migrations run too (the first one is only recorded, since its tables already exist), then `synchronize` runs one last time for whatever older code left different. `src/database/rename-roles.ts` runs before all of that, for a database older than `roles`.

## Code

| Folder | What it holds |
|---|---|
| `users/` | Profiles, search, admin routes |
| `players/` | Player profiles |
| `avatars/` | Upload, storage, download |
| `friendships/` | Requests, friends, blocks. `relationship.ts` is a pure function |
| `presence/` | Who is online: the heartbeat routes and the in-memory list |
| `messaging/` | RabbitMQ: `events.service.ts` publishes after the commit |
| `internal/` | Routes for other services |
| `migrations/`, `database/` | Table changes, and the code that runs them at startup |
| `auth/`, `common/` | Token check, errors, validation |

Three rules when you change something:

- **Write inside `events.transaction((m, emit) => …)` and lock the row first.** Between two people, use `withPair(…)` in `friendships.service.ts`; it also works when there is no row yet.
- **Publish with `emit(…)`, not with `RabbitService`.** Events then leave only after the commit.
- **Keep `UsersModule` last in `app.module.ts`**, and don't import it in another module. Its `GET /:id` would catch `/players` and `/friends`.

## Tests

Unit tests:

```bash
docker compose exec -T user-service npx vitest run
```

End to end, with the stack running. One script per area: `platform`, `players`, `friends`, `events`, `avatars`, `presence`, `search`.

```bash
node services/user-service/scripts/e2e-friends.mjs
```

`avatars` restarts user-service once, and `events` publishes a fake `auth.user_role_changed`. Their admins are made with `set-roles.mjs`. The scripts use the helpers of `services/competition-service/scripts/e2e-lib.mjs`.
