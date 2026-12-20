# user-service

Profiles, global roles, player profiles, avatars, friends and blocks. NestJS 12 + TypeORM, port 3002, prefix `/api/users`.

It does not own logins and tokens (auth-service), team membership (competition-service), statistics (stats-service) or chat (chat-service).

## Try it

| What | Where |
|---|---|
| Test page (every route) | http://localhost:8080/test/users.html |
| Health | http://localhost:8080/api/users/health |

Test tokens (`roles` in the token is ignored here, see [Roles](#roles)):

```bash
node services/user-service/scripts/fake-token.cjs player
```

The first admin needs a profile, then:

```bash
docker compose exec user-service node scripts/set-roles.mjs <email or user id> player,admin
```

The list of users is `GET /api/users/?search=…`, **with the slash before the `?`**. Without it, Caddy redirects.

## How a profile lives

1. After the first login there is no profile: `GET /me` answers 404 `user_not_found`. The frontend shows the onboarding form.
2. `POST /me` creates it, with the roles `["player"]`. The id and email come from the token. Until then, player and friend routes answer 404 `profile_required`.
3. `DELETE /me` hides the profile everywhere. `POST /me` brings it back.
4. When an **admin** deletes a user, only an admin can restore them. `POST /me` then answers 403 `account_disabled_by_admin`.

Guests can read public profiles and player profiles. Only the owner and admins see the email, birth date, roles and weight.

## Roles

user-service owns the global roles: `admin`, `player` and `organizer`, saved in the profile as `roles`. A new profile is `["player"]`.

- Only an admin changes them: `PATCH /:id/roles` with `{ "roles": ["player", "organizer"] }`, the full new list. It answers the profile, and publishes `user.roles_changed`.
- Errors: 400 `invalid_input` (an unknown role, an empty list, a role twice), 404 `user_not_found`, 409 `cannot_remove_own_admin` (so an admin is always left).
- Every request here runs with the roles **saved in the caller's profile**, not the token's `roles`: the token is a copy made by auth-service at login, which can be old. So a change counts here at once. Without an active profile, a caller has no role.
- Other services read `roles` from the token. auth-service is to copy them from `user.roles_changed` into the next token.
- `PATCH /:id` cannot change roles. `auth.user_role_changed` is no longer read.
- A database from before `roles` is renamed in place at start (`role` → `roles`, `manager` → `organizer`): `src/database/rename-roles.ts`.

## Friends

- A rejected sender waits 30 days before asking again (409 `cooldown_active`). The person who rejected can end the wait with `reopen`, or send a request themselves.
- Someone who is blocked can't tell: they get the same answers as for an unknown user, and the relationship `none`.
- `GET /friends/relationship/:userId` tells a profile page which buttons to show:

| `status` | Also sent |
|---|---|
| `none` | `cooldownUntil` if they rejected me and I must wait; `requestId` if I rejected them and can reopen |
| `pending_outgoing`, `pending_incoming` | `requestId` |
| `friends`, `blocked_by_me` | |

## Online status

`GET /friends` gives each friend `online`: `true` or `false`. user-service keeps it in memory: someone is online when they called user-service in the last 90 s.

- `PUT /me/presence` (204) is the heartbeat. The app calls it every 30 s while someone is logged in.
- `DELETE /me/presence` (204) is for logout, so friends see "offline" at once.
- Any other call with a valid token counts too. A call refused for its token does not.
- Only friends see it: public profiles don't show it.
- After a restart of user-service, people show as offline until their next call, 30 s at most.
- This works because one copy of user-service runs. With several copies, keep it in Redis instead (keys that expire after 90 s).

## Avatars

`PUT /me/avatar` takes multipart form data with one field, `file`: png, jpeg or webp, at most 2 MB. The type is read from the bytes, not from the file name. Every profile has an `avatarUrl`; without a picture it is the default one.

Files are in the Docker volume `user-avatars`. Caddy refuses requests over 5 MB itself (status 413 with an empty body) instead of our JSON error.

## Code

| Folder | What it holds |
|---|---|
| `users/` | Profiles, search, admin routes |
| `players/` | Player profiles |
| `avatars/` | Upload, storage, download |
| `friendships/` | Requests, friends, blocks. `relationship.ts` is a pure function |
| `messaging/` | RabbitMQ: `events.service.ts` publishes, `consumers/` listens |
| `internal/` | Routes for other services; Caddy does not expose them |
| `presence/` | Who is online: the heartbeat routes and the in-memory list |
| `auth/`, `common/` | JWT check, errors, validation |

Three rules to keep when you change something:

- **Write inside `events.transaction((m, emit) => …)` and lock the row first.** Between two people, use `withPair(…)` in `friendships.service.ts`: it also works when there is no row yet.
- **Publish with `emit(…)`, not with `RabbitService`.** Events then leave only after the commit.
- **Keep `UsersModule` last in `app.module.ts`**, and don't import it in another module. Its `GET /:id` would catch `/players` and `/friends`.

## Errors

Every error is `{ statusCode, error, message, details? }`. Programs should read `error`, which never changes. Example:

```json
{ "statusCode": 409, "error": "cooldown_active", "message": "…", "details": { "until": "2027-01-09T10:00:00.000Z" } }
```

## Other services

**Internal routes** (no token, Docker network only):

| Route | Answer |
|---|---|
| `GET /internal/players/:userId` | userId, username, position, jerseyNumber; 404 `player_not_found` |
| `GET /internal/users/:id/friend-ids` | `{ userId, friendIds }`; empty for an unknown user |
| `GET /internal/blocks/:userA/:userB` | `{ blocked, blockedById }`; 404 `user_not_found` |

**Events published** on `ft.events`, each with `eventId`, `v`, `occurredAt`, `actorId` and `notify` (who to tell):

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
| `user.friend_request_rejected` | same | the addressee (the sender is not told) |
| `user.friend_request_cancelled` | same | the requester |
| `user.friend_removed` | userId, friendId | the one who did it |
| `user.user_blocked`, `user.user_unblocked` | blockerId, blockedId | the blocker |

**Events consumed:** none. `auth.user_role_changed` is no longer read: user-service owns the roles. A stack started before keeps the old, unread queue; delete it once with `docker compose exec rabbitmq rabbitmqctl delete_queue users.auth_events`.

**Calls made:** none.

## Without one of its dependencies

| Down | What happens |
|---|---|
| RabbitMQ | Requests still work, but the events of that time are **lost** (logged as `not published`) |

## Settings

Set in `docker-compose.yml`: `DATABASE_URL`, `RABBITMQ_URL`, `AVATAR_DIR`, `AVATAR_MAX_BYTES`, `JWT_PUBLIC_KEY_PATH`, `PORT`, `ROUTE_PREFIX`, `NODE_ENV`.

With `NODE_ENV=production`, TypeORM no longer creates the tables. **Migrations are not written yet**, so they are needed before a production start.

A database from before December 2026 keeps one unused table. Remove it with `DROP TABLE users.player_stats;` (in `make psql`).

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
