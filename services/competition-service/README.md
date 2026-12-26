# competition-service

Tournaments, teams, brackets and league tables for the platform.
NestJS 12 + TypeORM + Postgres, port 3003, routes under `/api/competitions`.

A team belongs to one tournament. The player who creates it is its leader, and a player is in at most one team per tournament. Matches themselves are played in match-service; this service sends it the fixtures and gets the results back.

## Features

- **Tournaments:** knockout (`single_elimination`) or league (`round_robin`, one or two legs), for men, women or both, with dates, team limits, match length and seeding.
- **Teams:** created inside a tournament, with invites and join requests, then submitted and reviewed.
- **Moderators:** people who run the matches of one tournament.
- **Brackets:** the fixtures are generated at the start. Knockout winners move forward, and league tables are computed from the results.
- **Events:** every change is published on RabbitMQ, and match results are read from it.

### Who does what

The global roles come from the token's `roles` array: `admin`, `player`, `organizer`. Unknown values are ignored. user-service owns the roles; the token carries a copy.

| | Can |
|---|---|
| player | Create teams, invite, join, submit, withdraw |
| organizer | Create tournaments, and run the ones they created: edit, delete a draft, open, close registration, cancel, approve or reject teams, seeds, start, results, moderators. They can also schedule its matches, like a moderator |
| admin | All of that, on every tournament, plus overrides on teams |
| moderator (per tournament, not a token role) | Schedule and run the matches of one tournament |

"Runs it" below means an admin, or the organizer who created the tournament. Another organizer gets 403 `not_tournament_organizer`. Only they can see a draft. An organizer who loses the role can no longer run their tournaments.

### From draft to champion

1. An admin or an organizer creates a tournament (`draft`) and opens it (`registration_open`).
2. Players create teams, invite others or ask to join. The leader submits the team, which locks the roster.
3. Whoever runs the tournament approves or rejects each team, then closes registration (`registration_closed`; it can be opened again).
4. They start it (`in_progress`). This needs no `pending` team and at least `minTeams` approved ones. The bracket is generated once.
5. Results come from match-service. The last one completes the tournament (`completed`) and sets `winnerTeamId`.

A tournament can be cancelled at any point before the end.

### Corrected results

An admin, or the organizer who created the tournament, can correct a finished match in match-service (`POST /api/matches/:id/corrections`): change its goals and cards, its penalties, or award the win to a team (a team disqualified, a result overturned). Moderators can't. match-service then sends `match.result_corrected`, and this service:

| Situation | What happens |
|---|---|
| League | The table changes at once. In a completed league, the champion changes if first place changed |
| Knockout, the next match has not started | The new winner takes the old one's place. If that match was already scheduled, `fixture_teams_changed` tells match-service |
| Knockout, the next match has started | match-service refuses the correction (409 `next_match_started`): correct the later match instead |
| The final of a completed tournament | The champion changes; the tournament stays `completed` |
| Cancelled tournament | Refused |

A league match is won by its `winnerTeamId` when it has one, so an awarded win counts whatever the score; goals still come from the score. The fixture keeps `awarded`, `correctedAt` and `correctionReason`.

**What can still change:** everything while it's a draft. Once registration opens, only the name, description, dates, seeding and `halfDurationMinutes` (409 `field_locked` otherwise). Once it starts, nothing (409 `tournament_locked`).

**Match length:** `halfDurationMinutes` is the length of each half, from 1 to 45 (45 when left out). match-service gets it with every fixture.

### Who may play

`gender` is `men`, `women` or `mixed`, and a new tournament must have it (400 `invalid_input` otherwise). It can change while the tournament is a draft and is locked once registration opens, since teams exist from then on. Tournaments created before this field existed are `mixed`.

It's checked each time a player would join a team: the leader creating it, the players invited with it or later, and a player asking to join. Men's tournaments take male players, women's take female players, and mixed ones anyone. The gender comes from the player profile in user-service, and `teams/gender-rule.ts` decides. A refusal is 422:

- `gender_not_allowed`, for example "This is a women's tournament: only female players can join."
- `gender_required`: in a men's or women's tournament, a player profile with no gender yet. The message says where to set it.

