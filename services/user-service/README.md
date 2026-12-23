# user-service

Profiles, global roles, player profiles, avatars, friends and blocks. NestJS 12 + TypeORM, port 3002, prefix `/api/users`.

It does not own logins and tokens (auth-service), team membership (competition-service) or statistics (stats-service).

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

1. After the first login there is no profile: `GET /me` answers 204, with no body. The frontend shows the onboarding form.
2. `POST /me` creates it, with the roles `["player"]`. The id and email come from the token. Until then, player and friend routes answer 404 `profile_required`.
3. `DELETE /me` hides the profile everywhere. `POST /me` brings it back.
4. When an **admin** deletes a user, only an admin can restore them. `POST /me` then answers 403 `account_disabled_by_admin`.

`GET /players/me` also answers 204 while there is no player profile. "Nothing yet" is a normal state, not an error: Chrome prints every 4xx answer in red in the console.

Guests can read public profiles and player profiles. Only the owner and admins see the email, birth date, roles and weight.

Rules of `POST /me` and `PATCH /me` (400 `invalid_input` otherwise):

- `firstName`, `lastName`: letters of any alphabet, with one hyphen, space or apostrophe (`'` or `’`) between two letters: `Jean-Luc`, `Mary Ann`, `O'Brien`. Spaces at the ends and repeated spaces are cleaned first. At most 100 characters.
- `dateOfBirth`: `YYYY-MM-DD`, a real day, for an age from 12 to 120 on the day of the request (in UTC). Born on 29 February, the birthday is on 1 March in other years.

Profiles saved before these rules keep their values until they are changed.

## Gender

A player profile has a `gender`: `male` or `female`. competition-service checks it when the player joins a team: a men's tournament takes male players, a women's one female players, a mixed one everybody.

- `POST /players/me` needs it (400 `invalid_input` otherwise).
- Everybody sees it, guests too, like the position and the height.
- The player chooses it once. After that `PATCH /players/me` takes only the same value (403 `gender_locked` otherwise), and an admin changes it with `PATCH /players/:userId`. Deleting the player profile and making a new one lets the player choose again.
- Player profiles made before it (December 2026) have `null` until their player sets it. Until then they can only join mixed tournaments.
- `GET /?gender=female` lists only the users whose player profile has that gender: the invite search of a men's or women's team. A user without a player profile has none.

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
| `migrations/`, `database/` | The changes of the tables, and the code that runs them at start (see [Database](#database)) |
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
| `GET /internal/players/:userId` | userId, username, position, jerseyNumber, gender (`null` on an old profile); 404 `player_not_found` |
| `GET /internal/users/:id/friend-ids` | `{ userId, friendIds }`; empty for an unknown user |
| `GET /internal/blocks/:userA/:userB` | `{ blocked, blockedById }`; 404 `user_not_found` |

competition-service calls the first one. The other two were for chat-service, which the team removed: nothing calls them today.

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

## Database

Tables change only through migrations, in `src/migrations/`: `synchronize` is off, in development too. At every start, before it answers, user-service runs the migrations its database has not run yet, each in its own transaction (`src/database/open-database.ts`). The `migrations` table lists those done.

To change an entity:

1. Change the entity. If you deleted or renamed an entity file, restart user-service first, so `dist/` keeps no old copy.
2. Generate the migration from the difference with the database:

   ```bash
   docker compose exec user-service npm run migration:generate -- src/migrations/AddNickname
   ```

3. Read the new file, add its class at the end of `src/migrations/index.ts`, and restart user-service.

`npm run migration:create -- src/migrations/Name` makes an empty one, to change data. `npm run migration:revert` undoes the last one.

A database from before migrations (December 2026) has no `migrations` table. At its first start, the migrations run, the first one only recorded since its tables are there, and `DropPlayerStats` removes the old unused `player_stats` table. Then `synchronize` runs one last time, for what older code left different. It runs last, so it never adds what a migration adds. `src/database/rename-roles.ts` runs before all of that, for a database older than `roles`.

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
