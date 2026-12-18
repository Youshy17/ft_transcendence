# ft_transcendence — Team Guide

Football tournament platform. **Front end: React (Vite). Back end: Express and NestJS services.** Everything runs in Docker.

## Contents

1. [Quick start](#1-quick-start)
2. [Daily commands](#2-daily-commands)
3. [Who works where](#3-who-works-where)
4. [Back end (Express and NestJS)](#4-back-end-express-and-nestjs) — includes [4.13 Authentication (JWT)](#413-authentication-jwt-rs256)
5. [Front end (React + Vite)](#5-front-end-react--vite)
6. [Git workflow](#6-git-workflow)
7. [Debug cookbook](#7-debug-cookbook)
8. [Troubleshooting](#8-troubleshooting)
9. [Appendix A — How a service container works (DevOps)](#appendix-a--how-a-service-container-works-devops)
10. [Appendix B — Creating the Nest template (DevOps, once)](#appendix-b--creating-the-nest-template-devops-once)

---

## 1. Quick start

```bash
git clone <repo> && cd ft_transcendence
make init          # creates your private .env (random passwords) and the JWT key pair
make up            # starts everything (first start: several minutes, each service runs npm install once)
make test          # must end with "0 failed"
```

| URL | What |
|---|---|
| https://localhost:8443 | The website (React). Placeholder page until the React project exists |
| https://localhost:8443/test/ | Plain HTML test pages for the API (no design) |
| https://localhost:8443/api/auth/ping | Example API call |
| http://localhost:15672 | RabbitMQ admin (login in `.env`) |
| `localhost:5432` | PostgreSQL (DBeaver, psql) |

The browser warns about the certificate the first time: **Advanced → Proceed**. To remove the warning for good, run `make ca-cert` and import `caddy-root-ca.crt` in your browser as a trusted authority (Chrome: Settings → Privacy and security → Security → Manage certificates → Authorities → Import; Firefox: Settings → Privacy & Security → Certificates → View Certificates → Authorities → Import). Do it again after `make fclean` or `make reset`, which delete Caddy's authority. Use `https://localhost:8443`, not `127.0.0.1` (the certificate is made for a name, not an IP address).

**Ports:** the defaults are 8080 (HTTP) and 8443 (HTTPS), set in `.env` (`HTTP_PORT`, `HTTPS_PORT`). They work with rootless Docker, which cannot use ports below 1024.

**Stack**

| Part | Version |
|---|---|
| Node.js in every container | 24 (`node:24-alpine`) |
| NestJS services | NestJS 12, TypeScript 6, ESM (`module: nodenext`) |
| Express services | Express 4 (JavaScript or TypeScript) |
| Front end | React + Vite (`react-ts` template) |
| Data | PostgreSQL 16, Redis 7, RabbitMQ 3.13 |

Node.js is **not** needed on your own machine. If you do run it locally for tooling, use 22.12 or newer (22.22.3+ to scaffold a project with `nest new`).

**Generated files (created by `make init`, never committed):**

| File / folder | What it is |
|---|---|
| `.env` | Your private settings and random passwords |
| `caddy_data` volume | HTTPS certificates, made by Caddy's own local authority (`make ca-cert` exports its root) |
| `infra/keys/` | JWT key pair (`jwt_private.pem`, `jwt_public.pem`), see [4.13](#413-authentication-jwt-rs256) |

**Containers (11):** `caddy`, `frontend`, `auth-service`, `user-service`, `competition-service`, `match-service`, `stats-service`, `chat-service`, `postgres`, `redis`, `rabbitmq`, all on one Docker network, `ft-net`. Only Caddy (and a few admin ports on `127.0.0.1`) are reachable from your computer.

## 2. Daily commands

| Command | What it does |
|---|---|
| `make up` | Start everything (also after a reboot) |
| `make down` | Stop everything. **Data is kept** |
| `make ps` | Containers and their health |
| `make logs s=match-service` | Follow one service's logs (`make logs` = all) |
| `make restart s=match-service` | Restart one service |
| `make psql` | SQL shell (superuser) |
| `make redis-cli` | Redis shell |
| `make test` | Check that the platform works |
| `make build s=<service>` | Rebuild an image (rarely needed: only if `infra/` changes) |
| `make reset` | ⚠️ Deletes **all data** and starts fresh |

## 3. Who works where

| Role | Works in | Does not touch |
|---|---|---|
| Back end | `services/<service>/` (whole folder) and `tests-ui/<service>.html` | `infra/`, `docker-compose.yml` |
| Front end | `frontend/` | everything else |
| DevOps | `infra/`, `docker-compose.yml`, `Makefile`, `scripts/` | |

---

## 4. Back end (Express and NestJS)

### 4.1 Express or Nest: how it works

Every service can be **either**. All six containers run the same startup script, which looks at the service folder:

| If the folder contains | The container runs | Reload on save |
|---|---|---|
| `nest-cli.json` | `npm run start:dev` (NestJS) | Nest recompiles and restarts |
| no `nest-cli.json` | `npm run dev` (Express) | nodemon restarts |

Nothing else has to be configured: the same Dockerfile and compose entry serve both. **Save a file in your service folder and it restarts by itself.**

| | Express service | Nest service |
|---|---|---|
| Language | JavaScript or TypeScript | TypeScript, ESM |
| Start here | `src/routes/index.js` | a controller in `src/` (e.g. `src/teams/teams.controller.ts`) |
| Platform code (rarely edited) | `src/index.js`, `src/lib/*` | `src/main.ts` |

```
Express service                       Nest service
├── package.json                      ├── package.json
└── src/                              ├── nest-cli.json         ← makes it a Nest service
    ├── index.js     (platform)       ├── tsconfig*.json
    ├── lib/         (db, redis...)   └── src/
    └── routes/index.js  ← YOU            ├── main.ts           (platform: prefix, /health, /metrics)
                                          ├── app.module.ts     (lists your modules)
                                          └── teams/            ← YOU (controller, service, module)
```

**Nest services are ESM** (`"type": "module"` in `package.json`, `module: nodenext` in `tsconfig.json`):
- Relative imports end in `.js`, even though the file is `.ts`: `import { TeamsService } from './teams.service.js'`.
- `tsconfig.json` needs `"rootDir": "./src"` (so the build lands in `dist/main.js`) and `"types": ["node"]`.
- Libraries import normally: `import pg from 'pg'` or `import { Pool } from 'pg'` both work.

### 4.2 URLs and the service contract

Every service owns one **prefix**. All its routes must live under it:

| Service | Prefix | Port | Other services call it at |
|---|---|---|---|
| auth-service | `/api/auth` | 3001 | `http://auth-service:3001` |
| user-service | `/api/users` | 3002 | `http://user-service:3002` |
| competition-service | `/api/competitions` | 3003 | `http://competition-service:3003` |
| match-service | `/api/matches` | 3004 | `http://match-service:3004` |
| stats-service | `/api/stats` | 3005 | `http://stats-service:3005` |
| chat-service | `/api/chat` | 3006 | `http://chat-service:3006` |

Caddy forwards the URL **unchanged**: `POST /api/auth/login` reaches auth-service as `/api/auth/login`.

Whatever the framework, a service must provide:

| Requirement | Why |
|---|---|
| Listen on `PORT` (env) on `0.0.0.0` | Caddy / Docker |
| Routes under `ROUTE_PREFIX` (env) | Caddy routing |
| `GET /health` and `GET <prefix>/health` → `200` JSON with a `checks` object, `503` if a dependency is down | Docker healthcheck, `make test`, test pages |
| `GET <prefix>/ping` → `{"pong":true,"service":"<SERVICE_NAME>"}` | `make test` |
| `GET /metrics` (Prometheus format) | monitoring, later |
| Settings only from environment variables | compose |
| JSON logs on stdout | log tools, later |

The Express template and the Nest template already do all of this. **Don't delete those parts.** `make test` expects `redis` in the `checks` of auth-service's `/health` and `rabbitmq` in stats-service's.

### 4.3 Writing an endpoint

**Express** (`src/routes/index.js`). Routes are relative: the prefix is added for you.
```js
router.post('/teams', async (req, res, next) => {
  try {
    const { name } = req.body || {};
    if (!name) return res.status(400).json({ error: 'missing_name' });
    const { rows } = await pool.query('INSERT INTO teams (name) VALUES ($1) RETURNING *', [name]);
    return res.status(201).json(rows[0]);          // POST /api/competitions/teams
  } catch (err) {
    return next(err);                              // Express 4 needs this in async handlers
  }
});
```

**Nest** (feature folder `src/teams/`). **Don't put the prefix in `@Controller()`**: `main.ts` adds it.
```ts
// teams.controller.ts
import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { TeamsService } from './teams.service.js';

@Controller('teams')                               // -> /api/competitions/teams
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  list() { return this.teams.findAll(); }

  @Post()                                          // answers 201 by default
  create(@Body() body: { name?: string }) {
    if (!body?.name) throw new BadRequestException({ error: 'missing_name' });
    return this.teams.create(body.name);
  }
}
```
```ts
// teams.service.ts
import { Injectable, OnModuleInit } from '@nestjs/common';
import { pool } from '../db.js';

@Injectable()
export class TeamsService implements OnModuleInit {
  async onModuleInit() {                           // runs once at startup
    await pool.query('CREATE TABLE IF NOT EXISTS teams (id SERIAL PRIMARY KEY, name TEXT NOT NULL)');
  }
  async create(name: string) {
    const { rows } = await pool.query('INSERT INTO teams (name) VALUES ($1) RETURNING *', [name]);
    return rows[0];
  }
  async findAll() {
    const { rows } = await pool.query('SELECT * FROM teams ORDER BY id');
    return rows;
  }
}
```
```ts
// teams.module.ts
import { Module } from '@nestjs/common';
import { TeamsController } from './teams.controller.js';
import { TeamsService } from './teams.service.js';

@Module({ controllers: [TeamsController], providers: [TeamsService] })
export class TeamsModule {}
```
```ts
// src/db.ts  (shared connection pool)
import { Pool } from 'pg';
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
```
Then add `TeamsModule` to `imports: [...]` in `src/app.module.ts`.

### 4.4 Settings your container receives

| Variable | Meaning |
|---|---|
| `SERVICE_NAME`, `PORT`, `ROUTE_PREFIX` | identity |
| `DATABASE_URL` | Postgres connection **with your own user** |
| `REDIS_URL` | only auth, match, chat |
| `RABBITMQ_URL` | only competition, match, stats |
| `JWT_ALGORITHM` | `RS256` |
| `JWT_PUBLIC_KEY_PATH` | file with the public key, in **every** service (verify tokens) |
| `JWT_PRIVATE_KEY_PATH` | file with the private key, in **auth-service only** (sign tokens) |
| `JWT_EXPIRES_IN` | token lifetime (default `15m`) |
| `AUTH_SERVICE_URL`, `USER_SERVICE_URL`, … | addresses of the other services |

Read them with `process.env.NAME`. Details on the JWT ones in [4.13](#413-authentication-jwt-rs256). Never write URLs or passwords in code. **New setting?** Add it to `.env.example` **and** to the service's `environment:` in `docker-compose.yml`, then `make up`.

### 4.5 Database (PostgreSQL)

- **Inside Docker the host is `postgres`, never `localhost`.** `DATABASE_URL` already has it.
- You own **one schema**. `CREATE TABLE teams (...)` lands in your schema automatically.
- You **cannot** read other services' tables (`permission denied`). Use their API or events.
- Always use placeholders (`$1`, `$2`), never string concatenation (SQL injection).
- Duplicate key error: `err.code === '23505'` → answer `409`.
- Use migrations (`node-pg-migrate`) as soon as a table needs changing.

Express: `const { pool } = require('../lib/db');` then `await pool.query(sql, [values])` → `rows`.
Nest: `import { pool } from '../db.js'` (file shown in 4.3), same `pool.query`.

Look at the data:
```bash
make psql        # then:  SELECT * FROM competition.teams;     (schema = your service's schema)
```
Schemas: `auth`, `users`, `competition`, `matches`, `stats`, `chat`. GUI: `localhost:5432`, db `transcendence`, user = your role (`matches_svc`…), password in `.env` (e.g. `MATCHES_DB_PASSWORD`).

### 4.6 Redis

Prefix every key with your service name.
```js
// Express (auth, match, chat)
const redis = require('../lib/redis').client;
await redis.set(`auth:session:${userId}`, token, 'EX', 900);     // expires in 900 s
```
```ts
// Nest:  npm install ioredis   (inside the service)
import Redis from 'ioredis';
const redis = new Redis(process.env.REDIS_URL);
```
Suggested keys: `auth:session:<userId>`, `presence:<userId>` (60 s expiry), `ws:chat:<roomId>` (pub/sub channel).

### 4.7 RabbitMQ (events)

One exchange for everybody: `ft.events`. Routing key = `<domain>.<event>`.

| Routing key | Published by | Consumed by |
|---|---|---|
| `competition.tournament_approved`, `_updated`, `_started`, `_completed`, `_cancelled` | competition | stats |
| `competition.team_registered`, `_updated`, `_withdrawn`, `_deleted` | competition | stats |
| `match.started`, `match.finished` | match | stats, competition |
| `match.goal_scored`, `match.card_given`, `match.substitution` | match | stats |
| `match.event_deleted`, `match.cancelled` | match | stats |

The fields stats-service needs in each event are in `services/stats-service/README.md`.

**Express** (helpers in `lib/rabbit.js`):
```js
const rabbit = require('../lib/rabbit');
rabbit.publish('match.goal_scored', { v: 1, matchId, teamId, playerId, minute });   // publish
```
```js
// consume (e.g. stats-service)
(async () => {
  await rabbit.ready;
  const ch = rabbit.getChannel();
  await ch.assertQueue('stats.match_events', { durable: true });      // my mailbox
  await ch.bindQueue('stats.match_events', rabbit.EXCHANGE, 'match.*');
  ch.consume('stats.match_events', (msg) => {
    if (!msg) return;
    try { const evt = JSON.parse(msg.content.toString()); /* update stats */ ch.ack(msg); }
    catch (e) { ch.nack(msg, false, false); }
  });
})();
```
**Nest:** `npm install amqplib` (+ `@types/amqplib` as dev dependency) and use the same calls with `amqp.connect(process.env.RABBITMQ_URL)`, `createChannel()`, `assertExchange('ft.events', 'topic', { durable: true })`, `publish(...)` / `assertQueue` / `bindQueue` / `consume`. Add `rabbitmq: 'up'` to `checks` in `main.ts` once connected.

Rules: **create your queue at startup** (a message with no bound queue is dropped), **ack after processing**, make consumers safe to run twice (include an `eventId` in events). Watch queues at http://localhost:15672.

### 4.8 Logs and metrics

- Express: `req.log.info({ matchId }, 'match started')`. JSON on stdout.
- Nest: check what `make logs s=<service>` prints. If it is plain text, enable the logger's JSON option or add `nestjs-pino`, so all services log JSON.
- Don't write log files. Never log passwords or tokens.
- `/metrics` exists already. Add counters with `prom-client` if you want.

### 4.9 WebSockets

Chat → `/ws/chat/…`, matches → `/ws/matches/…` (the only WebSocket paths Caddy forwards). Test with `tests-ui/ws.html`.

- Express: with `ws`, attach to the HTTP server and check `req.url.startsWith('/ws/chat')`; with Socket.IO use `path: '/ws/chat/socket.io'`.
- Nest: `@WebSocketGateway({ path: '/ws/chat/' })`.

### 4.10 Adding a library (no rebuild needed)

```bash
docker compose exec match-service npm install some-lib      # updates package.json + lock file
git add services/match-service/package*.json
```
Or edit `package.json` yourself and run `make restart s=match-service`: the container reinstalls when `package.json` changed. **Commit `package.json` and `package-lock.json`.** Teammates get the library on their next `make up`.

### 4.11 Switching a service to Nest

Two ways: start from the ready-made template (`services/_template-nest/`, see Appendix B), or bring your own Nest project.

**From the template** (example for `user-service`):
```bash
s=user-service
rm -rf services/$s/src services/$s/package.json services/$s/package-lock.json services/$s/Dockerfile services/$s/.dockerignore
cp -r services/_template-nest/. services/$s/
make restart s=$s
make logs s=$s            # should print "NestJS project detected" then the Nest start-up lines
make test
```

**Your own project:** put it in `services/<name>/` and check:

| Check | Why |
|---|---|
| `package.json` has `"start:dev"` (Nest) or `"dev"` (Express) | The container runs exactly that script |
| `nest-cli.json` is in the folder (Nest only) | That is how Nest is detected |
| `tsconfig.json` has `"rootDir": "./src"` and `"types": ["node"]` | Build output goes to `dist/main.js` |
| Relative imports end in `.js` | ESM / NodeNext rule |
| Your `main.ts` provides the platform contract of 4.2 | Copy it from `services/_template-nest/src/main.ts` |
| The code reads the environment names of 4.4 (`DATABASE_URL`, …) | Those are what the container receives |

Nest compiles first, so the first start takes up to a minute. If the log shows errors from leftover libraries of the previous project, do a clean swap: `docker compose rm -sf $s && docker volume rm ft_transcendence_${s}_node_modules && make up`.

After switching: keep routes under the prefix, and add `redis` / `rabbitmq` to `checks` in `main.ts` if the service uses them (see 4.2).

### 4.12 Test pages

`https://localhost:8443/test/` has a health dashboard, a generic tester, a WebSocket tester and one page per service. To test a new endpoint copy a form in `tests-ui/<service>.html`:
```html
<form class="api" data-method="POST" data-path="/api/matches/{id}/goals">
  Match id: <input name="id" value="1"><br>
  Minute: <input name="minute" type="number" value="23"><br>
  <button>Send</button>
</form>
```
`{id}` is filled from the input with that name; the other inputs become the JSON body (POST/PUT/PATCH) or the query string (GET/DELETE). The answer appears in the *Response* box at the bottom. Login answers containing `token` / `accessToken` are saved automatically.

### 4.13 Authentication (JWT, RS256)

**How it works**
1. `auth-service` checks the login and **signs** a token with the **private key**.
2. The browser sends it on every request: `Authorization: Bearer <token>`.
3. Every other service **verifies** it with the **public key**. No call to auth-service is needed.

Only auth-service has the private key, so no other service can create a token.

**Where the keys are**

| What | Host (your computer) | Inside the containers | Who gets it |
|---|---|---|---|
| Private key | `infra/keys/jwt_private.pem` | `/run/keys/jwt_private.pem` | **auth-service only** |
| Public key | `infra/keys/jwt_public.pem` | `/run/keys/jwt_public.pem` | all six services |

- `make init` creates them (`bash scripts/gen-keys.sh` does the same on its own). Existing keys are never overwritten.
- They are git-ignored. **Never commit, paste or send the private key.** Every machine has its own pair, so a token created on one machine is not valid on another.
- The container gets the **paths** as environment variables (`JWT_PUBLIC_KEY_PATH`, and `JWT_PRIVATE_KEY_PATH` in auth-service). Read the files at startup.
- Check what a container has: `docker compose exec auth-service ls /run/keys` (both files) and `docker compose exec user-service ls /run/keys` (public only).

**Token content (agreed convention):** `{ "sub": <userId>, "email": ..., "role": ["admin" | "player" | "organizer"], "roles": [same], "iss": "auth-service", "aud": "transcendence-api", "iat": ..., "exp": ... }`. There are three roles: every account starts as `player`, and an admin can make it `organizer` or `admin`. `role` and `roles` hold the same one-item list: user-service and competition-service read `role`, the frontend reads `roles`. Lifetime: `JWT_EXPIRES_IN` (15 minutes). The browser keeps the session through an HttpOnly `ft_refresh` cookie (7 days, path `/api/auth`): `POST /api/auth/refresh` answers a new `{ accessToken, user }` and replaces the cookie; `POST /api/auth/logout` revokes it. The payload is readable by anyone, so **never put secrets in it**. Permissions that depend on a tournament (moderator of tournament 5) are checked with competition-service, not stored in the token. `organizer` can be given by an admin (`POST /api/auth/users/:userId/role`), but competition-service does not use it yet: only admins create and run tournaments.

> **Known mismatch: `organizer` vs `manager`.** auth-service and the frontend name the middle role `organizer`, but user-service and competition-service still call it `manager` (their `UserRole` enum, and user-service's `users.users_role_enum` column type). They do not recognise `organizer`: when an admin makes someone an organizer, user-service receives `auth.user_role_changed` but stores `player` instead. auth-service itself is correct, and the user's next token carries `organizer`. Fix: rename `manager` to `organizer` in user-service and competition-service, including a migration of the Postgres enum.

**Express** (`npm install jsonwebtoken` in the service). Create `src/lib/jwt.js`:
```js
'use strict';
const fs = require('fs');
const jwt = require('jsonwebtoken');

// Public key: every service (to VERIFY tokens).
// Private key: auth-service only (to SIGN tokens). Other services don't receive it.
const publicKey = fs.readFileSync(process.env.JWT_PUBLIC_KEY_PATH, 'utf8');
const privateKey = process.env.JWT_PRIVATE_KEY_PATH
  ? fs.readFileSync(process.env.JWT_PRIVATE_KEY_PATH, 'utf8')
  : null;

// auth-service only: create a token after a successful login
function signToken(payload) {
  if (!privateKey) throw new Error('this service has no private key');
  return jwt.sign(payload, privateKey, {
    algorithm: 'RS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
}

// middleware: 401 unless a valid token is sent. Puts { sub, email, roles, iat, exp } in req.user
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'missing_token' });
  try {
    req.user = jwt.verify(token, publicKey, { algorithms: ['RS256'] });   // pin the algorithm
    return next();
  } catch (_err) {
    return res.status(401).json({ error: 'invalid_token' });
  }
}

// middleware: 403 unless the token has one of the given roles (use after requireAuth)
function requireRole(...roles) {
  return (req, res, next) =>
    (req.user.roles || []).some((r) => roles.includes(r)) ? next() : res.status(403).json({ error: 'forbidden' });
}

module.exports = { signToken, requireAuth, requireRole };
```
Use it in `src/routes/index.js`:
```js
const { signToken, requireAuth, requireRole } = require('../lib/jwt');

router.post('/login', async (req, res) => {
  // ...check email + password in the database, then:
  return res.json({ token: signToken({ sub: user.id, email: user.email, roles: [user.role] }) });   // auth-service only
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));
router.post('/tournaments', requireAuth, requireRole('admin'), createTournament);
```

**Nest.** The template already contains `src/auth/jwt.config.ts` and `src/auth/auth.guard.ts` and depends on `@nestjs/jwt`. Wire them in the module that needs them:
```ts
// app.module.ts (or the feature module)
import { JwtConfig } from './auth/jwt.config.js';
import { AuthGuard } from './auth/auth.guard.js';

@Module({
  imports: [JwtConfig],
  controllers: [/* ... */],
  providers: [AuthGuard],
})
export class AppModule {}
```
```ts
// protect a route (the verified token content is in req.user)
@Get('me')
@UseGuards(AuthGuard)
me(@Req() req: any) { return { user: req.user }; }
```
```ts
// auth-service only: sign after a successful login
constructor(private readonly jwt: JwtService) {}
const token = await this.jwt.signAsync({ sub: user.id, email: user.email, roles: [user.role] });
```
Without the module import, `JwtService` is not available; without `JWT_PUBLIC_KEY_PATH` the service stops at startup with a file error.

**Rules**
- Always pin `algorithms: ['RS256']` when verifying (both examples do). Otherwise an attacker can send a token signed with a different algorithm.
- Never log tokens. Don't store the private key anywhere except auth-service.
- A login answer containing `token` (or `accessToken`) is saved automatically by the test pages and sent as `Authorization: Bearer` afterwards. You can also paste a token into the token box of the test pages.

**Look inside a token** (needs Node on your machine, or any online decoder with a *test* token):
```bash
node -e "console.log(JSON.parse(Buffer.from(process.argv[1].split('.')[1], 'base64url')))" "<token>"
```

**Regenerate the keys** (every existing token becomes invalid; everyone logs in again):
```bash
rm infra/keys/jwt_*.pem
bash scripts/gen-keys.sh
docker compose restart auth-service user-service competition-service match-service stats-service chat-service
```

---

## 5. Front end (React + Vite)

Caddy sends `/` to the `frontend` container (dev server on port 4200). Until `frontend/` has a project you see a placeholder.

### 5.1 Create the project (once, one person)

```bash
rm -f frontend/.gitkeep
docker run --rm -it -e HOME=/tmp -v "$PWD/frontend:/app" -w /app node:24-alpine \
  npm create vite@latest . -- --template react-ts
```
- Use `--template react` for plain JavaScript.
- Prompts: linter → **ESLint**; anything experimental → **No**; "directory not empty" → **Ignore files and continue**; "install and start now?" → **No** (the container does it).
- On regular (non-rootless) Docker add `-u "$(id -u):$(id -g)"` after `-it` so the files belong to you. **Don't add it on rootless Docker** (it fails with `unable to setup user`).

Edit `frontend/vite.config.ts`: the `server` block is required.
```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 4200,
    strictPort: true,
    watch: { usePolling: true },   // reliable file watching inside Docker
  },
})
```
```bash
make up
make logs s=frontend      # wait for "Local: http://localhost:4200/"  (first start: npm install)
```
Open https://localhost:8443. Saving a file updates the page.

### 5.2 Commit it

```bash
git add frontend && git commit -m "feat(frontend): react + vite skeleton"
```
Commit `package.json`, `package-lock.json`, `src/`, config files. **Not** `node_modules` (already ignored). Teammates never run the generator: `make up` installs the libraries.

### 5.3 Working rules

- **Relative URLs only:** `fetch('/api/competitions/tournaments')`. Same site as the API, so no CORS.
- **WebSocket:** `new WebSocket(`wss://${location.host}/ws/matches/`)`.
- **Token on every request**, one helper:
```ts
export async function api(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem('token');
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) throw await res.json().catch(() => ({ error: 'request_failed' }));
  return res.status === 204 ? null : res.json();
}
```
- **Adding a library:** `docker compose exec frontend npm install <lib>`, then commit `package.json` and the lock file.
- Page loads but doesn't update on save → add `hmr: { clientPort: 8443 }` inside `server` in `vite.config.ts`.

---

## 6. Git workflow

```bash
git checkout main && git pull
git checkout -b feat/match-goals            # feat/… fix/… infra/…
git add -A && git commit -m "feat(match): record goal scorers"
git push -u origin feat/match-goals          # -u only needed the first time for a new branch
```
Open a Pull Request → a teammate reviews → **Squash and merge**. Never push to `main`; never commit `.env`.

## 7. Debug cookbook

| Problem | What to do |
|---|---|
| What is my service doing? | `make logs s=<service>` |
| Service restarts in a loop | `docker compose logs --tail=80 <service>`: usually a typo or missing module |
| `Cannot find module 'x'` | `docker compose exec <service> npm install`, or `make restart s=<service>` after editing `package.json` |
| `ECONNREFUSED 127.0.0.1:5432` / `ENOTFOUND` | Use `postgres`, `redis`, `rabbitmq` (env variables), not `localhost` |
| `permission denied for schema X` | You touched another service's schema → use its API / events |
| Browser: 502 Bad Gateway | The service is down: `make ps`, `make logs s=…` |
| Browser: 404 `unknown_api_route` | Wrong prefix: path must start with the service's `/api/<prefix>/` |
| Browser: 404 `not_found` (Express) / `Cannot GET …` (Nest) | The service runs but the route or method doesn't exist |
| Nest route has the prefix twice | You put the prefix inside `@Controller()` |
| I changed `.env` | `make up` |
| Everything is weird | `make down && make up`; last resort `make reset` (⚠️ deletes data) |

## 8. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `permission denied … docker.sock` | User not in the docker group | `sudo usermod -aG docker $USER`, log out/in |
| `cannot expose privileged port 80` | Rootless Docker can't use ports < 1024 | In `.env`: `HTTP_PORT=8080`, `HTTPS_PORT=8443`, then `make up` |
| `unable to setup user: invalid argument` | `-u "$(id -u):$(id -g)"` with rootless Docker | Remove the `-u …` option from the `docker run` command |
| `Permission denied` running `./scripts/…` | Missing execute bit | `chmod +x scripts/*.sh infra/*/*.sh`, commit it; the Makefile also calls scripts through `bash` |
| `make: *** missing separator` | Very old `make` (< 3.82) | Update make (macOS: `brew install make`, use `gmake`) |
| `variable … is not set` | `.env` lacks a line from `.env.example` | Add the line, or delete `.env` and `make init` |
| caddy unhealthy | Caddyfile error | `docker compose logs caddy` shows the file and line; check it with `docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile` |
| Browser warns about the certificate | Caddy's local authority is not trusted by your browser | `make ca-cert`, then import `caddy-root-ca.crt` as a trusted authority (or click **Advanced → Proceed**) |
| caddy: `error mounting ... /etc/caddy` | Container created before a config change | `docker compose up -d --force-recreate caddy` |
| Roles/schemas missing | DB volume already existed when the init script changed | `make reset` |
| `password authentication failed` | `.env` passwords changed after the DB was created | `make reset` |
| Services `unhealthy` right after start | Database still booting, `npm install` running, or Nest compiling | Wait (up to ~90 s), `make ps`, `make logs s=<service>` |
| Service log: `no package.json in this service folder` | Service folder empty or wrong | Restore it from git or from `services/_template` |
| Service starts as Express but you wanted Nest (or the reverse) | `nest-cli.json` missing / present | The file decides (4.1) |
| Front end shows 502 for a long time | First `npm install` + Vite start | `make logs s=frontend` |
| `vite: not found` / `Missing script: "dev"` | `frontend/package.json` is not a Vite project, or install failed | `make logs s=frontend`; recreate the project (5.1) |
| Hot reload doesn't trigger | Edit made outside the service/frontend folder | Edit inside `services/<name>/` or `frontend/` |
| Files owned by root (regular Docker on Linux) | Containers run as root | `sudo chown -R $USER services frontend` |
| `git push`: "no upstream branch" | New branch | `git push -u origin <branch>` |
| Windows: `bash\r: No such file` | CRLF line endings | `git add --renormalize .`; work inside WSL |
| Service stops at startup with `EISDIR` / `ENOENT` about `jwt_public.pem` | The key files did not exist when containers were created, so Docker made folders with those names | `rm -rf infra/keys/jwt_*.pem && bash scripts/gen-keys.sh && make up` |
| Every request answers `401 invalid_token` | Keys were regenerated, or the token came from another machine | Log in again. Check the code verifies with `algorithms: ['RS256']` |
| `this service has no private key` / `secretOrPrivateKey must have a value` | Only auth-service receives the private key | Create tokens in auth-service only |
| Nest: `Cannot find module './x'` (ESM) | Relative import without `.js` | `import … from './x.js'` |
| Nest: cannot find `dist/main.js` | `rootDir` missing in `tsconfig.json`, output went to `dist/src/` | Set `"rootDir": "./src"` |
| Nest: `types` / `Cannot find name 'process'` | `types` missing in `tsconfig.json` | Add `"types": ["node"]` |
| Port 5432 busy | A local PostgreSQL is running | Stop it, or map `127.0.0.1:5433:5432` in compose |

Useful commands:
```bash
docker compose ps -a                         # all containers, even stopped
docker compose logs --tail=100 <service>     # last log lines
docker compose exec <service> sh             # shell inside a container ("exit" to leave)
docker stats --no-stream                     # CPU/RAM per container
docker network inspect ft-net                # who is on the network
```

---

## Appendix A — How a service container works (DevOps)

All six services use one shared image definition in `infra/node-service/`. The service folder is shared with the container (`./services/<name>:/app`), its libraries live in a named volume (`<name>_node_modules`), and the JWT keys are mounted read-only.

**`infra/node-service/Dockerfile`**
```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
EXPOSE 3000
ENTRYPOINT ["/entrypoint.sh"]
```
The front-end image (`infra/frontend/Dockerfile`) is also based on `node:24-alpine`.

**`infra/node-service/entrypoint.sh`** (`chmod +x`)
```sh
#!/bin/sh
set -e
cd /app

if [ ! -f package.json ]; then
  echo "[service] no package.json in this service folder"
  exit 1
fi

# node_modules lives in a Docker volume. Install if empty, or if package.json changed.
if [ ! -f node_modules/.package-lock.json ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "[service] installing dependencies (npm install)..."
  npm install --no-audit --no-fund
  touch node_modules/.package-lock.json
fi

if [ -f nest-cli.json ]; then
  echo "[service] NestJS project detected -> npm run start:dev"
  export TSC_WATCHFILE=PriorityPollingInterval TSC_WATCHDIRECTORY=DynamicPriorityPolling
  exec npm run start:dev
else
  echo "[service] Express project detected -> npm run dev"
  exec npm run dev
fi
```

**`docker-compose.yml`** (shape of the service entries):
```yaml
# (x-logging, ft-net, ... are defined at the top of the real file)
x-node-service: &node-service        # shared by the six services
  restart: unless-stopped
  init: true
  networks: [ft-net]
  logging: *logging
  healthcheck:
    test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:$${PORT}/health >/dev/null || exit 1"]
    interval: 10s
    timeout: 3s
    retries: 5
    start_period: 90s                # Nest compiles at start-up

services:
  auth-service:                      # the only service with the private key
    <<: *node-service
    build: ./infra/node-service
    volumes:
      - ./services/auth-service:/app
      - auth-service_node_modules:/app/node_modules
      - ./infra/keys/jwt_public.pem:/run/keys/jwt_public.pem:ro
      - ./infra/keys/jwt_private.pem:/run/keys/jwt_private.pem:ro
    environment:
      JWT_ALGORITHM: ${JWT_ALGORITHM:-RS256}
      JWT_PUBLIC_KEY_PATH: /run/keys/jwt_public.pem
      JWT_PRIVATE_KEY_PATH: /run/keys/jwt_private.pem
      JWT_EXPIRES_IN: ${JWT_EXPIRES_IN:-15m}
      # ... other variables unchanged

  user-service:                      # the other five look like this
    <<: *node-service
    build: ./infra/node-service
    volumes:
      - ./services/user-service:/app
      - user-service_node_modules:/app/node_modules
      - ./infra/keys/jwt_public.pem:/run/keys/jwt_public.pem:ro
    environment:
      JWT_ALGORITHM: ${JWT_ALGORITHM:-RS256}
      JWT_PUBLIC_KEY_PATH: /run/keys/jwt_public.pem
      # ... other variables unchanged

volumes:
  auth-service_node_modules:         # one volume per service
  user-service_node_modules:
```
The Express template's `package.json` must have a `dev` script (`nodemon --legacy-watch src/index.js`); Nest projects use `start:dev`.

**`.env.example`** contains `JWT_ALGORITHM=RS256` and `JWT_EXPIRES_IN=15m` (no secret: the keys are files).

**`scripts/gen-keys.sh`** (`chmod +x`; called by `make init`, which also calls `gen-env.sh` and `init-services.sh`)
```bash
#!/usr/bin/env bash
# Generates the RS256 key pair for JWT (once). Never overwrites existing keys.
set -euo pipefail
cd "$(dirname "$0")/.."

DIR=infra/keys
if [ -f "$DIR/jwt_private.pem" ] && [ -f "$DIR/jwt_public.pem" ]; then
  echo "[gen-keys] keys already exist -> leaving them untouched."
  exit 0
fi

mkdir -p "$DIR"
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$DIR/jwt_private.pem" 2>/dev/null
openssl rsa -pubout -in "$DIR/jwt_private.pem" -out "$DIR/jwt_public.pem" 2>/dev/null
chmod 600 "$DIR/jwt_private.pem"
chmod 644 "$DIR/jwt_public.pem"
echo "[gen-keys] created $DIR/jwt_private.pem and $DIR/jwt_public.pem"
```
The key files must exist **before** `make up`: if a mounted file is missing, Docker creates an empty folder with that name and the service fails.

**Makefile:** `up` / `up-all` use `--wait-timeout 600` (first start installs libraries for every service).

## Appendix B — Creating the Nest template (DevOps, once)

Creates `services/_template-nest/`: a NestJS 12 project (TypeScript 6, ESM) that already follows the service contract (prefix, `/health`, `/ping`, `/metrics`) and includes the JWT files from 4.13. Run from the repo root:

```bash
mkdir -p services/_template-nest/src/auth && cd services/_template-nest

cat > package.json << 'EOF'
{
  "name": "service-template-nest",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22.12.0" },
  "scripts": {
    "build": "nest build",
    "start": "node dist/main.js",
    "start:dev": "nest start --watch",
    "test": "echo \"no tests yet\" && exit 0"
  },
  "dependencies": {
    "@nestjs/common": "^12.0.0",
    "@nestjs/core": "^12.0.0",
    "@nestjs/jwt": "^12.0.0",
    "@nestjs/platform-express": "^12.0.0",
    "pg": "^8.12.0",
    "prom-client": "^15.1.3",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1"
  },
  "devDependencies": {
    "@nestjs/cli": "^12.0.0",
    "@types/express": "^5.0.0",
    "@types/node": "^22.0.0",
    "@types/pg": "^8.11.6",
    "typescript": "~6.0.2"
  }
}
EOF

cat > nest-cli.json << 'EOF'
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": { "deleteOutDir": true }
}
EOF

cat > tsconfig.json << 'EOF'
{
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "target": "es2023",
    "rootDir": "./src",
    "outDir": "./dist",
    "types": ["node"],
    "strict": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "sourceMap": true,
    "incremental": true
  },
  "include": ["src"]
}
EOF

cat > src/main.ts << 'EOF'
import { NestFactory } from '@nestjs/core';
import pg from 'pg';
import client from 'prom-client';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const service = process.env.SERVICE_NAME ?? 'unnamed-service';
  const prefix = process.env.ROUTE_PREFIX ?? '/api/unnamed';
  const port = Number(process.env.PORT ?? 3000);

  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix(prefix); // every controller route lives under the prefix
  app.enableShutdownHooks(); // clean stop on SIGTERM

  const http = app.getHttpAdapter();
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  const health = async (_req: any, res: any) => {
    let postgres = 'down';
    try {
      await pool.query('SELECT 1');
      postgres = 'up';
    } catch {
      /* stays down */
    }
    const ok = postgres === 'up';
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      service,
      uptime: Math.round(process.uptime()),
      checks: { postgres }, // add redis / rabbitmq here if this service uses them
    });
  };
  http.get('/health', health);
  http.get(`${prefix}/health`, health);

  client.collectDefaultMetrics();
  http.get('/metrics', async (_req: any, res: any) => {
    res.set('Content-Type', client.register.contentType);
    res.end(await client.register.metrics());
  });

  await app.listen(port, '0.0.0.0');
}
bootstrap();
EOF

cat > src/app.module.ts << 'EOF'
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';

@Module({
  controllers: [AppController],
})
export class AppModule {}
EOF

cat > src/app.controller.ts << 'EOF'
import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  // GET <ROUTE_PREFIX>/ping  -> proves Caddy -> service routing works
  @Get('ping')
  ping() {
    return { pong: true, service: process.env.SERVICE_NAME };
  }
}
EOF

cat > src/auth/jwt.config.ts << 'EOF'
import { readFileSync } from 'node:fs';
import { JwtModule } from '@nestjs/jwt';

// Public key: every service (to VERIFY tokens).
// Private key: auth-service only (to SIGN tokens). Other services don't receive it.
const publicKey = readFileSync(process.env.JWT_PUBLIC_KEY_PATH!, 'utf8');
const privateKey = process.env.JWT_PRIVATE_KEY_PATH
  ? readFileSync(process.env.JWT_PRIVATE_KEY_PATH, 'utf8')
  : undefined;

export const JwtConfig = JwtModule.register({
  publicKey,
  privateKey,
  signOptions: { algorithm: 'RS256', expiresIn: (process.env.JWT_EXPIRES_IN ?? '15m') as any },
  verifyOptions: { algorithms: ['RS256'] }, // pin the algorithm: never accept any other
});
EOF

cat > src/auth/auth.guard.ts << 'EOF'
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

// Use on a route or controller:  @UseGuards(AuthGuard)
// The verified token content is available as req.user  ({ sub, email, roles, iat, exp })
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new UnauthorizedException({ error: 'missing_token' });
    try {
      req.user = await this.jwt.verifyAsync(token);
      return true;
    } catch {
      throw new UnauthorizedException({ error: 'invalid_token' });
    }
  }
}
EOF
cd ../..
```
Commit `services/_template-nest/`. Teammates then use it as described in 4.11. (To scaffold a fresh Nest project with `nest new` instead, Node 22.22.3 or newer is needed on the machine that runs it.)