Accepting an invite or a join request doesn't check again: the player was checked when it was sent, and only an admin can change a player's gender.

### Pictures

Team logos and tournament covers can be uploaded as PNG, JPEG or WebP, in a multipart form with one field named `file`. The type is read from the file's first bytes, so the name and Content-Type can't lie, and SVG is refused (it can hold scripts).

| What | Route | Who | Size | When |
|---|---|---|---|---|
| Team logo | `PUT` / `DELETE /teams/:id/logo` | leader, admin | 2 MB | Like changing `logoUrl`: while the team is forming (an admin any time), not in a completed or cancelled tournament |
| Tournament cover | `PUT` / `DELETE /tournaments/:id/cover` | runs it | 4 MB | Any time: it is only a picture |

An upload answers the team or tournament, with `logoUrl` or `coverUrl` set to `/api/competitions/images/<id>`. `DELETE` sets it to `null` (204). A new upload deletes the picture it replaces, and so does a typed `logoUrl` sent with `PATCH`, which still works.

`GET /images/:id` serves a picture to everyone, guests too, since `<img>` tags send no token. Each upload gets a new id, so browsers keep pictures for a year (`immutable`).

The pictures live in the database (`images` table), so backups have them and no volume is needed. Deleting a tournament deletes its pictures, and disbanding a team deletes its logo.

Errors: 400 `image_missing` (no file, or another field name), 413 `image_too_large` (`details.maxBytes`), 415 `image_type_not_allowed`. Caddy takes at most 5 MB per request.

## Setup

competition-service runs with the rest of the stack:

```bash
docker compose up -d
```

