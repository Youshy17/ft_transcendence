# ft_transcendence — Simple Start Guide

# Team handbook

## T.1 First time

```bash
git clone <repo> && cd ft_transcendence
make init          # creates your private .env (random passwords) + HTTPS certificate
make up            # starts everything (first time: a few minutes)
make test          # must end with "0 failed"
```
Open **https://localhost:8443/test/** (accept the certificate warning once).

## T.2 Daily commands

| Command | What it does |
|---|---|
| `make up` | Start everything (also after a reboot) |
| `make down` | Stop everything — **your data is kept** |
| `make ps` | Show containers and whether they are healthy |
| `make logs s=match-service` | Follow the logs of one service (`make logs` = all) |
| `make restart s=match-service` | Restart one service |
| `make psql` | SQL shell in the database |
| `make redis-cli` | Redis shell |
| `make build s=match-service` | Rebuild a service image (after changing `package.json`) |
| `make reset` | ⚠️ **Deletes all data** and starts fresh |

## T.3 Who works where

| Role | Works in | Never needs to touch |
|---|---|---|
| Back-end | `services/<service>/src/` (+ `tests-ui/<service>.html`) | `infra/`, `docker-compose.yml` |
| Front-end | `frontend/` | everything else |
| DevOps | `infra/`, `docker-compose.yml`, `Makefile`, `scripts/` | — |

## T.4 Back-end handbook

### Your service in 60 seconds

```
services/match-service/
├── package.json         ← your libraries
├── Dockerfile           ← don't touch
└── src/
    ├── index.js         ← startup (health, metrics, logs): rarely edited
    ├── lib/             ← db.js, redis.js, rabbit.js: ready-made connections
    └── routes/index.js  ← ★ START HERE ★ your routes
```
**Save a file → the service restarts by itself in ~1 second.** Test it at https://localhost/test/ (page for your service) or with the *Generic tester*.

### Your URLs

All your routes **must start with your prefix** (the template already mounts `routes/index.js` under it):

| Service | Prefix | Other services call it at |
|---|---|---|
| auth-service | `/api/auth` | `http://auth-service:3001` |
| user-service | `/api/users` | `http://user-service:3002` |
| competition-service | `/api/competitions` | `http://competition-service:3003` |
| match-service | `/api/matches` | `http://match-service:3004` |
| stats-service | `/api/stats` | `http://stats-service:3005` |
| chat-service | `/api/chat` | `http://chat-service:3006` |

Example in `routes/index.js` of auth-service:
```js
router.post('/login', async (req, res) => { /* ... */ });   // reachable at POST https://localhost/api/auth/login
```
**WebSockets:** chat → `/ws/chat/…`, matches → `/ws/matches/…`. Make your WebSocket library listen on that path (e.g. Socket.IO option `path: '/ws/chat/socket.io'`; with the `ws` library check `req.url.startsWith('/ws/chat')`). Test with `tests-ui/ws.html`.

### Settings your container already receives

| Variable | Meaning |
|---|---|
| `SERVICE_NAME`, `PORT`, `ROUTE_PREFIX` | identity |
| `DATABASE_URL` | connection to Postgres **with your own user** |
| `REDIS_URL` | only in auth, match, chat |
| `RABBITMQ_URL` | only in competition, match, stats |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | sign (auth) / verify (all) login tokens |
| `AUTH_SERVICE_URL`, `USER_SERVICE_URL`, … | addresses of the other services |

Read them with `process.env.NAME`. Never type a URL or password in code. **Need a new setting?** Add it to `.env.example` **and** in the service's `environment:` block in `docker-compose.yml`, then `make up`.

### Database

```js
const { pool } = require('../lib/db');
const { rows } = await pool.query('SELECT * FROM teams WHERE tournament_id = $1', [id]);   // always use $1, $2... never string concatenation (SQL injection!)
```
- You own **one schema**. `CREATE TABLE teams (...)` automatically creates it in *your* schema.
- You **cannot** read other services' tables (by design). Ask the other service through its API or an event.
- Use **migrations** (versioned SQL files) instead of creating tables by hand: add `node-pg-migrate` to your service and run migrations at startup.
- Look at the data: `make psql` then `SET search_path TO matches;` and `\dt`, or connect a GUI (DBeaver) to `localhost:5432`, user = your role (e.g. `matches_svc`), password in `.env` (`MATCHES_DB_PASSWORD`).

### Redis — prefix every key with your service name

```js
const redis = require('../lib/redis').client;
await redis.set(`auth:session:${userId}`, token, 'EX', 900);   // 900 s expiry
```
Suggested keys: `auth:session:<userId>`, `presence:<userId>` (online status, 60 s expiry), `ws:chat:<roomId>` (pub/sub channel).

### RabbitMQ — events between services

Everyone uses one exchange named `ft.events`. The **routing key** is `<domain>.<event>`:

| Routing key | Published by | Consumed by |
|---|---|---|
| `competition.tournament_approved` | competition | stats |
| `competition.team_registered` | competition | stats |
| `match.started`, `match.finished` | match | stats, competition |
| `match.goal_scored` | match | stats |
| `match.substitution` | match | stats |

Publish:
```js
const rabbit = require('../lib/rabbit');
rabbit.publish('match.goal_scored', { v: 1, matchId, teamId, playerId, minute });
```
Consume (e.g. stats-service):
```js
const rabbit = require('./lib/rabbit');
(async () => {
  await rabbit.ready;                                   // wait until connected
  const ch = rabbit.getChannel();
  await ch.assertQueue('stats.match_events', { durable: true });   // my own mailbox
  await ch.bindQueue('stats.match_events', rabbit.EXCHANGE, 'match.*');
  ch.consume('stats.match_events', (msg) => {
    if (!msg) return;
    try { const evt = JSON.parse(msg.content.toString()); /* update stats */ ch.ack(msg); }
    catch (e) { ch.nack(msg, false, false); }
  });
})();
```
Watch the queues at http://localhost:15672.

