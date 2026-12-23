# competition-service

Tournaments, teams, brackets and league tables. NestJS 12 + TypeORM, port 3003, prefix `/api/competitions`.

A team belongs to **one** tournament. The player who creates it is its **leader**; a player is in at most one team per tournament.

## Try it

| What | Where |
|---|---|
| Test page (every route) | http://localhost:8080/test/competitions.html |
| Health | http://localhost:8080/api/competitions/health |

Test tokens (any roles, separated by commas):

```bash
node services/user-service/scripts/fake-token.cjs admin
node services/user-service/scripts/fake-token.cjs player,organizer
```

## Who does what

The global roles come from the token's `roles` array: `admin`, `player`, `organizer`. Other values, and the old `role` claim, are ignored. user-service owns the roles; the token carries a copy.

| | Can |
|---|---|
| player | Create teams, invite, join, submit, withdraw |
| organizer | Create tournaments, and run **the ones they created**: edit, delete a draft, open, close registration, cancel, approve or reject teams, seeds, start, results, moderators. They also schedule its matches, like a moderator |
| admin | All of that, on every tournament. Also the overrides on teams |
| moderator (per tournament, not a role in the token) | Schedule and run the matches of one tournament |

An organizer on someone else's tournament gets 403 `not_tournament_organizer`. Drafts are seen only by admins and by the organizer who created them. An organizer whose role was removed can no longer run their tournaments.

## From draft to champion

1. An admin or an organizer creates a tournament (`draft`) and opens it (`registration_open`). Below, "the admin" is either of them.
2. Players create teams, invite others or ask to join. The leader submits the team; the roster is then locked.
3. The admin approves or rejects each team, then closes registration (`registration_closed`; it can be opened again).
4. The admin starts it (`in_progress`). This needs no `pending` team and at least `minTeams` approved. The bracket is generated once.
5. Results arrive from match-service. The last one completes the tournament (`completed`) and sets `winnerTeamId`.

The admin or the organizer can cancel at any point before the end. Results are final.

**Match length:** `halfDurationMinutes`, the minutes in each half, from 1 to 45 (45 when left out). It can change until the start, like the name, the dates and the seeding; after that it is locked (409 `tournament_locked`). match-service gets it with every fixture.

**Who may play:** `gender` is `men`, `women` or `mixed`, and a new tournament must have it (400 `invalid_input` otherwise). It can change while the tournament is a draft. Once registration opens it is locked (409 `field_locked`), since teams exist from then on. Tournaments made before it are `mixed`. `GET /tournaments?gender=women` lists them by it.

It is checked each time a player asks to come in: the leader who creates a team, the players invited with it or later, and a player who asks to join. A men's tournament takes male players only, a women's one female players only, a mixed one everybody. The gender comes from the player profile in user-service, and `teams/gender-rule.ts` decides. A refusal is 422:

- `gender_not_allowed`, for example "This is a women's tournament: only female players can join."
- `gender_required`: the player profile has no gender yet (one made before it existed), in a men's or women's tournament. The message says where to set it.

Accepting an invite or a join request does not check again: the player was checked when it was sent, and only an admin can change a player's gender.

## Code

