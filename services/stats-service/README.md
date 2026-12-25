# stats-service

Statistics of players, teams and tournaments for the platform.
NestJS 12 + TypeORM + Postgres, port 3005, routes under `/api/stats`.

It only listens. Events come in through RabbitMQ, and the API is read-only: no route changes a number. A wrong goal is undone in match-service, and its `match.event_deleted` corrects the statistics.

## Features

- **Player statistics:** goals, assists, own goals, cards, matches played and starts, per tournament and over a career.
- **Leaderboards:** top scorers, top assists and discipline per tournament, and boards across tournaments or teams.
- **Team and tournament totals:** results, goals for and against, clean sheets, goals per match and the top scorer.
- **Safe counting:** every event is applied once, in one transaction, and every goal and card is kept in a ledger so an undo takes away exactly what was added.

### What counts, and when

| | Counted |
|---|---|
| Goals, own goals, assists, cards | live, as each event arrives |
| Matches played, starts | when the match finishes: starters, and substitutes who came on |
| Team results, team goals, tournament goals | when the match finishes, from the final score |

- A penalty shoot-out is a win for `winnerTeamId` and a loss for the other team. Its goals aren't counted.
- An own goal never counts as a goal for the player.
- A cancelled match adds nothing: its goals and cards are taken away again.
- The winner decides a result when there is one, so a win awarded after the match counts whatever the score.

### Corrected matches

A finished match can be corrected in match-service. Each goal or card it removes or adds comes as `match.event_deleted`, `match.goal_scored` or `match.card_given`, and is counted like during the match. When the result changes, `match.result_corrected` takes away the result the match added (saved in `match_results`) and adds the new one: wins, draws, losses, goals for and against, clean sheets and tournament goals. Matches played and starts don't change. A new champion comes with `competition.tournament_winner_changed`.

## Setup

stats-service runs with the rest of the stack:

```bash
docker compose up -d
```

