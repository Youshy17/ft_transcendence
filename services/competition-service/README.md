# competition-service

Tournaments, teams, brackets, league tables and the public API. NestJS 12 + TypeORM, port 3003, prefix `/api/competitions`.

A team belongs to **one** tournament. The player who creates it is its **leader**; a player is in at most one team per tournament.

## Try it

| What | Where |
|---|---|
| Test page (every route) | http://localhost:8080/test/competitions.html |
| Public API documentation | http://localhost:8080/api/competitions/public/docs |
| Health | http://localhost:8080/api/competitions/health |

Test tokens, until real logins carry the `role` field:

```bash
node services/user-service/scripts/fake-token.cjs admin
```

## From draft to champion

1. An admin creates a tournament (`draft`) and opens it (`registration_open`).
2. Players create teams, invite others or ask to join. The leader submits the team; the roster is then locked.
3. The admin approves or rejects each team, then closes registration (`registration_closed`; it can be opened again).
4. The admin starts it (`in_progress`). This needs no `pending` team and at least `minTeams` approved. The bracket is generated once.
5. Results arrive from match-service. The last one completes the tournament (`completed`) and sets `winnerTeamId`.

An admin can cancel at any point before the end. Results are final.

## Code

| Folder | What it holds |
|---|---|
| `tournaments/` | Settings and status. `tournament-rules.ts` lists every allowed status change |
| `teams/` | Teams, members, invites and join requests |
| `moderators/` | Who may schedule and run the matches of a tournament |
| `brackets/` | Start, fixtures, results, standings. `generators/` and `standings.ts` are pure functions |
| `messaging/` | RabbitMQ: `events.service.ts` publishes, `consumers/` listens |
| `public-api/` | API keys, rate limit, public routes, Swagger |
| `internal/` | Routes for other services; nginx does not expose them |
| `integrations/` | HTTP calls to user-service |
| `redis/`, `auth/`, `common/` | Redis client, JWT check, errors and validation |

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
| `GET /internal/tournaments/:id/moderators/:userId` | `{ isModerator }` |
| `GET /internal/fixtures/:id` | teams, round, date, status, knockout |

**Events published:** 22 `competition.*` events on `ft.events`, each with `eventId`, `v`, `occurredAt`, `actorId` and `notify` (who to tell). The names are listed in `src/messaging/events.service.ts`. The one match-service needs is `competition.fixture_ready`: create the match with **id = `fixtureId`**.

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
| Redis | Only the public API stops (503) |
| user-service | Creating a team, inviting, joining and adding a moderator answer 503 |

## Settings

Set in `docker-compose.yml`: `DATABASE_URL`, `RABBITMQ_URL`, `REDIS_URL`, `USER_SERVICE_URL`, `JWT_PUBLIC_KEY_PATH`, `JWT_ALGORITHM`, `PORT`, `ROUTE_PREFIX`, `NODE_ENV`.

With `NODE_ENV=production`, two things change:

- `POST /fixtures/:id/result` is refused: results only come from match-service.
- TypeORM no longer creates the tables. **Migrations are not written yet**, so they are needed before a production start.

## Tests

Unit tests (generators, standings, result rules):

```bash
docker compose exec -T competition-service npx vitest run
```

End to end, with the stack running. One script per area: `platform`, `teams`, `moderators`, `brackets`, `events`, `public-api`.

```bash
node services/competition-service/scripts/e2e-teams.mjs
```

`e2e-public-api.mjs` pauses Redis for a moment, and `e2e-events.mjs` publishes fake `match.*` events. Don't run them while a teammate uses the same stack.