| Folder | What it holds |
|---|---|
| `tournaments/` | Settings and status. `tournament-rules.ts` lists every allowed status change |
| `teams/` | Teams, members, invites and join requests. `gender-rule.ts`: who may join, by gender |
| `moderators/` | Who may schedule and run the matches of a tournament |
| `brackets/` | Start, fixtures, results, standings. `generators/` and `standings.ts` are pure functions |
| `messaging/` | RabbitMQ: `events.service.ts` publishes, `consumers/` listens |
| `internal/` | Routes for other services; Caddy does not expose them |
| `integrations/` | HTTP calls to user-service |
| `migrations/`, `database/` | The changes of the tables, and the code that runs them at start (see [Database](#database)) |
| `auth/`, `common/` | JWT check, errors and validation |

Two rules to keep when you change something:

- **Write inside `TournamentsService.locked(id, (m, t, emit) => …)`.** It locks the tournament row, so two requests can't both take the last place. Never call another service inside it.
- **Publish with `emit(…)`, not with `RabbitService`.** Events then leave only after the commit.

## Errors

Every error is `{ statusCode, error, message, details? }`. Programs should read `error`, which never changes. Example:

```json
{ "statusCode": 422, "error": "roster_too_small", "message": "…", "details": { "required": 5, "actual": 3 } }
```

## Other services

**Internal routes** (no token, Docker network only):

| Route | Answer |
|---|---|
| `GET /internal/teams/:id` | id, name, tournamentId, leaderId, status, isActive |
| `GET /internal/teams/:id/members` | teamId, tournamentId, playerIds (leader first) |
| `GET /internal/tournaments/:id/moderators/:userId` | `{ isModerator }`: a moderator, or the person who created the tournament. Admins are checked by the caller, from the token |
| `GET /internal/fixtures/:id` | teams, round, date, status, knockout, halfDurationMinutes |

**Events published:** 22 `competition.*` events on `ft.events`, each with `eventId`, `v`, `occurredAt`, `actorId` and `notify` (who to tell). The names are listed in `src/messaging/events.service.ts`. The one match-service needs is `competition.fixture_ready`: create the match with **id = `fixtureId`**. It carries fixtureId, tournamentId, round, homeTeamId, awayTeamId, scheduledAt, knockout and halfDurationMinutes.

**Events consumed:** queue `competition.match_events`.

| Event | Fields used | Effect |
|---|---|---|
| `match.started` | eventId, matchId | the fixture is `live` |
| `match.finished` | eventId, matchId, homeScore, awayScore, winnerTeamId, decidedBy | saves the result and moves the winner forward |

- A knockout match that ends level must have a `winnerTeamId`.
- The same `eventId` is applied once.
- A message that can't be valid is logged (`dropped`) and removed. While the database is down, messages wait.

## Without one of its dependencies

| Down | What happens |
|---|---|
| RabbitMQ | Requests still work, but the events of that time are **lost** (logged as `not published`). match-service can read a fixture again through `/internal/fixtures/:id` |
| user-service | Creating a team, inviting, joining and adding a moderator answer 503 |

## Settings

Set in `docker-compose.yml`: `DATABASE_URL`, `RABBITMQ_URL`, `USER_SERVICE_URL`, `JWT_PUBLIC_KEY_PATH`, `JWT_ALGORITHM`, `PORT`, `ROUTE_PREFIX`, `NODE_ENV`.

With `NODE_ENV=production`, `POST /fixtures/:id/result` is refused: results only come from match-service.

## Database

Tables change only through migrations, in `src/migrations/`: `synchronize` is off, in development too. At every start, before it answers, competition-service runs the migrations its database has not run yet, each in its own transaction (`src/database/open-database.ts`). The `migrations` table lists those done.

To change an entity:

1. Change the entity. If you deleted or renamed an entity file, restart competition-service first, so `dist/` keeps no old copy.
2. Generate the migration from the difference with the database:

   ```bash
   docker compose exec competition-service npm run migration:generate -- src/migrations/AddVenue
   ```

3. Read the new file, add its class at the end of `src/migrations/index.ts`, and restart competition-service.

`npm run migration:create -- src/migrations/Name` makes an empty one, to change data. `npm run migration:revert` undoes the last one.

A database from before migrations (December 2026) has no `migrations` table. At its first start, the migrations run, the first one only recorded since its tables are there, and `DropApiKeys` removes the table of the old public API. Then `synchronize` runs one last time, for what older code left different. It runs last, so it never adds what a migration adds.

## Tests

Unit tests (generators, standings, result rules):

```bash
docker compose exec -T competition-service npx vitest run
```

End to end, with the stack running. One script per area: `platform`, `teams`, `moderators`, `organizers`, `brackets`, `events`, `gender`.

```bash
node services/competition-service/scripts/e2e-teams.mjs
```

Three of them touch other containers: `teams` pauses user-service for a moment, `events` publishes fake `match.*` events, and `gender` clears the gender of one test player in the database, to play a profile from before it existed.