In development the container runs `nest start --watch` on the mounted `src/`, so a saved file restarts the service. At each start it runs the pending database migrations (see [Database](#database)).

| What | Where |
|---|---|
| Test page (every route) | https://localhost:8443/test/stats.html |
| Health | https://localhost:8443/api/stats/health |
| Queues | http://localhost:15672, then `stats.events` and `stats.events.dead` |

To try it without playing real matches, this script plays a small tournament by publishing events, checks the answers, and prints ids for the test page:

```bash
docker compose exec -T stats-service node scripts/simulate.mjs
```

It publishes on the shared `ft.events` exchange, so competition-service logs its unknown matches as `dropped`. The simulated tournament stays in the database.

## Environment variables

| Name | Default | Used for |
|---|---|---|
| `DATABASE_URL` | none | Postgres connection. The database role's `search_path` puts the tables in the `stats` schema |
| `RABBITMQ_URL` | none | RabbitMQ connection. Without it the service runs but receives no events, so nothing is counted |
| `PORT` | `3005` | HTTP port |
| `ROUTE_PREFIX` | `/api/stats` | Prefix of the public routes |
| `SERVICE_NAME` | `stats-service` | Name shown by `/health` and `/ping` |

`docker-compose.yml` sets them all. It also sets `JWT_PUBLIC_KEY_PATH` and `JWT_ALGORITHM`, which this service doesn't read, since its routes need no token.

## API

All routes are `GET`, under `/api/stats`, and need no token. Rows carry ids; names of players come from user-service.

| Route | Answer |
|---|---|
| `/players/:userId?tournamentId` | `{userId, totals, byTournament}`. An unknown player gets zeros, not 404 |
| `/players?tournamentId&teamId&sort&order&page&limit` | `{items, total, page, limit}`. `sort`: `goals`, `assists`, `matchesPlayed`, `yellowCards`, `redCards`. Without a filter these are career totals, where `tournamentId`, `teamId` and `teamName` are null |
| `/teams/:teamId` | One team. An unknown team gets zeros, with `tournamentId` and `teamName` null, not 404 |
| `/tournaments/:id` | Summary with `goalsPerMatch` and `topScorer` (null before the first goal). An unknown tournament gets zeros, with `name` and `status` null, not 404 |
| `/tournaments/:id/teams?sort&order` | Array of teams. `sort`: `goalsFor`, `goalsAgainst`, `won`, `cleanSheets` |
| `/tournaments/:id/top-scorers?limit` | Array: goals, then assists, then fewer matches |
| `/tournaments/:id/top-assists?limit` | Array: assists, then goals |
| `/tournaments/:id/discipline?limit` | Array: red cards, then yellow cards |

`limit` is 10 by default for the top lists and 20 for `/players`, and at most 50. The three top lists leave out players with 0. Players equal on every criterion share a `rank` (1, 2, 2, 4). For a tournament with no events yet, the lists are empty (`[]`).

"No statistics yet" is a normal state before the first match, so it's never an error. Chrome logs every 4xx answer in red in the console.

**Service routes:** `GET /health` (Postgres and RabbitMQ status, 503 when one is down), `GET /ping`, and `GET /metrics` for Prometheus (at the root, not under the prefix).

## Errors

Errors are `{ statusCode, error, message, details? }`: 400 `invalid_input` for a bad query (with the problem of each field in `details.fields`), and 404 `not_found` for a route that doesn't exist.

## Other services

stats-service calls no other service, and no service calls it: only the frontend reads its routes.

**Events consumed** on the queue `stats.events`, bound to the `ft.events` exchange. Every event needs `eventId` (a UUID) and `occurredAt`; ids are UUIDs, and other fields are ignored. The `competition.*` events come from competition-service, the `match.*` ones from match-service.

| Event | Fields used |
|---|---|
| `competition.tournament_approved` | tournamentId, name, format |
| `competition.tournament_updated` | tournamentId, name |
| `competition.tournament_started`, `_cancelled` | tournamentId |
| `competition.tournament_completed` | tournamentId, winnerTeamId |
| `competition.tournament_winner_changed` | tournamentId, winnerTeamId |
| `competition.team_registered` | tournamentId, teamId, name, players[] |
| `competition.team_updated` | teamId, name |
| `competition.team_withdrawn`, `_deleted` | teamId |
| `match.started` | matchId, tournamentId, homeTeamId, awayTeamId, lineups `{home: {starters[]}, away: {starters[]}}` |
| `match.goal_scored` | matchId, tournamentId, matchEventId, teamId (who gets the goal), playerId, assistPlayerId?, ownGoal |
| `match.card_given` | matchId, tournamentId, matchEventId, teamId, playerId, card (`yellow`, `red`) |
| `match.substitution` | matchId, tournamentId, matchEventId, teamId, playerInId |
| `match.event_deleted` | matchId, tournamentId, matchEventId, type (`goal`, `card`, `substitution`) |
| `match.finished` | matchId, tournamentId, homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId? |
| `match.cancelled` | matchId, tournamentId |
| `match.result_corrected` | matchId, tournamentId, homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId?, previous {homeScore, awayScore, winnerTeamId} |

- The same `eventId` is applied only once.
- A match finished before `match_results` existed is corrected from the `previous` result in the message.
- While the database is down, messages wait in the queue.
- A message that can never be valid, or still fails after 5 retries, moves to `stats.events.dead`, with the reason in the logs. Once the cause is fixed, publish it again on `ft.events` with its original routing key (shown in its `x-death` header).
- Events sent before stats-service first ran are lost. Later matches of those tournaments still count, but a name stays `null` until an event carries it.

**Events published:** none.

**If a dependency is down**

| Down | What happens |
|---|---|
| Postgres | `/health` answers 503, reads fail, and events wait in the queue |
| RabbitMQ | Reads still work, but nothing new is counted until it's back |

## Database

Tables change only through migrations, in `src/migrations/`. `synchronize` is off, in development too. At each start, before it listens, stats-service runs the migrations its database hasn't run yet, each in its own transaction (`src/database/open-database.ts`). The `migrations` table lists the ones done.

To change an entity:

1. Change the entity. If you deleted or renamed an entity file, restart stats-service first, so `dist/` keeps no old copy.
2. Generate the migration from the difference with the database:

   ```bash
   docker compose exec stats-service npm run migration:generate -- src/migrations/AddShots
   ```

3. Read the new file, add its class at the end of `src/migrations/index.ts`, and restart stats-service.

`npm run migration:create -- src/migrations/Name` makes an empty one, for data changes. `npm run migration:revert` undoes the last one.

A database from before migrations has no `migrations` table. On its first start the migrations run too (the first one is only recorded, since its tables already exist), then `synchronize` runs one last time for whatever older code left different.

## Code

| Folder | What it holds |
|---|---|
| `messaging/` | The consumer and its handlers, the only code that writes. `events.ts` checks the messages |
| `ledger/` | Every goal and card that was counted, and the result of each finished match, so an undo or a correction takes away exactly the same |
| `players/`, `teams/`, `tournaments/` | Tables and read routes. `players/leaderboard.ts` is the ranking query |
| `migrations/`, `database/` | Table changes, and the code that runs them at startup |
| `common/` | Errors, validation, request metrics |

Two rules when you change something:

- **Write only in a handler.** It runs in one transaction with the event id, so an event is applied completely or not at all.
- **Change counters with `add(…)`** (`SET goals = goals + 1`), never by reading a value and writing it back.

## Tests

They run on an in-memory Postgres (PGlite), built by the same migrations, so no other container is needed:

```bash
docker compose exec -T stats-service npx vitest run
```
