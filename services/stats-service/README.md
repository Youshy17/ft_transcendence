# stats-service

Statistics of players, teams and tournaments. NestJS 12 + TypeORM, port 3005, prefix `/api/stats`.

It only listens: events come in through RabbitMQ, and the API is read only. There is no route that changes a number. A wrong goal is undone in match-service, and its `match.event_deleted` corrects the statistics.

## Try it

| What | Where |
|---|---|
| Test page (every route) | http://localhost:8080/test/stats.html |
| Health | http://localhost:8080/api/stats/health |
| Queues | http://localhost:15672 → `stats.events`, `stats.events.dead` |

match-service does not publish events yet. This plays a small tournament, checks the answers, and prints ids for the test page:

```bash
docker compose exec -T stats-service node scripts/simulate.mjs
```

It publishes on the shared `ft.events` exchange, so competition-service logs its unknown matches as `dropped`. The simulated tournament stays in the database.

## Routes

All are `GET` and need no token. Names of players come from user-service; rows carry ids.

| Route | Answer |
|---|---|
| `/players/:userId?tournamentId` | `{userId, totals, byTournament}`. Unknown player: zeros, not 404 |
| `/players?tournamentId&teamId&sort&order&page&limit` | `{items, total, page, limit}`. `sort`: `goals`, `assists`, `matchesPlayed`, `yellowCards`, `redCards`. Without a filter: career totals, where `tournamentId`, `teamId` and `teamName` are null |
| `/teams/:teamId` | one team. Unknown team: zeros, with `tournamentId` and `teamName` null, not 404 |
| `/tournaments/:id` | summary with `goalsPerMatch` and `topScorer` (null before the first goal). Unknown tournament: zeros, with `name` and `status` null, not 404 |
| `/tournaments/:id/teams?sort&order` | array of teams. `sort`: `goalsFor`, `goalsAgainst`, `won`, `cleanSheets` |
| `/tournaments/:id/top-scorers?limit` | array: goals, then assists, then fewer matches |
| `/tournaments/:id/top-assists?limit` | array: assists, then goals |
| `/tournaments/:id/discipline?limit` | array: red cards, then yellow cards |

The three top lists leave out players with 0. Players who are equal on every criterion share a `rank` (1, 2, 2, 4). For a tournament with no event yet, the lists are empty (`[]`).

"No statistics yet" is a normal state, before the first match, so it is never an error: Chrome prints every 4xx answer in red in the console.

Errors are `{ statusCode, error, message, details? }`: `invalid_input` (400), and `not_found` (404) for a route that does not exist.

## What counts, and when

| | Counted |
|---|---|
| Goals, own goals, assists, cards | live, as each event arrives |
| Matches played, starts | when the match finishes: starters, and substitutes who came on |
| Team results, team goals, tournament goals | when the match finishes, from the final score |

- A penalty shoot-out is a win for `winnerTeamId` and a loss for the other team. Its goals are not counted.
- An own goal is never a goal of the player.
- A cancelled match adds nothing: its goals and cards are taken away again.

## Events

Queue `stats.events`. Every event needs `eventId` (UUID) and `occurredAt`; ids are UUIDs. Other fields are ignored.

| Event | Fields used |
|---|---|
| `competition.tournament_approved` | tournamentId, name, format |
| `competition.tournament_updated` | tournamentId, name |
| `competition.tournament_started`, `_cancelled` | tournamentId |
| `competition.tournament_completed` | tournamentId, winnerTeamId |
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

- The same `eventId` is applied once.
- While the database is down, messages wait in the queue.
- A message that can't be valid, or still fails after 5 retries, moves to `stats.events.dead` with the reason in the logs. Once the cause is fixed, publish it again on `ft.events` with its original routing key (shown in its `x-death` header).
- Events sent before stats-service ran for the first time are lost. Later matches of those tournaments count, but a name stays `null` until an event carries it.

## Code

| Folder | What it holds |
|---|---|
| `messaging/` | The consumer and the handlers, the only code that writes. `events.ts` checks the messages |
| `ledger/` | Every goal and card that was counted, so that an undo takes away exactly the same |
| `players/`, `teams/`, `tournaments/` | Tables and read routes. `players/leaderboard.ts` is the ranking query |
| `migrations/`, `database/` | The changes of the tables, and the code that runs them at start (see [Database](#database)) |
| `common/` | Errors, validation, request metrics |

Two rules to keep when you change something:

- **Write only in a handler.** It runs in one transaction with the event id, so an event is applied completely or not at all.
- **Change counters with `add(…)`** (`SET goals = goals + 1`), never by reading a value and writing it back.

## Database

Tables change only through migrations, in `src/migrations/`: `synchronize` is off, in development too. At every start, before it listens, stats-service runs the migrations its database has not run yet, each in its own transaction (`src/database/open-database.ts`). The `migrations` table lists those done.

To change an entity:

1. Change the entity. If you deleted or renamed an entity file, restart stats-service first, so `dist/` keeps no old copy.
2. Generate the migration from the difference with the database:

   ```bash
   docker compose exec stats-service npm run migration:generate -- src/migrations/AddShots
   ```

3. Read the new file, add its class at the end of `src/migrations/index.ts`, and restart stats-service.

`npm run migration:create -- src/migrations/Name` makes an empty one, to change data. `npm run migration:revert` undoes the last one.

A database from before migrations (December 2026) has no `migrations` table. At its first start, the migrations run, the first one only recorded since its tables are there. Then `synchronize` runs one last time, for what older code left different. It runs last, so it never adds what a migration adds.

## Tests

They run on an in-memory Postgres (PGlite), built by the same migrations, so no other container is needed:

```bash
docker compose exec -T stats-service npx vitest run
```