### Logging & metrics

- Log with `req.log.info({ matchId }, 'match started')` inside handlers. Output is JSON on the console — **don't write log files**. Never log passwords or tokens.
- `/metrics` already exists. Add business counters if you wish with `prom-client`.

### Adding an npm library

```bash
cd services/match-service && npm install some-lib      # edits package.json (+ lock file): commit both
cd ../.. && make build s=match-service && make up
```
Forgetting the rebuild gives `Cannot find module 'some-lib'`, because libraries are installed *inside the image*.

### Test pages

`tests-ui/<service>.html`: copy a `<form class="api" data-method=".." data-path="..">` block, change method/path/inputs, refresh the browser. See Step 10 for the rules.

## T.5 Front-end handbook

nginx sends `/` to the `frontend` container. As long as `frontend/` is empty you'll see a placeholder. **Create the Angular project (once, by one person):**

```bash
rm frontend/.gitkeep
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/frontend:/app" -w /app node:20-alpine \
  npx -y @angular/cli@latest new ft-frontend --directory . --routing --style=scss --skip-git --skip-install --defaults
```
**What this does:** runs a temporary Node container, mounts your `frontend/` folder, and uses the Angular CLI to generate a project directly in it (`-u` keeps file ownership yours). `--skip-install` because the real `frontend` container installs the libraries itself.
*(If you have Node installed you can also run `cd frontend && npx @angular/cli@latest new ft-frontend --directory . --routing --style=scss --skip-git --skip-install --defaults`.)*

Then:
```bash
git add frontend && git commit -m "feat(frontend): angular skeleton"
make up        # or: docker compose restart frontend
make logs s=frontend    # wait for "Application bundle generation complete"
```
Open https://localhost → your Angular app, live reload on save.

**Calling the API:** use **relative URLs** — `this.http.get('/api/competitions/tournaments')`. Everything goes through nginx (same site, so **no CORS problems**).
**Adding a library:** `docker compose exec frontend npm install <lib>` (updates `package.json` — commit it).
**Angular CLI commands:** `docker compose exec frontend npx ng generate component foo`. (Files created this way are owned by root on Linux; if that bothers you, run `sudo chown -R $USER frontend` once, or generate on your host.)

## T.6 Git workflow

```bash
git checkout main && git pull
git checkout -b feat/match-goals            # feat/… fix/… infra/…
# work, then:
git add -A && git commit -m "feat(match): record goal scorers"
git push -u origin feat/match-goals
```
Open a Pull Request on GitHub → teammate reviews → **Squash and merge**. Never push to `main` directly; never commit `.env`.

## T.7 Debug cookbook

| Problem | What to do |
|---|---|
| What is my service doing? | `make logs s=<service>` |
| Service restarts in a loop | `docker compose logs --tail=80 <service>` → usually a typo or missing module |
| `Cannot find module 'x'` | You added a library → `make build s=<service>` then `make up` |
| `ECONNREFUSED 127.0.0.1:5432` / `ENOTFOUND` | Inside containers use the names `postgres`, `redis`, `rabbitmq` — not `localhost` (use the env variables) |
| `permission denied for schema X` | You touched another service's schema → use its API / events |
| Browser: 502 Bad Gateway | That service is down: `make ps`, `make logs s=…` |
| I changed `.env` | `make up` (recreates containers with the new values) |
| Everything is weird | `make down && make up`; last resort `make reset` (⚠️ deletes data) |

---

# Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `permission denied … docker.sock` | Your user can't use Docker | `sudo usermod -aG docker $USER`, log out/in |
| `make: *** missing separator` | Very old `make` (< 3.82) | Update make (macOS: `brew install make`, use `gmake`) |
| `variable … is not set` | `.env` lacks a line from `.env.example` | Add the line (or delete `.env` and `make init`) |
| `address already in use` (80/443) | Another program uses the port | Stop it or set `HTTP_PORT=8080`, `HTTPS_PORT=8443` in `.env`, `make up`; then use `https://localhost:8443` |
| Roles/schemas missing in the database | The DB volume already existed when you edited the init script | `make reset` |
| `password authentication failed` | `.env` passwords changed after the DB was created | `make reset` |
| Services `unhealthy` right after start | Database still booting | Wait 30 s, `make ps` |
| nginx: `cannot load certificate` | Certificate not generated | `./scripts/gen-certs.sh && docker compose restart nginx` |
| Front-end shows 502 for a long time | First `npm install` + Angular build | `make logs s=frontend` and wait |
| Front-end container: `ng: not found` | `package.json` exists but isn't an Angular project, or install failed | Check `make logs s=frontend` |
| Hot reload doesn't trigger | You edited outside `src/` | Only `src/` is shared with the container; edit there |
| Windows: `bash\r: No such file` | CRLF line endings | `git add --renormalize .` and re-checkout; work inside WSL |
| Port 5432 busy | A local PostgreSQL is running | Stop it (`sudo systemctl stop postgresql`) |

Useful raw commands:
```bash
docker compose ps -a                         # all containers, even stopped
docker compose logs --tail=100 <service>     # last log lines
docker compose exec <service> sh             # a shell inside a container (exit with "exit")
docker stats --no-stream                     # CPU/RAM per container
docker network inspect ft-net                # who is on the network
```

---