In development the container runs `nest start --watch` on the mounted `src/`, so a saved file restarts the service. At each start it runs the pending database migrations (see [Database](#database)).

| What | Where |
|---|---|
| Health | https://localhost:8443/api/competitions/health |

Make test tokens (any roles, comma-separated):

```bash
node services/user-service/scripts/fake-token.cjs admin
node services/user-service/scripts/fake-token.cjs player,organizer
```

A player needs a player profile in user-service before creating or joining a team.

## Environment variables

| Name | Default | Used for |
|---|---|---|
| `DATABASE_URL` | none | Postgres connection. The database role's `search_path` puts the tables in the `competition` schema |
| `RABBITMQ_URL` | none | RabbitMQ connection. Without it the service runs, but publishes and reads no events |
| `USER_SERVICE_URL` | `http://user-service:3002` | user-service on the Docker network |
| `USER_SERVICE_PREFIX` | `/api/users` | Prefix of user-service's public routes |
| `JWT_PUBLIC_KEY_PATH` | `keys/public.pem` | Public key that checks auth-service's RS256 tokens |
| `NODE_ENV` | none | With `production`, `POST /fixtures/:id/result` is refused: results then only come from match-service |
| `PORT` | `3003` | HTTP port |
| `ROUTE_PREFIX` | `/api/competitions` | Prefix of the public routes |
| `SERVICE_NAME` | `competition-service` | Name shown by `/health` and `/ping` |

`docker-compose.yml` sets all of them except `USER_SERVICE_PREFIX`. It also sets `JWT_ALGORITHM`, which this service doesn't read: tokens are always RS256.

## API

Every route below is under `/api/competitions`. "Logged in" means a valid token.

**Tournaments**

| Method | Route | Who | What it does |
|---|---|---|---|
| POST | `/tournaments` | admin, organizer | Creates a draft |
| GET | `/tournaments` | everyone | Lists tournaments: `status`, `format`, `gender`, `search`, `sort` (`startDate`, `createdAt`, `name`), `order`, `page`, `limit` |
| GET | `/tournaments/moderated` | any logged-in user | The tournaments the caller is on the moderator list of, with the same options and answer as `/tournaments`. Drafts are left out |
| GET | `/tournaments/:id` | everyone | One tournament, with its team counts |
| PATCH | `/tournaments/:id` | runs it | Edits it (see "What can still change") |
| DELETE | `/tournaments/:id` | runs it | Deletes a draft; 204. Later ones are cancelled instead |
| PUT | `/tournaments/:id/cover` | runs it | Uploads its cover (see [Pictures](#pictures)) |
| DELETE | `/tournaments/:id/cover` | runs it | Removes it; 204 |
| POST | `/tournaments/:id/open` | runs it | Opens registration, from a draft or from `registration_closed` |
| POST | `/tournaments/:id/close-registration` | runs it | Closes registration |
| POST | `/tournaments/:id/cancel` | runs it | Cancels it, with its unfinished matches and open requests |
| PATCH | `/tournaments/:id/seeds` | runs it | Sets every seed: `{ "seeds": [{ "teamId", "seed" }] }`; 1 is the strongest |
| POST | `/tournaments/:id/start` | runs it | Starts it and generates the bracket |
| GET | `/tournaments/:id/bracket` | everyone | Every round; empty rounds before the start |
| GET | `/tournaments/:id/fixtures` | everyone | The matches: `round`, `status` |
| GET | `/tournaments/:id/standings` | everyone | The league table (leagues only) |

**Moderators**

| Method | Route | Who | What it does |
|---|---|---|---|
| GET | `/tournaments/:tournamentId/moderators` | runs it | Lists them |
| POST | `/tournaments/:tournamentId/moderators` | runs it | Adds one: `{ "userId" }`. A moderator can't play in that tournament |
| DELETE | `/tournaments/:tournamentId/moderators/:userId` | runs it | Removes one; 204 |
| GET | `/tournaments/:tournamentId/moderators/me` | any logged-in user | `{ "isModerator" }`: is the caller on the moderator list? The creator and admins are not counted. 404 for a tournament the caller can't see |

**Fixtures**

| Method | Route | Who | What it does |
|---|---|---|---|
| GET | `/fixtures/:id` | everyone | One match |
| PATCH | `/fixtures/:id/schedule` | a moderator, or whoever runs it | Sets the date of a match of a started tournament: `{ "scheduledAt" }`, in the future |
| POST | `/fixtures/:id/result` | runs it, development only | Enters a result by hand: `{ "homeScore", "awayScore", "winnerTeamId"? }` |

A fixture answer also has `awarded`, `correctedAt` and `correctionReason`, set when its match was corrected.

**Teams**

| Method | Route | Who | What it does |
|---|---|---|---|
| POST | `/tournaments/:tournamentId/teams` | logged in, with a player profile | Creates a team and makes you its leader: `{ "name", "shortName"?, "logoUrl"?, "inviteUserIds"? }` |
| GET | `/tournaments/:tournamentId/teams` | everyone | Lists its teams: `status`, `hasSpace=true` (teams you can still join), `search`, `page`, `limit` |
| GET | `/teams/mine` | logged in | Every team you're in, across tournaments |
| GET | `/teams/:id` | everyone | One team with its members. The rejection reason is only shown to its members and whoever runs the tournament |
| PATCH | `/teams/:id` | leader, admin | Edits it. `null` clears `shortName`, `logoUrl` or `captainId` |
| PUT | `/teams/:id/logo` | leader, admin | Uploads its logo (see [Pictures](#pictures)) |
| DELETE | `/teams/:id/logo` | leader, admin | Removes it; 204 |
| DELETE | `/teams/:id` | leader, admin | Disbands it, until the tournament starts; 204 |
| POST | `/teams/:id/submit` | leader | Sends it for review and locks the roster |
| POST | `/teams/:id/withdraw` | leader | Back to `forming`, before the start |
| POST | `/teams/:id/approve` | runs it | Registers the team |
| POST | `/teams/:id/reject` | runs it | Refuses it: `{ "reason"? }`. The leader can fix it and submit again |
| DELETE | `/teams/:id/members/:userId` | leader, admin, or the member themselves | Removes a member, or leaves; 204 |

**Invites and join requests**

| Method | Route | Who | What it does |
|---|---|---|---|
| POST | `/teams/:id/invites` | leader | Invites a player: `{ "userId", "message"? }` |
| POST | `/teams/:id/join-requests` | logged in, with a player profile | Asks to join: `{ "message"? }` |
| GET | `/teams/:id/requests` | leader, admin | The team's requests: `status`, `type` (`invite` or `join`) |
| GET | `/requests/mine` | logged in | Invites you received and join requests you sent |
| POST | `/requests/:id/accept` | the invited player, or the leader for a join request | Accepts it |
| POST | `/requests/:id/reject` | same | Rejects it |
| POST | `/requests/:id/cancel` | the leader for an invite, the player for a join request | Cancels it |

**Service routes:** `GET /health` (Postgres and RabbitMQ status, 503 when one is down), `GET /ping`, and `GET /metrics` for Prometheus (at the root, not under the prefix).

## Errors

Every error is `{ statusCode, error, message, details? }`. Programs should read `error`, which never changes. For example:

```json
{ "statusCode": 422, "error": "roster_too_small", "message": "…", "details": { "required": 5, "actual": 3 } }
```

An invalid body or query answers 400 `invalid_input`, with the problem of each field in `details.fields`.

## Other services

**Internal routes.** They have no token and sit outside `/api`, so Caddy doesn't expose them and only containers on the Docker network can call them.

| Route | Answer | Called by |
|---|---|---|
| `GET /internal/teams/:id` | id, name, tournamentId, leaderId, status, isActive | nobody today |
| `GET /internal/teams/:id/members` | teamId, tournamentId, playerIds (leader first) | match-service, for lineups |
| `GET /internal/tournaments/:id/moderators/:userId` | `{ isModerator, isOrganizer }`: `isModerator` for a moderator or the person who created the tournament, `isOrganizer` for that person only. The caller checks admins and the organizer role from its own token | match-service |
| `GET /internal/fixtures/:id` | teams, round, date, status, knockout, halfDurationMinutes, nextFixtureId, tournamentStatus | match-service, to rebuild a lost match and before a correction |

**Calls to user-service**, on the Docker network (never through Caddy):

- `GET /internal/players/:userId`, when a player creates a team, is invited or asks to join. It gives the gender checked by `gender-rule.ts`.
- `GET /api/users/:id`, before adding a moderator.

If user-service is down or answers oddly, those routes answer 503 `dependency_unavailable`.

**Events published** on the `ft.events` topic exchange. Each one has `eventId`, `v`, `occurredAt`, `actorId` and `notify` (the users to tell), plus `tournamentId` and, for team events, `teamId`. The list is in `src/messaging/events.service.ts`.

| Event | Sent when | Other data |
|---|---|---|
| `competition.tournament_created` | a tournament is created | name |
| `competition.tournament_updated` | its settings, seeds or status change | name, fields[] |
| `competition.tournament_deleted` | a draft is deleted | name |
| `competition.tournament_approved` | registration opens for the first time | name, format, startDate, endDate, registrationDeadline |
| `competition.tournament_started` | the bracket is generated | |
| `competition.tournament_completed` | the last result arrives | winnerTeamId |
| `competition.tournament_cancelled` | it is cancelled | |
| `competition.team_created` | a team is created | name, leaderId |
| `competition.team_updated` | a team is edited | name, leaderId, captainId |
| `competition.team_deleted` | a team is disbanded | |
| `competition.team_member_joined` | a request is accepted | userId |
| `competition.team_member_left` | a member leaves or is removed | userId, removedById (null when they left) |
| `competition.team_request_created` | an invite or join request is sent | requestId, type, userId |
| `competition.team_request_answered` | it is accepted, rejected or cancelled | requestId, type, status |
| `competition.team_submitted` | the leader submits | leaderId |
| `competition.team_registered` | a team is approved | name, players[] |
| `competition.team_rejected` | a team is rejected | leaderId, reason |
| `competition.team_withdrawn` | a team withdraws, or an approved team is rejected | |
| `competition.moderator_assigned`, `_removed` | a moderator is added or removed | userId |
| `competition.fixture_ready` | both teams of a match are known | fixtureId, round, homeTeamId, awayTeamId, scheduledAt, knockout, halfDurationMinutes |
| `competition.fixture_scheduled` | a match gets a date | fixtureId, scheduledAt |
| `competition.fixture_teams_changed` | a corrected result changes a team of a scheduled knockout match | the fields of `fixture_ready`, removedTeamId, addedTeamId |
| `competition.tournament_winner_changed` | a corrected result changes the champion of a completed tournament | winnerTeamId, previousWinnerTeamId, reason |

match-service creates its match from `competition.fixture_ready`, with **id = `fixtureId`**, and also reads `fixture_scheduled`, `fixture_teams_changed` and `tournament_cancelled`. stats-service reads the tournament and team events, and notification-service turns most of them into notifications.

**Events consumed**, on the queue `competition.match_events`:

| Event | Fields used | Effect |
|---|---|---|
| `match.started` | eventId, matchId | the fixture becomes `live` |
| `match.finished` | eventId, matchId, homeScore, awayScore, winnerTeamId, decidedBy | saves the result and moves the winner on, or completes the tournament |
| `match.result_corrected` | eventId, matchId, teams, homeScore, awayScore, winnerTeamId, decidedBy, awarded, reason, correctedAt | replaces the result (see [Corrected results](#corrected-results)) |

- A knockout match that ends level must have a `winnerTeamId`.
- The same `eventId` is applied only once.
- A message that can never be valid is logged as `dropped` and removed. While the database is down, messages wait.

**If a dependency is down**

| Down | What happens |
|---|---|
| Postgres | `/health` answers 503 and requests fail |
| RabbitMQ | Requests still work, but events from that time are lost (logged as `not published`). match-service can still read a fixture through `/internal/fixtures/:id` |
| user-service | Creating a team, inviting, joining and adding a moderator answer 503 |

## Database

Tables change only through migrations, in `src/migrations/`. `synchronize` is off, in development too. At each start, before answering, competition-service runs the migrations its database hasn't run yet, each in its own transaction (`src/database/open-database.ts`). The `migrations` table lists the ones done.

To change an entity:

1. Change the entity. If you deleted or renamed an entity file, or added a new folder (the watch mode doesn't see one), restart competition-service first, so `dist/` matches `src/`.
2. Generate the migration from the difference with the database:

   ```bash
   docker compose exec competition-service npm run migration:generate -- src/migrations/AddVenue
   ```

3. Read the new file, add its class at the end of `src/migrations/index.ts`, and restart competition-service.

`npm run migration:create -- src/migrations/Name` makes an empty one, for data changes. `npm run migration:revert` undoes the last one.

A database from before migrations has no `migrations` table. On its first start the migrations run too (the first one is only recorded, since its tables already exist, and `DropApiKeys` removes the old public API's table), then `synchronize` runs one last time for whatever older code left different.

## Code

| Folder | What it holds |
|---|---|
| `tournaments/` | Settings and status. `tournament-rules.ts` lists every allowed status change |
| `teams/` | Teams, members, invites and join requests. `gender-rule.ts` decides who may join, by gender |
| `moderators/` | Who may schedule and run the matches of a tournament |
| `images/` | Uploaded team logos and tournament covers, and the route that serves them |
| `brackets/` | Start, fixtures, results, standings. `generators/` and `standings.ts` are pure functions |
| `messaging/` | RabbitMQ: `events.service.ts` publishes after the commit, `consumers/` reads match events |
| `internal/` | Routes for other services |
| `integrations/` | HTTP calls to user-service |
| `migrations/`, `database/` | Table changes, and the code that runs them at startup |
| `auth/`, `common/` | Token check, roles, errors, validation |

Two rules when you change something:

- **Write inside `TournamentsService.locked(id, (m, t, emit) => …)`.** It locks the tournament row, so two requests can't both take the last place. Never call another service inside it.
- **Publish with `emit(…)`, not with `RabbitService`.** Events then leave only after the commit.

## Tests

Unit tests (generators, standings, result rules):

```bash
docker compose exec -T competition-service npx vitest run
```

End to end, with the stack running. One script per area: `platform`, `teams`, `moderators`, `organizers`, `brackets`, `events`, `gender`, `corrections`, `images`.

```bash
node services/competition-service/scripts/e2e-teams.mjs
```

Some of them touch other containers: `teams` pauses user-service for a moment, `events` publishes fake `match.*` events, and `gender` clears the gender of one test player in the database, to play a profile from before it existed. `corrections` plays real matches in match-service, then checks competition-service and stats-service after each correction.
