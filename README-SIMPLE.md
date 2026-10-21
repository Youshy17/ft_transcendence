# ft_transcendence — Simple Start Guide

> **Goal of this guide:** in about an hour you (DevOps) set up a small, working base. After that, your three teammates run **two commands** and can immediately start coding their part — without caring about Docker, networks, databases or web servers.
>
> **Written for:** someone who can code, but has never used Docker, nginx, Redis, RabbitMQ, etc. Every new word is explained the first time it appears. If you already know something, skip the 💡 boxes.

---

## Table of contents

- [0. The big picture](#0-the-big-picture)
- [1. Words you need to know (5-minute primer)](#1-words-you-need-to-know)
- [Step 1 — Install the tools](#step-1--install-the-tools)
- [Step 2 — GitHub: create the repo and invite the team](#step-2--github-create-the-repo-and-invite-the-team)
- [Step 3 — Create the folders](#step-3--create-the-folders)
- [Step 4 — Passwords and settings (`.env`)](#step-4--passwords-and-settings-env)
- [Step 5 — HTTPS certificate](#step-5--https-certificate)
- [Step 6 — The database setup script](#step-6--the-database-setup-script)
- [Step 7 — The back-end service template](#step-7--the-back-end-service-template)
- [Step 8 — The front-end container](#step-8--the-front-end-container)
- [Step 9 — nginx (the front door)](#step-9--nginx-the-front-door)
- [Step 10 — The HTML test pages](#step-10--the-html-test-pages)
- [Step 11 — `docker-compose.yml` (the heart of everything)](#step-11--docker-composeyml-the-heart-of-everything)
- [Step 12 — The `Makefile` (shortcuts)](#step-12--the-makefile-shortcuts)
- [Step 13 — The automatic test script](#step-13--the-automatic-test-script)
- [Step 14 — First start and manual checks](#step-14--first-start-and-manual-checks)
- [Step 15 — Commit, push, announce](#step-15--commit-push-announce)
- [Team handbook (give this to the others)](#team-handbook)
- [Troubleshooting](#troubleshooting)
- [Adding monitoring / logging later](#adding-monitoring--logging-later)

---

## 0. The big picture

You are building a website for football tournaments. Instead of one giant program, the back-end is split into **6 small programs** (called *microservices*), each with one job. Plus a front-end, a database, and a few helper programs.

Every one of these programs runs inside its own **container** (explained in the next section). Here is the complete list — **11 containers**:

| # | Container | Who writes the code? | Its job in plain words |
|---|---|---|---|
| 1 | `nginx` | DevOps (done in this guide) | The **front door**. Every browser request enters here and is sent to the right place |
| 2 | `frontend` | Front-end dev | The Angular website (what users see) |
| 3 | `auth-service` | Back-end | Register, login, tokens, roles & permissions |
| 4 | `user-service` | Back-end | User profiles, friends, online status |
| 5 | `competition-service` | Back-end | Tournaments, teams, registrations, brackets |
| 6 | `match-service` | Back-end | Matches, scores, goal scorers, substitutions, live events |
| 7 | `stats-service` | Back-end | Player / team / tournament statistics |
| 8 | `chat-service` | Back-end | Private & team chat, message history |
| 9 | `postgres` | DevOps | The **database** (permanent storage: users, teams, matches…) |
| 10 | `redis` | DevOps | A very fast **temporary memory** (sessions, "who is online", cache) |
| 11 | `rabbitmq` | DevOps | A **message post office** so services can notify each other (e.g. "a goal was scored") |

### How a request travels

```
 Browser (Chrome)
      │   https://localhost/api/auth/login
      ▼
 ┌─────────┐   "/"            ┌──────────┐
 │  nginx  │ ───────────────► │ frontend │   (the Angular website)
 │ (door)  │   "/api/auth/*"  ├──────────┴──────┐
 │         │ ───────────────► │ auth-service    │──┐
 │         │   "/api/users/*" ├─────────────────┤  │
 │         │ ───────────────► │ user-service    │  │      ┌──────────┐
 │         │   "/api/…"       ├─────────────────┤  ├────► │ postgres │ (database)
 │         │ ───────────────► │ competition-svc │  │      └──────────┘
 │         │   "/test/"       ├─────────────────┤  │      ┌──────────┐
 │         │ ──► plain HTML   │ match-service   │──┼────► │  redis   │ (fast memory)
 └─────────┘     test pages   ├─────────────────┤  │      └──────────┘
                              │ stats-service   │──┤      ┌──────────┐
                              ├─────────────────┤  └────► │ rabbitmq │ (post office)
                              │ chat-service    │         └──────────┘
                              └─────────────────┘
        ▲ all 11 boxes live on ONE private network called "ft-net" ▲
```

Key idea: **the browser only ever talks to nginx.** The services talk to the database, Redis and RabbitMQ *inside* a private network that the outside world cannot reach.

### What you will have at the end

```bash
git clone <repo> && cd ft_transcendence
make init      # creates passwords + certificate (once)
make up        # starts all 11 containers
```
…and then:

| URL | What you see |
|---|---|
| https://localhost | The front-end (a placeholder page until the front-end dev creates the Angular project) |
| https://localhost/test/ | **Plain HTML test pages** (forms + buttons, no design) so back-end devs can test their API without waiting for the front-end |
| https://localhost/api/auth/ping | A raw API response from `auth-service` |

---

## 1. Words you need to know

Read this once. You don't need to memorise it — each word is explained again where it's used.

💡 **Terminal / command line.** The text window where you type commands (Terminal on Mac/Linux, PowerShell or WSL on Windows). A line starting with `$` in this guide is something you type (don't type the `$`). Lines without it are example output.

💡 **Docker.** A tool that runs programs in *isolated boxes* called **containers**. Normally, to run a Node.js app + PostgreSQL + Redis you must install all of them on your computer, in the right versions, and they behave differently on every teammate's machine ("it works on my machine!"). With Docker, each program comes in a ready-made box that behaves identically everywhere.

💡 **Image vs container.** An **image** is the *recipe/template* (e.g. "Node 20 with these files"). A **container** is a *running copy* made from an image — like a program (image) versus a running process (container). You can start, stop and delete containers freely; the image stays.

💡 **Dockerfile.** A short text file that says how to *build* an image: "start from Node 20, copy my code in, install dependencies, run this command".

💡 **Docker Compose** (`docker compose`). Starting 11 containers by hand would need 11 long commands. A **compose file** (`docker-compose.yml`) describes *all* of them in one place — which image, which settings, which network — and one command (`docker compose up`) starts the whole system. This file is the most important one in the project.

💡 **Port.** A numbered "door" on a computer (like apartment numbers in a building). Web servers listen on a port: 80 for HTTP, 443 for HTTPS. `localhost:3000` = "this computer, door 3000".

💡 **Port mapping** (`"443:443"`). Containers are sealed boxes. To reach one from your browser you "drill a hole" between a port on your computer and a port inside the container: `"8081:80"` means *my computer's port 8081 → the container's port 80*. We only drill holes for what must be reachable (nginx, and the database for debugging).

💡 **Network.** Containers on the same Docker **network** can talk to each other, and **use each other's names like website addresses**: from `auth-service` you can connect to `postgres:5432` and Docker finds the right container. Containers on different networks can't see each other. Ours is called `ft-net`.

💡 **Volume.** A container's files are **deleted** when the container is deleted. A **volume** is a folder managed by Docker that *survives* — we use one for the database, so your data isn't lost when you restart.

💡 **Bind mount.** Instead of copying your code *into* a container, you can "share" a folder from your computer *with* the container: same files, visible on both sides. We use this so that when a teammate saves a file in their editor, the container sees the change instantly.

💡 **Hot reload.** The service restarts by itself when you save a file (tool: `nodemon`). No rebuild, no manual restart.

💡 **Reverse proxy (nginx).** A program that receives all web requests and **forwards** each one to the right internal program based on the URL. `/api/auth/...` → auth-service, `/api/users/...` → user-service, `/` → the website. It is also the single place where HTTPS is handled. Think of a hotel reception desk: guests only talk to reception, reception knows which room to call.

💡 **HTTPS and certificate.** HTTPS = HTTP, encrypted. To encrypt, the server needs a *certificate* (an ID card proving who it is). For development we create our own ("self-signed"), so the browser shows a warning *"connection not private"* — normal, just click *Advanced → Proceed*.

💡 **Environment variable / `.env` file.** Settings (database password, secret keys) given to a program from outside, not written in the code. Your code reads them with `process.env.NAME`. We keep them in a file called `.env`, which is **never committed to Git** (otherwise passwords end up on GitHub).

💡 **Healthcheck.** A small test Docker runs every few seconds on a container ("does `/health` answer 200?"). Containers become *healthy* or *unhealthy*. We use it so a service only starts after the database is really ready, not just "started".

💡 **Database, schema, role.** PostgreSQL is a database. Inside one database you can create several **schemas** (like folders for tables). A **role** is a database user account. We create **one schema + one role per service** (the auth role can only touch the `auth` schema, etc.). This keeps services independent: nobody accidentally reads someone else's tables.

💡 **Redis.** A database that lives in RAM — extremely fast but (mostly) temporary. Typical uses: login sessions, "user X is online" flags, caching, and broadcasting live messages to many WebSocket clients.

💡 **RabbitMQ (message broker).** A post office between services. Instead of `match-service` calling `stats-service` directly ("a goal happened!"), it drops a message in RabbitMQ; whoever is interested picks it up. If the receiver is down, the message waits. Benefit: services don't depend on each other being online.

💡 **JWT (JSON Web Token).** After login, the server gives the browser a signed token (a long string). The browser sends it with every request (`Authorization: Bearer <token>`) to prove who it is. Services verify the signature using a shared secret key.

💡 **WebSocket.** A permanent two-way connection between browser and server (normal HTTP = ask, answer, done). Used for chat and live scores.

💡 **Makefile / `make`.** A file of shortcuts. `make up` runs a long command that you don't want to remember.

💡 **Git branch / Pull Request.** A branch is your own copy of the code to work on safely. A Pull Request (PR) asks teammates to review your branch before it's merged into `main` (the "official" version).

---

## Step 1 — Install the tools

You need five tools. For each one, I give the command that checks it's installed.

| Tool | Why | Install | Check |
|---|---|---|---|
| **Docker** (Docker Desktop on Mac/Windows, Docker Engine on Linux) | runs the containers | https://docs.docker.com/get-docker/ | `docker --version` |
| **Docker Compose v2** | starts many containers at once (included in Docker Desktop) | https://docs.docker.com/compose/install/ | `docker compose version` |
| **Make** | shortcuts | Linux: `sudo apt install make` · Mac: `xcode-select --install` · Windows: use WSL | `make --version` |
| **Git** | version control | https://git-scm.com | `git --version` |
| **OpenSSL** and **curl** | create the certificate / test URLs | usually pre-installed | `openssl version` and `curl --version` |

> **Windows users:** install **WSL2** (Ubuntu) and run *everything* inside the Ubuntu terminal, with Docker Desktop's "WSL integration" turned on. Keep the project inside the Linux filesystem (`~/ft_transcendence`), not in `C:\…` — it's much faster.

Run each check command. Each must print a version number.

### Check that Docker works

```bash
$ docker run --rm hello-world
```
**What this does:** downloads a tiny test image and runs it once (`--rm` = delete the container afterwards). You should see `Hello from Docker!`.

If you see `permission denied ... /var/run/docker.sock` (Linux): Docker needs your user to be in the `docker` group:
```bash
$ sudo usermod -aG docker "$USER"
$ newgrp docker
```

### Give Docker enough memory

Docker Desktop → Settings → Resources → set Memory to **at least 4 GB** (8 GB is more comfortable). On Linux nothing to do.

### Check the ports are free

We will use ports **80, 443, 5432 and 15672** on your computer. If another program (Apache, a local PostgreSQL…) already uses one, Docker can't start.

```bash
$ for p in 80 443 5432 15672; do (ss -ltn 2>/dev/null || netstat -an) | grep -E "[:.]$p " >/dev/null && echo "PORT $p IS BUSY"; done
```
No output = all free. If 80/443 are busy, don't worry: in Step 4 you can switch to 8080/8443.

✅ **Checkpoint:** all version commands work, `hello-world` printed its message.

---

## Step 2 — GitHub: create the repo and invite the team

**Why:** all five of you share code through GitHub. The repo is the single source of truth.

1. On GitHub click **New repository**. Name: `ft_transcendence`. Choose **Private**. Tick **Add a README file**. Click **Create**.
2. **Settings → Collaborators** → **Add people** → invite your 3 teammates (role *Write*).
3. **Protect `main`** so nobody breaks it by accident: *Settings → Branches → Add branch ruleset* (or *Add rule*) for `main`:
   - ☑ **Require a pull request before merging** (with **1 approval**)
   - ☑ **Block force pushes**

   💡 *Meaning:* nobody can push straight to `main`; changes must go through a Pull Request that a teammate approves.
4. Clone it to your computer and make your own working branch:

```bash
$ git clone git@github.com:YOUR_NAME_OR_ORG/ft_transcendence.git
$ cd ft_transcendence
$ git checkout -b infra/foundation
```
**What these do:** `clone` = download the repo; `cd` = go into the folder; `checkout -b` = create and switch to a new branch named `infra/foundation`.

> `git@github.com:…` is the SSH address and needs an SSH key. No key yet? `ssh-keygen -t ed25519`, then paste the content of `~/.ssh/id_ed25519.pub` in GitHub → Settings → SSH and GPG keys. (Or use the `https://…` address and your token.)

✅ **Checkpoint:** `git status` prints `On branch infra/foundation`.

---

## Step 3 — Create the folders

Everything in this guide goes into the repo at a precise path. First create the empty folders:

```bash
$ mkdir -p \
    services/_template/src/lib services/_template/src/routes \
    frontend \
    tests-ui \
    scripts \
    infra/nginx/certs \
    infra/postgres/init \
    infra/frontend \
    backups
$ touch frontend/.gitkeep infra/nginx/certs/.gitkeep
```
**What this does:** `mkdir -p` creates folders (and parents). `.gitkeep` is an empty file that lets Git keep an otherwise empty folder.

The final layout (you'll fill it step by step):

```
ft_transcendence/
├── docker-compose.yml        ← describes all 11 containers (Step 11)
├── Makefile                  ← shortcuts: make up, make down… (Step 12)
├── .env.example              ← list of settings (committed)        (Step 4)
├── .env                      ← real settings + passwords (NOT committed)
├── services/
│   ├── _template/            ← skeleton copied to make the 6 services (Step 7)
│   ├── auth-service/   ┐
│   ├── user-service/   │  each has src/ (code), package.json, Dockerfile
│   ├── competition-service/
│   ├── match-service/  │
│   ├── stats-service/  │
│   └── chat-service/   ┘
├── frontend/                 ← the Angular project lives here (front-end dev)
├── tests-ui/                 ← plain HTML test pages (Step 10)
├── infra/
│   ├── nginx/                ← nginx config + certificates  (Steps 5, 9)
│   ├── postgres/init/        ← database setup script        (Step 6)
│   └── frontend/             ← how the front-end container runs (Step 8)
├── scripts/                  ← helper scripts
└── backups/                  ← (empty for now, reserved for later)
```

### Three safety files

**`.gitignore`** tells Git *which files to never upload*. The most important: `.env` (passwords!) and `node_modules` (huge, regenerated automatically).

#### File: `.gitignore`

```gitignore
# secrets and generated files
.env
*.key
*.crt
*.pem
!.env.example

infra/nginx/certs/*
!infra/nginx/certs/.gitkeep
backups/*
!backups/.gitkeep

# dependencies and build output
node_modules/
dist/
.angular/

# OS / editor noise
.DS_Store
.idea/
*.swp
```

**`.gitattributes`** forces Unix-style line endings. Without it, a teammate on Windows can get shell scripts that crash with `bad interpreter: ^M`.

#### File: `.gitattributes`

```gitattributes
* text=auto eol=lf
*.sh text eol=lf
Makefile text eol=lf
```

**`.dockerignore`** tells Docker which files to ignore when building images (keeps builds small and fast).

#### File: `.dockerignore`

```
**/node_modules
**/.git
**/.env
```

Save your work (a *commit* = a snapshot):

```bash
$ git add -A
$ git commit -m "chore: folders and ignore files"
```

---

## Step 4 — Passwords and settings (`.env`)

**The problem:** the database needs a password, the services need to know it, and it must not be on GitHub. **The solution:**

- `.env.example` — committed. It lists every setting name, with the value `__GENERATE__` where a random secret is needed.
- `.env` — created on each person's computer by a script that replaces every `__GENERATE__` with a random value. Everyone has *different* passwords and nobody ever types or shares one.

#### File: `.env.example`

```dotenv
# ============================================================
#  ft_transcendence — settings template
#  Create your real file with:  make init
#  Every __GENERATE__ becomes a random secret. NEVER commit .env
# ============================================================

# ---------- Ports on YOUR computer ----------
# If 80/443 are busy (or you use "rootless Docker"), use 8080 and 8443.
HTTP_PORT=80
HTTPS_PORT=443

# ---------- PostgreSQL (database) ----------
POSTGRES_DB=transcendence
POSTGRES_USER=postgres
POSTGRES_PASSWORD=__GENERATE__
# One password per service (letters/numbers only, they are used inside URLs)
AUTH_DB_PASSWORD=__GENERATE__
USERS_DB_PASSWORD=__GENERATE__
COMPETITION_DB_PASSWORD=__GENERATE__
MATCHES_DB_PASSWORD=__GENERATE__
STATS_DB_PASSWORD=__GENERATE__
CHAT_DB_PASSWORD=__GENERATE__
# Reserved for later (monitoring and backups). Unused for now,
# but created now so we never have to wipe the database later.
EXPORTER_DB_PASSWORD=__GENERATE__
BACKUP_DB_PASSWORD=__GENERATE__

# ---------- Redis ----------
REDIS_PASSWORD=__GENERATE__

# ---------- RabbitMQ ----------
RABBITMQ_DEFAULT_USER=transcendence
RABBITMQ_DEFAULT_PASS=__GENERATE__

# ---------- Login tokens (JWT) ----------
JWT_SECRET=__GENERATE__
JWT_EXPIRES_IN=15m
```

Now the script that creates `.env`:

#### File: `scripts/gen-env.sh`

```bash
#!/usr/bin/env bash
# Creates .env from .env.example, replacing every __GENERATE__ with a random value.
# Never overwrites an existing .env (so you can't lose your passwords by accident).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  echo "[gen-env] .env already exists -> leaving it untouched."
  exit 0
fi

command -v openssl >/dev/null || { echo "openssl is required"; exit 1; }

while IFS= read -r line || [ -n "$line" ]; do
  if [[ "$line" == *"__GENERATE__"* ]]; then
    echo "${line/__GENERATE__/$(openssl rand -hex 16)}"
  else
    echo "$line"
  fi
done < .env.example > .env

chmod 600 .env
echo "[gen-env] .env created with random secrets (permissions 600)."
```

**How the script works:** it reads `.env.example` line by line; if a line contains `__GENERATE__` it replaces it with 32 random characters from `openssl rand -hex 16`; everything else is copied unchanged. It refuses to overwrite an existing `.env`, so you can't lose your passwords by re-running it.

Run it and check:

```bash
$ chmod +x scripts/gen-env.sh        # make the script executable
$ ./scripts/gen-env.sh
$ grep -c '__GENERATE__' .env        # must print 0
$ git status --short                 # .env must NOT be listed (it's ignored)
```

If ports 80/443 are busy: open `.env` and change to `HTTP_PORT=8080` and `HTTPS_PORT=8443`.

✅ **Checkpoint:** `.env` exists with random values, and Git doesn't list it.

---

## Step 5 — HTTPS certificate

nginx will serve the site over HTTPS (login pages must never travel unencrypted). It needs a certificate. This script creates a self-signed one, valid one year, for the name `localhost`.

#### File: `scripts/gen-certs.sh`

```bash
#!/usr/bin/env bash
# Generates a self-signed certificate valid for localhost (365 days).
set -euo pipefail
cd "$(dirname "$0")/.."

DIR=infra/nginx/certs
if [ -f "$DIR/selfsigned.crt" ] && [ -f "$DIR/selfsigned.key" ]; then
  echo "[gen-certs] certificates already exist -> leaving them untouched."
  exit 0
fi

mkdir -p "$DIR"
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout "$DIR/selfsigned.key" \
  -out    "$DIR/selfsigned.crt" \
  -subj "/C=MA/O=ft_transcendence/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" 2>/dev/null

chmod 644 "$DIR/selfsigned.crt"
chmod 644 "$DIR/selfsigned.key"   # nginx container reads it; fine for a dev cert only
echo "[gen-certs] created $DIR/selfsigned.{crt,key}"
```

**What the `openssl` command does:** `req -x509` = create a self-signed certificate; `-newkey rsa:2048` = also generate a new private key; `-nodes` = don't protect the key with a password (so nginx can start unattended); `-subj` = identity fields; `-addext subjectAltName` = tell browsers it is valid for `localhost` and `127.0.0.1`.

```bash
$ chmod +x scripts/gen-certs.sh
$ ./scripts/gen-certs.sh
$ ls infra/nginx/certs         # selfsigned.crt  selfsigned.key (and .gitkeep)
```

> The first time you open the site, the browser warns "Your connection is not private". Click **Advanced → Proceed to localhost**. That's expected with a self-signed certificate. (`curl` needs the `-k` option to ignore it.)

✅ **Checkpoint:** both certificate files exist.

---

## Step 6 — The database setup script

**What happens:** the official PostgreSQL image, the very first time it starts with an empty data folder, runs every `.sh`/`.sql` file found in `/docker-entrypoint-initdb.d/`. We use this to create, for each service, a **schema** and a **role** (database user) that owns it.

Result:

| Service | Schema (folder of tables) | Role (user) |
|---|---|---|
| auth-service | `auth` | `auth_svc` |
| user-service | `users` | `users_svc` |
| competition-service | `competition` | `competition_svc` |
| match-service | `matches` | `matches_svc` |
| stats-service | `stats` | `stats_svc` |
| chat-service | `chat` | `chat_svc` |

Each role owns its schema and can't access the others → if the match developer tries `SELECT * FROM users.profiles`, PostgreSQL answers *permission denied*. This forces services to talk to each other through APIs/events, not through each other's tables. Developers can write `CREATE TABLE teams (...)` without a prefix: the table goes to *their own* schema automatically (`search_path`).

The two extra roles `exporter` and `backup` are not used today; they're for monitoring/backups later (see the last section) and creating them now avoids having to delete the database later.

#### File: `infra/postgres/init/01-schemas.sh`

```bash
#!/bin/bash
set -euo pipefail

psql_admin() {
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" "$@"
}

# create_service <schema> <role> <password>
create_service() {
  local schema="$1" role="$2" password="$3"
  echo ">> schema '${schema}' owned by role '${role}'"
  psql_admin <<EOSQL
CREATE ROLE ${role} LOGIN PASSWORD '${password}';
CREATE SCHEMA ${schema} AUTHORIZATION ${role};
ALTER ROLE ${role} SET search_path TO ${schema};
EOSQL
}

# Nobody gets implicit rights on the default 'public' schema.
psql_admin -c "REVOKE ALL ON SCHEMA public FROM PUBLIC;"

create_service auth        auth_svc        "$AUTH_DB_PASSWORD"
create_service users       users_svc       "$USERS_DB_PASSWORD"
create_service competition competition_svc "$COMPETITION_DB_PASSWORD"
create_service matches     matches_svc     "$MATCHES_DB_PASSWORD"
create_service stats       stats_svc       "$STATS_DB_PASSWORD"
create_service chat        chat_svc        "$CHAT_DB_PASSWORD"

echo ">> tooling roles"
psql_admin <<EOSQL
CREATE ROLE exporter LOGIN PASSWORD '${EXPORTER_DB_PASSWORD}';
GRANT pg_monitor TO exporter;
CREATE ROLE backup LOGIN PASSWORD '${BACKUP_DB_PASSWORD}';
GRANT pg_read_all_data TO backup;
EOSQL

echo ">> init done"
```

```bash
$ chmod +x infra/postgres/init/01-schemas.sh
```

> ⚠️ **Important to remember:** this script runs **only once**, when the database is created. If you change it later you must delete the database volume (`make reset`) for it to run again.

---
## Step 7 — The back-end service template

You will create **one** well-prepared Node.js (Express) project, then copy it 6 times (one per service). Each copy already does the boring-but-necessary things, so back-end devs only write business code.

**What every service gets for free:**

| Feature | What it means | Why it matters |
|---|---|---|
| `GET /health` | Answers 200 "ok" if the service **and its database/Redis/RabbitMQ connections** work (503 otherwise) | Docker uses it as healthcheck; you use it to see what's broken |
| `GET /metrics` | Technical numbers (requests, memory…) in Prometheus format | Not used today — it's what makes **adding monitoring later painless** |
| JSON logs on stdout | Every log line is a JSON object printed to the console | Not collected today — makes **adding log tools later painless**. `docker compose logs` already works |
| Database connection | `pg` library, using the `DATABASE_URL` given by Docker | Each service connects with its **own** role |
| Redis connection | Only if `REDIS_URL` exists | |
| RabbitMQ connection | Only if `RABBITMQ_URL` exists, plus a shared "exchange" called `ft.events` | |
| Graceful shutdown | Closes connections properly when stopped | |
| `GET <prefix>/ping` | Tiny test route | Proves the whole chain browser → nginx → service works |

💡 **Express** is the Node.js web framework: you declare routes like `router.get('/teams', handler)`.
💡 **`package.json`** lists the libraries (dependencies) a Node project needs. `npm install` downloads them into a `node_modules` folder.

#### File: `services/_template/package.json`

```json
{
  "name": "service-template",
  "version": "0.1.0",
  "private": true,
  "main": "src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "dev": "nodemon --legacy-watch src/index.js",
    "test": "echo \"no tests yet\" && exit 0"
  },
  "dependencies": {
    "amqplib": "^0.10.4",
    "express": "^4.19.2",
    "ioredis": "^5.4.1",
    "pg": "^8.12.0",
    "pino": "^9.3.2",
    "pino-http": "^10.2.0",
    "prom-client": "^15.1.3"
  },
  "devDependencies": {
    "nodemon": "^3.1.4"
  }
}
```

💡 *`dependencies`* are needed to run; *`devDependencies`* only while developing — `nodemon` is the tool that restarts the service when you save a file.

#### File: `services/_template/Dockerfile`

A **Dockerfile** = recipe to build the service's image. Line by line:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY src ./src
USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
```

- `FROM node:20-alpine` — start from an image that already contains Node 20 (alpine = a very small Linux).
- `WORKDIR /app` — all following commands happen in the `/app` folder inside the image.
- `COPY package*.json ./` then `RUN npm install` — install dependencies **before** copying the code. Docker caches each step; this way, changing your code doesn't re-download all libraries.
- `COPY src ./src` — copy the code.
- `USER node` — don't run as the all-powerful `root` user (safer).
- `CMD [...]` — the command that starts the service. (In development we replace it with `nodemon` in the compose file, to get hot reload.)

Create the file with exactly this content:

```bash
$ cat > services/_template/Dockerfile << 'EOF'
FROM node:20-alpine
WORKDIR /app

# Dependencies first: Docker caches this layer until package.json changes
COPY package*.json ./
RUN npm install

COPY src ./src

USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
EOF
```

#### File: `services/_template/.dockerignore`

```text
node_modules
npm-debug.log
```

### The code (`src/`)

Four small helper files, one route file, one main file.

#### File: `services/_template/src/lib/db.js`

*Creates a **pool** (a set of reusable database connections) from `DATABASE_URL` and offers `check()` for the health route.*

```js
'use strict';
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

async function check() {
  try {
    await pool.query('SELECT 1');
    return 'up';
  } catch (_err) {
    return 'down';
  }
}

module.exports = { pool, check };
```

#### File: `services/_template/src/lib/redis.js`

*Connects to Redis only if `REDIS_URL` is set (so user/competition/stats, which don't use Redis, don't try).*

```js
'use strict';
const Redis = require('ioredis');

const enabled = Boolean(process.env.REDIS_URL);
const client = enabled ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 3 }) : null;

async function check() {
  if (!enabled) return 'disabled';
  try {
    return (await client.ping()) === 'PONG' ? 'up' : 'down';
  } catch (_err) {
    return 'down';
  }
}

module.exports = { enabled, client, check };
```

#### File: `services/_template/src/lib/rabbit.js`

*Connects to RabbitMQ (retrying until it's ready) and gives you `publish(routingKey, payload)` to send an event. An **exchange** is RabbitMQ's sorting desk; ours is named `ft.events`, and a **routing key** like `match.goal_scored` is the label on each message. Consumers will use `await rabbit.ready` then `rabbit.getChannel()`.*

```js
'use strict';
const amqp = require('amqplib');

const enabled = Boolean(process.env.RABBITMQ_URL);
const EXCHANGE = 'ft.events'; // one topic exchange for the whole platform
let connection = null;
let channel = null;
let closing = false;
let markReady;
const ready = new Promise((resolve) => { markReady = resolve; }); // `await rabbit.ready` in consumers

async function connect() {
  if (!enabled) return;
  for (;;) {
    try {
      connection = await amqp.connect(process.env.RABBITMQ_URL);
      connection.on('error', () => {});
      connection.on('close', () => {
        connection = null;
        channel = null;
        if (!closing) setTimeout(connect, 3000);
      });
      channel = await connection.createChannel();
      await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
      markReady();
      return;
    } catch (_err) {
      await new Promise((r) => setTimeout(r, 3000)); // broker not ready yet -> retry
    }
  }
}

async function check() {
  if (!enabled) return 'disabled';
  return connection && channel ? 'up' : 'down';
}

// publish('match.goal_scored', { matchId: 1, ... })
function publish(routingKey, payload) {
  if (!channel) throw new Error('RabbitMQ channel not ready');
  return channel.publish(EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), {
    persistent: true,
    contentType: 'application/json',
  });
}

async function close() {
  closing = true;
  try { if (channel) await channel.close(); } catch (_e) { /* ignore */ }
  try { if (connection) await connection.close(); } catch (_e) { /* ignore */ }
}

module.exports = { enabled, EXCHANGE, ready, connect, check, publish, close, getChannel: () => channel };
```

#### File: `services/_template/src/routes/index.js`

***This is the file back-end devs start from.*** Routes written here are automatically available under the service's prefix (e.g. `/api/auth`).

```js
'use strict';
const { Router } = require('express');

const router = Router();

// GET <ROUTE_PREFIX>/ping  -> proves nginx -> service routing works end to end
router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

module.exports = router;
```

#### File: `services/_template/src/index.js`

*Main file: sets up JSON logging, metrics, `/health`, mounts the routes, handles errors and shutdown. Back-end devs rarely need to edit it.*

```js
'use strict';
const express = require('express');
const pino = require('pino');
const pinoHttp = require('pino-http');
const client = require('prom-client');

const db = require('./lib/db');
const redis = require('./lib/redis');
const rabbit = require('./lib/rabbit');
const routes = require('./routes');

const SERVICE = process.env.SERVICE_NAME || 'unnamed-service';
const PORT = Number(process.env.PORT || 3000);
const PREFIX = process.env.ROUTE_PREFIX || '/api/unnamed';

const logger = pino({ base: { service: SERVICE } });
const app = express();
app.disable('x-powered-by');
app.use(express.json());

// ---- structured request logs (JSON on stdout -> Filebeat -> Logstash -> Elasticsearch)
const quiet = new Set(['/health', '/metrics', `${PREFIX}/health`]);
app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => quiet.has(req.url) } }));

// ---- Prometheus metrics
client.collectDefaultMetrics();
const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});
app.use((req, res, next) => {
  const stop = httpDuration.startTimer();
  res.on('finish', () => {
    stop({
      method: req.method,
      route: req.route ? req.baseUrl + req.route.path : 'unmatched',
      status_code: res.statusCode,
    });
  });
  next();
});

app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

// ---- Health
async function health(_req, res) {
  const checks = { postgres: await db.check() };
  if (redis.enabled) checks.redis = await redis.check();
  if (rabbit.enabled) checks.rabbitmq = await rabbit.check();
  const ok = Object.values(checks).every((v) => v === 'up');
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'degraded',
    service: SERVICE,
    uptime: Math.round(process.uptime()),
    checks,
  });
}
app.get('/health', health);
app.get(`${PREFIX}/health`, health);

// ---- Business routes (devs: work in ./routes)
app.use(PREFIX, routes);

// ---- 404 + error handlers
app.use((req, res) => res.status(404).json({ error: 'not_found', path: req.originalUrl }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  req.log.error({ err }, 'unhandled error');
  res.status(500).json({ error: 'internal_error' });
});

// ---- Start / stop
const server = app.listen(PORT, () => logger.info({ port: PORT, prefix: PREFIX }, 'service listening'));
rabbit.connect(); // no-op when RABBITMQ_URL is not set

async function shutdown(signal) {
  logger.info({ signal }, 'shutting down');
  server.close(async () => {
    await db.pool.end().catch(() => {});
    if (redis.client) redis.client.disconnect();
    await rabbit.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
```

### Make the 6 real services

#### File: `scripts/init-services.sh`

```bash
#!/usr/bin/env bash
# Copies services/_template -> services/<name> for the 6 services (skips existing ones).
set -euo pipefail
cd "$(dirname "$0")/.."

SERVICES="auth-service user-service competition-service match-service stats-service chat-service"

for s in $SERVICES; do
  if [ -d "services/$s" ]; then
    echo "[init-services] services/$s exists -> skipped"
    continue
  fi
  cp -r services/_template "services/$s"
  sed -i.bak "s/\"service-template\"/\"$s\"/" "services/$s/package.json" && rm -f "services/$s/package.json.bak"
  echo "[init-services] created services/$s"
done
```

**What it does:** for each of the six names it copies the template folder and renames the package.

```bash
$ chmod +x scripts/init-services.sh
$ ./scripts/init-services.sh
$ ls services
# _template  auth-service  chat-service  competition-service  match-service  stats-service  user-service
```

**Optional but recommended** — create `package-lock.json` files (they freeze exact library versions so everybody gets the same). Needs Node installed on your computer:

```bash
$ for s in services/*-service; do (cd "$s" && npm install --package-lock-only --silent && echo "lock: $s"); done
```
No Node on your computer? Skip it; everything still works.

✅ **Checkpoint:** six service folders exist, each with `Dockerfile`, `package.json`, `src/`.

---

## Step 8 — The front-end container

The front-end developer will use **Angular**. We prepare a container that:

- **If there is no Angular project yet** → shows a friendly placeholder page (so the whole system works from day one).
- **If an Angular project exists in `frontend/`** → installs its libraries and runs the Angular **dev server** (`ng serve`) with live reload: save a file, the browser refreshes.

💡 *Dev server:* a program that compiles your Angular code on the fly and serves it on port 4200. Perfect for development, not for production (a production build would be compiled once into static files — a later concern).

#### File: `infra/frontend/placeholder.js`

*A 20-line web server in plain Node, used only when there's no Angular project yet.*

```js
'use strict';
const http = require('http');

const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>ft_transcendence</title></head>
<body style="font-family:sans-serif;max-width:640px;margin:3rem auto">
<h1>ft_transcendence</h1>
<p>The infrastructure works: you are seeing this page through <b>nginx → frontend container</b>.</p>
<p>The Angular project has not been created yet (the <code>frontend/</code> folder is empty).</p>
<ul>
  <li>Front-end dev: see "Front-end handbook" in the README.</li>
  <li>Back-end devs: open the <a href="/test/">HTML test pages</a>.</li>
</ul>
</body></html>`;

http
  .createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  })
  .listen(4200, () => console.log('[frontend] placeholder listening on 4200'));
```

#### File: `infra/frontend/entrypoint.sh`

*The "start button" of the container: it decides between placeholder and Angular.*

```sh
#!/bin/sh
set -e
cd /app

if [ ! -f package.json ]; then
  echo "[frontend] no package.json in ./frontend yet -> serving the placeholder page"
  exec node /placeholder.js
fi

# node_modules lives in a Docker volume. Install if empty, or if package.json changed.
if [ ! -f node_modules/.package-lock.json ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "[frontend] installing dependencies (npm install)..."
  npm install
fi

echo "[frontend] starting the Angular dev server"
exec npx ng serve --host 0.0.0.0 --port 4200 --poll 2000
```

**Understanding the `ng serve` options:** `--host 0.0.0.0` = accept connections from outside the container (default is "only from inside", which would make it unreachable); `--poll 2000` = check for file changes every 2 s (file-change notifications don't cross the Docker boundary on Mac/Windows, so we poll).

#### File: `infra/frontend/Dockerfile`

```dockerfile
FROM node:20-alpine
WORKDIR /app
ENV NG_CLI_ANALYTICS=false
COPY placeholder.js /placeholder.js
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
EXPOSE 4200
ENTRYPOINT ["/entrypoint.sh"]
```
(`NG_CLI_ANALYTICS=false` stops Angular asking a question that would freeze an unattended container.)

Create the three files exactly as above (copy/paste each into its path), then:

```bash
$ chmod +x infra/frontend/entrypoint.sh
$ node --check infra/frontend/placeholder.js 2>/dev/null; sh -n infra/frontend/entrypoint.sh && echo "syntax OK"
```

✅ **Checkpoint:** three files in `infra/frontend/`.

---

## Step 9 — nginx (the front door)

💡 **nginx** is a web server. Here it plays the **reverse proxy** (reception desk) role. Our config does these things:

1. Listens on port **80** (HTTP) and **443** (HTTPS, using the certificate from Step 5).
2. `/api/auth/…` → `auth-service`, `/api/users/…` → `user-service`, and so on (**table below**).
3. `/ws/chat/…` and `/ws/matches/…` → WebSocket connections to chat / match services.
4. `/test/…` → the plain HTML pages from the `tests-ui` folder.
5. Everything else (`/`) → the `frontend` container.

### The routing table — the contract between front-end and back-end

| Browser URL starts with | Goes to | Port inside the network |
|---|---|---|
| `/api/auth/` | `auth-service` | 3001 |
| `/api/users/` | `user-service` | 3002 |
| `/api/competitions/` | `competition-service` | 3003 |
| `/api/matches/` | `match-service` | 3004 |
| `/api/stats/` | `stats-service` | 3005 |
| `/api/chat/` | `chat-service` | 3006 |
| `/ws/chat/` (WebSocket) | `chat-service` | 3006 |
| `/ws/matches/` (WebSocket) | `match-service` | 3004 |
| `/test/` | static HTML files | — |
| anything else | `frontend` | 4200 |

**Important convention:** nginx forwards the URL **unchanged**. A request for `/api/auth/login` arrives at auth-service as `/api/auth/login`. That's why each service declares all its routes under its own prefix (the template does this for you with `ROUTE_PREFIX`).

#### File: `infra/nginx/default.conf`

```nginx
# Helper: used for WebSockets. If the browser asks to "Upgrade" the connection
# (HTTP -> WebSocket) we pass that on, otherwise we close normally.
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    # HTTP on 80 and HTTPS on 443 (same rules for both while developing)
    listen 80;
    listen 443 ssl;
    server_name _;

    ssl_certificate     /etc/nginx/certs/selfsigned.crt;
    ssl_certificate_key /etc/nginx/certs/selfsigned.key;

    server_tokens off;            # don't advertise the nginx version
    client_max_body_size 5m;      # max upload size (e.g. avatars)

    # Docker's built-in DNS (127.0.0.11) lets nginx turn "auth-service" into an IP.
    # Combined with the "set $up ..." trick below, nginx still starts if a service is
    # down and just answers "502 Bad Gateway" for that route, instead of crashing.
    resolver 127.0.0.11 valid=10s ipv6=off;

    add_header X-Content-Type-Options "nosniff" always;

    # Simple "is nginx alive?" URL used by tests
    location = /healthz {
        access_log off;
        default_type text/plain;
        return 200 "ok\n";
    }

    # ------------------------- API -------------------------
    location /api/auth/ {
        set $up http://auth-service:3001;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
    }
    location /api/users/ {
        set $up http://user-service:3002;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
    }
    location /api/competitions/ {
        set $up http://competition-service:3003;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
    }
    location /api/matches/ {
        set $up http://match-service:3004;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
    }
    location /api/stats/ {
        set $up http://stats-service:3005;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
    }
    location /api/chat/ {
        set $up http://chat-service:3006;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
    }

    # --------------------- WebSockets ----------------------
    location /ws/chat/ {
        set $up http://chat-service:3006;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
        proxy_read_timeout 3600s;    # keep long-lived connections open
    }
    location /ws/matches/ {
        set $up http://match-service:3004;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
        proxy_read_timeout 3600s;
    }

    # Any other /api/... URL = JSON "not found"
    location /api/ {
        default_type application/json;
        return 404 '{"error":"unknown_api_route"}';
    }

    # ------------------ Plain HTML test pages ---------------
    location = /test { return 301 /test/; }
    location /test/ {
        alias /usr/share/nginx/test/;
        index index.html;
        add_header Cache-Control "no-store" always;   # always show the latest edit
    }

    # ------------------ Everything else: Angular -------------
    location / {
        set $up http://frontend:4200;
        proxy_pass $up;
        include /etc/nginx/conf.d/proxy.inc;
    }
}
```

The `proxy.inc` file holds the headers every proxied request gets (so we don't repeat them 9 times). It is named `.inc`, not `.conf`, on purpose: nginx automatically loads every `*.conf` file in that folder as a full config, and this file is only a fragment.

#### File: `infra/nginx/proxy.inc`

```nginx
proxy_http_version 1.1;
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
# WebSocket support (harmless for normal requests). Also used by Angular live reload.
proxy_set_header Upgrade           $http_upgrade;
proxy_set_header Connection        $connection_upgrade;
proxy_connect_timeout 5s;
proxy_read_timeout    60s;
```

> Headers explained: `Host` = the site name the browser used; `X-Real-IP` / `X-Forwarded-For` = the visitor's real IP (otherwise services would see only nginx's IP); `X-Forwarded-Proto` = whether the visitor used http or https; `Upgrade`/`Connection` = WebSocket handshake.

Create the two files. (The compose file in Step 11 mounts both into the nginx container.)

---

## Step 10 — The HTML test pages

**Purpose:** back-end developers must be able to test their endpoints **before** the Angular front-end exists. These pages are *plain HTML — no CSS, no framework, no build step*. You edit a file, refresh the browser, done.

They are served by nginx at **https://localhost/test/** from the `tests-ui/` folder.

### How the pages work (read this, it makes editing trivial)

One shared file, `common.js`, adds three things to every page:

1. A **navigation bar** and a **token box** at the top. After login, your JWT token is saved automatically (in the browser) and added to every request as `Authorization: Bearer <token>`.
2. A function that makes any `<form class="api">` work by itself. You describe a request using HTML attributes:

```html
<form class="api" data-method="POST" data-path="/api/competitions/tournaments/{id}/registrations">
  Tournament id: <input name="id" value="1"><br>
  Team id: <input name="teamId" type="number" value="1"><br>
  <button>Send</button>
</form>
```
   - `data-method` — GET, POST, PUT, PATCH or DELETE.
   - `data-path` — the URL. `{id}` is replaced by the value of the input named `id`.
   - **All other inputs** become the JSON body (for POST/PUT/PATCH) or the query string (for GET/DELETE).
   - `type="number"` sends a real number, `type="checkbox"` sends `true/false`. Empty inputs are skipped. A `<textarea data-type="json">` is sent as raw JSON (arrays/objects).
3. A **response box** (`<pre id="output">`) that shows status code, time and the JSON answer.

To add a test for a new endpoint, a developer **copies a `<form>` block, changes `data-method`, `data-path` and the inputs**. That's it.

> ⚠️ The routes in the prefilled pages (like `/api/matches/{id}/goals`) are **suggestions** for what the endpoints could look like. Back-end devs adapt them to the real routes they build.

#### File: `tests-ui/common.js`

```js
'use strict';
(function () {
  var TOKEN_KEY = 'ft_test_token';
  var PAGES = [
    ['index.html', 'Home/health'], ['tester.html', 'Generic tester'], ['ws.html', 'WebSocket'],
    ['auth.html', 'auth'], ['users.html', 'users'], ['competitions.html', 'competitions'],
    ['matches.html', 'matches'], ['stats.html', 'stats'], ['chat.html', 'chat'],
  ];

  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { /* ignore */ } }

  function show(text) {
    var out = document.getElementById('output');
    if (out) out.textContent = text;
  }

  // Sends one request. Returns { status, ms, text, json }.
  async function callApi(method, path, body) {
    var headers = {};
    var token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    var opts = { method: method, headers: headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    var started = Date.now();
    var res = await fetch(path, opts);
    var text = await res.text();
    var json = null;
    try { json = JSON.parse(text); } catch (e) { /* not JSON */ }
    return { status: res.status, ms: Date.now() - started, text: text, json: json };
  }

  function format(method, path, r) {
    var pretty = r.json ? JSON.stringify(r.json, null, 2) : r.text;
    return method + ' ' + path + '\n=> HTTP ' + r.status + '  (' + r.ms + ' ms)\n\n' + pretty;
  }

  // If the server answered with a token (login), keep it for the next requests.
  function captureToken(r) {
    if (!r.json) return '';
    var t = r.json.token || r.json.accessToken || r.json.access_token;
    if (t) { setToken(t); refreshTokenBox(); return '\n\n[token saved automatically]'; }
    return '';
  }

  function refreshTokenBox() {
    var box = document.getElementById('tokenInput');
    var state = document.getElementById('tokenState');
    if (box) box.value = getToken();
    if (state) state.textContent = getToken() ? '(token set)' : '(no token)';
  }

  function buildNav() {
    var nav = document.getElementById('nav');
    if (!nav) return;
    var links = PAGES.map(function (p) { return '<a href="' + p[0] + '">' + p[1] + '</a>'; }).join(' | ');
    nav.innerHTML =
      '<b>ft_transcendence test pages</b><br>' + links + '<br><br>' +
      'Token: <input id="tokenInput" size="60"> ' +
      '<button type="button" id="tokenSave">Save</button> ' +
      '<button type="button" id="tokenClear">Clear</button> <span id="tokenState"></span><hr>';
    document.getElementById('tokenSave').onclick = function () { setToken(document.getElementById('tokenInput').value.trim()); refreshTokenBox(); };
    document.getElementById('tokenClear').onclick = function () { setToken(''); refreshTokenBox(); };
    refreshTokenBox();
  }

  // Makes every <form class="api"> work.
  function wireForms() {
    document.querySelectorAll('form.api').forEach(function (form) {
      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var method = (form.dataset.method || 'GET').toUpperCase();
        var path = form.dataset.path;
        var data = {};
        try {
          Array.prototype.forEach.call(form.elements, function (el) {
            if (!el.name || el.type === 'submit' || el.type === 'button') return;
            var v;
            if (el.type === 'checkbox') v = el.checked;
            else if (el.type === 'number') { if (el.value === '') return; v = Number(el.value); }
            else if (el.dataset.type === 'json') { if (el.value.trim() === '') return; v = JSON.parse(el.value); }
            else { if (el.value === '') return; v = el.value; }
            data[el.name] = v;
          });
        } catch (e) { show('Invalid JSON in a field: ' + e.message); return; }

        // {id} placeholders in the path are filled from inputs with the same name
        path = path.replace(/\{(\w+)\}/g, function (_m, key) {
          var val = data[key] === undefined ? '' : String(data[key]);
          delete data[key];
          return encodeURIComponent(val);
        });

        var body;
        if (method === 'GET' || method === 'DELETE') {
          var qs = new URLSearchParams(data).toString();
          if (qs) path += (path.indexOf('?') >= 0 ? '&' : '?') + qs;
        } else {
          body = data;
        }

        show('Sending ' + method + ' ' + path + ' ...');
        try {
          var r = await callApi(method, path, body);
          show(format(method, path, r) + captureToken(r));
        } catch (e) {
          show('Network error: ' + e.message);
        }
      });
    });
  }

  window.FT = { callApi: callApi, show: show, format: format, getToken: getToken };
  document.addEventListener('DOMContentLoaded', function () { buildNav(); wireForms(); });
})();
```

#### File: `tests-ui/index.html` — home + health dashboard

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Test pages</title></head>
<body>
<div id="nav"></div>

<h2>1. Is everything alive?</h2>
<p>Each button calls <code>GET /api/&lt;prefix&gt;/health</code> through nginx.
"degraded" means the service runs but one of its dependencies (database, Redis, RabbitMQ) is down.</p>
<button type="button" id="checkAll">Check ALL services</button>
<table border="1" cellpadding="4">
  <thead><tr><th>Service</th><th>Check</th><th>Result</th></tr></thead>
  <tbody id="rows"></tbody>
</table>

<h2>2. Pages</h2>
<ul>
  <li><a href="tester.html">Generic tester</a> — any method, any URL, any JSON body</li>
  <li><a href="ws.html">WebSocket tester</a> — chat and live matches</li>
  <li><a href="auth.html">auth</a>, <a href="users.html">users</a>, <a href="competitions.html">competitions</a>,
      <a href="matches.html">matches</a>, <a href="stats.html">stats</a>, <a href="chat.html">chat</a>
      — prefilled forms per service</li>
</ul>

<script src="common.js"></script>
<script>
  var SERVICES = [
    ['auth-service', '/api/auth'], ['user-service', '/api/users'],
    ['competition-service', '/api/competitions'], ['match-service', '/api/matches'],
    ['stats-service', '/api/stats'], ['chat-service', '/api/chat'],
  ];
  var tbody = document.getElementById('rows');

  function check(service, prefix, cell) {
    cell.textContent = '...';
    FT.callApi('GET', prefix + '/health').then(function (r) {
      var deps = r.json && r.json.checks ? JSON.stringify(r.json.checks) : '';
      cell.textContent = (r.status === 200 ? 'OK ' : 'PROBLEM ') + r.status + ' ' + deps;
    }).catch(function (e) { cell.textContent = 'UNREACHABLE: ' + e.message; });
  }

  SERVICES.forEach(function (s) {
    var tr = document.createElement('tr');
    tr.innerHTML = '<td>' + s[0] + '</td><td><button type="button">Check</button></td><td>-</td>';
    var cell = tr.children[2];
    tr.querySelector('button').onclick = function () { check(s[0], s[1], cell); };
    tbody.appendChild(tr);
    s.push(cell);
  });
  document.getElementById('checkAll').onclick = function () {
    SERVICES.forEach(function (s) { check(s[0], s[1], s[2]); });
  };
</script>
</body>
</html>
```

#### File: `tests-ui/tester.html` — generic tester (works for ANY endpoint)

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Generic API tester</title></head>
<body>
<div id="nav"></div>

<h2>Generic API tester</h2>
<p>Use this for any endpoint, even ones with no prefilled form. The token from the box above is sent automatically.</p>

<form id="f">
  Method:
  <select id="method">
    <option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option>
  </select>
  Path: <input id="path" size="60" value="/api/auth/ping">
  <br><br>
  JSON body (POST/PUT/PATCH):<br>
  <textarea id="body" rows="8" cols="80">{ }</textarea>
  <br><br>
  <button>Send</button>
</form>

<h3>Response</h3>
<pre id="output">(nothing sent yet)</pre>

<h3>Examples to try</h3>
<ul>
  <li>GET <code>/api/auth/ping</code> and GET <code>/api/matches/ping</code></li>
  <li>GET <code>/api/stats/health</code></li>
  <li>POST <code>/api/auth/login</code> with body <code>{"email":"alice@example.com","password":"Passw0rd!"}</code></li>
</ul>

<script src="common.js"></script>
<script>
  document.getElementById('f').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var method = document.getElementById('method').value;
    var path = document.getElementById('path').value.trim();
    var raw = document.getElementById('body').value.trim();
    var body;
    if (method !== 'GET' && method !== 'DELETE' && raw) {
      try { JSON.parse(raw); } catch (e) { FT.show('Body is not valid JSON: ' + e.message); return; }
      body = raw;
    }
    FT.show('Sending...');
    try {
      var r = await FT.callApi(method, path, body);
      var note = '';
      if (r.json && (r.json.token || r.json.accessToken || r.json.access_token)) {
        localStorage.setItem('ft_test_token', r.json.token || r.json.accessToken || r.json.access_token);
        note = '\n\n[token saved - reload the page to see it in the token box]';
      }
      FT.show(FT.format(method, path, r) + note);
    } catch (e) { FT.show('Network error: ' + e.message); }
  });
</script>
</body>
</html>
```

#### File: `tests-ui/ws.html` — WebSocket tester (chat and live matches)

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>WebSocket tester</title></head>
<body>
<div id="nav"></div>

<h2>WebSocket tester</h2>
<p>A WebSocket is a permanent two-way connection (used for chat and live match events).</p>

<form id="f">
  Preset:
  <select id="preset">
    <option value="/ws/chat/">chat-service (/ws/chat/)</option>
    <option value="/ws/matches/">match-service (/ws/matches/)</option>
  </select>
  <br>
  Path: <input id="path" size="40" value="/ws/chat/">
  <label><input type="checkbox" id="useToken"> add <code>?token=&lt;saved token&gt;</code> to the URL</label>
  <br><br>
  <button type="button" id="connect">Connect</button>
  <button type="button" id="disconnect">Disconnect</button>
  <span id="state">(disconnected)</span>
  <br><br>
  Message to send (text, usually JSON):<br>
  <textarea id="msg" rows="4" cols="70">{"type":"message","room":"1","content":"hello"}</textarea><br>
  <button type="button" id="send">Send</button>
</form>

<h3>Log</h3>
<button type="button" id="clear">Clear log</button>
<pre id="log"></pre>

<script src="common.js"></script>
<script>
  var ws = null;
  var logEl = document.getElementById('log');
  var stateEl = document.getElementById('state');
  function log(line) { logEl.textContent += new Date().toLocaleTimeString() + '  ' + line + '\n'; }

  document.getElementById('preset').onchange = function () { document.getElementById('path').value = this.value; };

  document.getElementById('connect').onclick = function () {
    if (ws) { log('already connected - disconnect first'); return; }
    var path = document.getElementById('path').value.trim();
    if (document.getElementById('useToken').checked) {
      path += (path.indexOf('?') >= 0 ? '&' : '?') + 'token=' + encodeURIComponent(FT.getToken());
    }
    var url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + path;
    log('connecting to ' + url + ' ...');
    ws = new WebSocket(url);
    ws.onopen = function () { stateEl.textContent = '(connected)'; log('CONNECTED'); };
    ws.onmessage = function (e) { log('<= ' + e.data); };
    ws.onerror = function () { log('ERROR (is the service implementing a WebSocket server on this path?)'); };
    ws.onclose = function (e) { stateEl.textContent = '(disconnected)'; log('CLOSED code=' + e.code); ws = null; };
  };
  document.getElementById('disconnect').onclick = function () { if (ws) ws.close(); };
  document.getElementById('send').onclick = function () {
    if (!ws || ws.readyState !== 1) { log('not connected'); return; }
    var text = document.getElementById('msg').value;
    ws.send(text);
    log('=> ' + text);
  };
  document.getElementById('clear').onclick = function () { logEl.textContent = ''; };
</script>
</body>
</html>
```

### The six service pages

Each page = nav + a few prefilled forms + the shared response box. **Reminder: routes are suggestions, adapt them.**

#### File: `tests-ui/auth.html`

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>auth-service</title></head>
<body>
<div id="nav"></div>
<h2>auth-service</h2>
<p>Tip: after a successful <b>login</b>, if the answer contains <code>token</code>, <code>accessToken</code> or <code>access_token</code>, it is saved automatically.</p>

<form class="api" data-method="GET" data-path="/api/auth/ping">
  <h3>Ping — GET /api/auth/ping</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/auth/register">
  <h3>Register — POST /api/auth/register</h3>
  Username: <input name="username" value="alice"><br>
  Email: <input name="email" value="alice@example.com"><br>
  Password: <input name="password" type="password" value="Passw0rd!"><br>
  <button>Register</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/auth/login">
  <h3>Login — POST /api/auth/login</h3>
  Email: <input name="email" value="alice@example.com"><br>
  Password: <input name="password" type="password" value="Passw0rd!"><br>
  <button>Login</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/auth/me">
  <h3>Who am I? — GET /api/auth/me (needs token)</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/auth/logout">
  <h3>Logout — POST /api/auth/logout</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/auth/users/{userId}/role">
  <h3>Admin: change a user's role — POST /api/auth/users/{userId}/role</h3>
  User id: <input name="userId" value="1"><br>
  Role:
  <select name="role"><option>user</option><option>moderator</option><option>admin</option></select><br>
  <button>Send</button>
</form>

<h3>Response</h3>
<pre id="output">(nothing sent yet)</pre>
<script src="common.js"></script>
</body>
</html>
```

#### File: `tests-ui/users.html`

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>user-service</title></head>
<body>
<div id="nav"></div>
<h2>user-service</h2>

<form class="api" data-method="GET" data-path="/api/users/ping">
  <h3>Ping — GET /api/users/ping</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/users">
  <h3>Search users — GET /api/users?search=...</h3>
  Search: <input name="search" value="ali"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/users/{id}">
  <h3>Get a profile — GET /api/users/{id}</h3>
  User id: <input name="id" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="PATCH" data-path="/api/users/{id}">
  <h3>Update a profile — PATCH /api/users/{id}</h3>
  User id: <input name="id" value="1"><br>
  Display name: <input name="displayName" value="Alice"><br>
  Bio: <input name="bio" size="50" value="I love football"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/users/{id}/friend-requests">
  <h3>Send friend request — POST /api/users/{id}/friend-requests</h3>
  Send to user id: <input name="id" value="2"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/users/friend-requests/{requestId}/accept">
  <h3>Accept friend request — POST /api/users/friend-requests/{requestId}/accept</h3>
  Request id: <input name="requestId" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/users/{id}/status">
  <h3>Online status — GET /api/users/{id}/status</h3>
  User id: <input name="id" value="1"><br>
  <button>Send</button>
</form>

<h3>Response</h3>
<pre id="output">(nothing sent yet)</pre>
<script src="common.js"></script>
</body>
</html>
```

#### File: `tests-ui/competitions.html`

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>competition-service</title></head>
<body>
<div id="nav"></div>
<h2>competition-service</h2>
<p>Typical flow: admin creates + approves a tournament → a user creates a team → the team applies → admin accepts → brackets appear.</p>

<form class="api" data-method="GET" data-path="/api/competitions/ping">
  <h3>Ping — GET /api/competitions/ping</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/competitions/tournaments">
  <h3>Admin: create tournament — POST /api/competitions/tournaments</h3>
  Name: <input name="name" value="Summer Cup"><br>
  Start date: <input name="startDate" type="date" value="2026-12-01"><br>
  End date: <input name="endDate" type="date" value="2026-12-20"><br>
  Max teams: <input name="maxTeams" type="number" value="8"><br>
  <button>Create</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/competitions/tournaments">
  <h3>List tournaments — GET /api/competitions/tournaments</h3>
  Status filter: <input name="status" value=""> (e.g. approved)<br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/competitions/tournaments/{id}">
  <h3>Get one tournament — GET /api/competitions/tournaments/{id}</h3>
  Tournament id: <input name="id" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/competitions/tournaments/{id}/approve">
  <h3>Admin: approve tournament — POST /api/competitions/tournaments/{id}/approve</h3>
  Tournament id: <input name="id" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/competitions/teams">
  <h3>Create a team — POST /api/competitions/teams</h3>
  Team name: <input name="name" value="Red Lions"><br>
  <button>Create</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/competitions/tournaments/{id}/registrations">
  <h3>Team applies to a tournament — POST /api/competitions/tournaments/{id}/registrations</h3>
  Tournament id: <input name="id" value="1"><br>
  Team id: <input name="teamId" type="number" value="1"><br>
  <button>Apply</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/competitions/registrations/{registrationId}/approve">
  <h3>Admin: accept an application — POST /api/competitions/registrations/{registrationId}/approve</h3>
  Registration id: <input name="registrationId" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/competitions/tournaments/{id}/moderators">
  <h3>Admin: give a user moderator rights on this tournament — POST .../{id}/moderators</h3>
  Tournament id: <input name="id" value="1"><br>
  User id: <input name="userId" type="number" value="2"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/competitions/tournaments/{id}/bracket">
  <h3>Bracket / standings — GET /api/competitions/tournaments/{id}/bracket</h3>
  Tournament id: <input name="id" value="1"><br>
  <button>Send</button>
</form>

<h3>Response</h3>
<pre id="output">(nothing sent yet)</pre>
<script src="common.js"></script>
</body>
</html>
```

#### File: `tests-ui/matches.html`

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>match-service</title></head>
<body>
<div id="nav"></div>
<h2>match-service</h2>
<p>Moderators of a tournament update the score, goal scorers and substitutions. For live updates, see the <a href="ws.html">WebSocket tester</a> (preset <code>/ws/matches/</code>).</p>

<form class="api" data-method="GET" data-path="/api/matches/ping">
  <h3>Ping — GET /api/matches/ping</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/matches">
  <h3>List matches — GET /api/matches?tournamentId=...</h3>
  Tournament id: <input name="tournamentId" value="1"><br>
  Status: <input name="status" value=""> (scheduled / live / finished)<br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/matches/{id}">
  <h3>Get one match — GET /api/matches/{id}</h3>
  Match id: <input name="id" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/matches/{id}/start">
  <h3>Moderator: start match — POST /api/matches/{id}/start</h3>
  Match id: <input name="id" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="PATCH" data-path="/api/matches/{id}/score">
  <h3>Moderator: set score — PATCH /api/matches/{id}/score</h3>
  Match id: <input name="id" value="1"><br>
  Home score: <input name="homeScore" type="number" value="1"><br>
  Away score: <input name="awayScore" type="number" value="0"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/matches/{id}/goals">
  <h3>Moderator: add a goal — POST /api/matches/{id}/goals</h3>
  Match id: <input name="id" value="1"><br>
  Team id: <input name="teamId" type="number" value="1"><br>
  Scorer (player id): <input name="playerId" type="number" value="10"><br>
  Assist (player id, optional): <input name="assistPlayerId" type="number"><br>
  Minute: <input name="minute" type="number" value="23"><br>
  Own goal: <input name="ownGoal" type="checkbox"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/matches/{id}/substitutions">
  <h3>Moderator: substitution — POST /api/matches/{id}/substitutions</h3>
  Match id: <input name="id" value="1"><br>
  Team id: <input name="teamId" type="number" value="1"><br>
  Player out: <input name="playerOutId" type="number" value="10"><br>
  Player in: <input name="playerInId" type="number" value="14"><br>
  Minute: <input name="minute" type="number" value="60"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/matches/{id}/finish">
  <h3>Moderator: finish match — POST /api/matches/{id}/finish</h3>
  Match id: <input name="id" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/matches/{id}/events">
  <h3>Match timeline — GET /api/matches/{id}/events</h3>
  Match id: <input name="id" value="1"><br>
  <button>Send</button>
</form>

<h3>Response</h3>
<pre id="output">(nothing sent yet)</pre>
<script src="common.js"></script>
</body>
</html>
```

#### File: `tests-ui/stats.html`

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>stats-service</title></head>
<body>
<div id="nav"></div>
<h2>stats-service</h2>
<p>Statistics are computed from events published by other services (e.g. <code>match.goal_scored</code>) — so first create goals in the <a href="matches.html">matches page</a>.</p>

<form class="api" data-method="GET" data-path="/api/stats/ping">
  <h3>Ping — GET /api/stats/ping</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/stats/players/{id}">
  <h3>Player stats — GET /api/stats/players/{id}</h3>
  Player id: <input name="id" value="10"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/stats/teams/{id}">
  <h3>Team stats — GET /api/stats/teams/{id}</h3>
  Team id: <input name="id" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/stats/tournaments/{id}">
  <h3>Tournament stats — GET /api/stats/tournaments/{id}</h3>
  Tournament id: <input name="id" value="1"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/stats/tournaments/{id}/top-scorers">
  <h3>Top scorers — GET /api/stats/tournaments/{id}/top-scorers</h3>
  Tournament id: <input name="id" value="1"><br>
  Limit: <input name="limit" type="number" value="10"><br>
  <button>Send</button>
</form>

<h3>Response</h3>
<pre id="output">(nothing sent yet)</pre>
<script src="common.js"></script>
</body>
</html>
```

#### File: `tests-ui/chat.html`

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>chat-service</title></head>
<body>
<div id="nav"></div>
<h2>chat-service</h2>
<p>HTTP routes below cover history and management. Live messages travel over WebSocket: use the <a href="ws.html">WebSocket tester</a> (preset <code>/ws/chat/</code>) — open it in two browser tabs to simulate two users.</p>

<form class="api" data-method="GET" data-path="/api/chat/ping">
  <h3>Ping — GET /api/chat/ping</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/chat/rooms">
  <h3>My rooms — GET /api/chat/rooms</h3>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/chat/rooms">
  <h3>Create a room — POST /api/chat/rooms</h3>
  Type:
  <select name="type"><option>private</option><option>team</option></select><br>
  Other user id (private chat): <input name="userId" type="number" value="2"><br>
  Team id (team chat): <input name="teamId" type="number"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="GET" data-path="/api/chat/rooms/{roomId}/messages">
  <h3>Message history — GET /api/chat/rooms/{roomId}/messages</h3>
  Room id: <input name="roomId" value="1"><br>
  Limit: <input name="limit" type="number" value="50"><br>
  <button>Send</button>
</form>
<hr>
<form class="api" data-method="POST" data-path="/api/chat/rooms/{roomId}/messages">
  <h3>Send a message (HTTP) — POST /api/chat/rooms/{roomId}/messages</h3>
  Room id: <input name="roomId" value="1"><br>
  Content: <input name="content" size="60" value="Hello team!"><br>
  <button>Send</button>
</form>

<h3>Response</h3>
<pre id="output">(nothing sent yet)</pre>
<script src="common.js"></script>
</body>
</html>
```

✅ **Checkpoint:** `tests-ui/` contains `common.js`, `index.html`, `tester.html`, `ws.html`, `auth.html`, `users.html`, `competitions.html`, `matches.html`, `stats.html`, `chat.html` (10 files).

---
## Step 11 — `docker-compose.yml` (the heart of everything)

This single file describes **all 11 containers and the network**. Copy it, then read the explanation below — understanding this file means understanding the whole project.

#### File: `docker-compose.yml`

```yaml
name: ft_transcendence

# ------------------------------------------------------------------
# Reusable blocks ("anchors"): written once, reused below with *name
# ------------------------------------------------------------------
x-logging: &logging
  driver: json-file
  options:
    max-size: "10m"      # rotate log files so they never fill your disk
    max-file: "3"

x-service-urls: &service-urls      # addresses of the other services (inside the network)
  AUTH_SERVICE_URL: http://auth-service:3001
  USER_SERVICE_URL: http://user-service:3002
  COMPETITION_SERVICE_URL: http://competition-service:3003
  MATCH_SERVICE_URL: http://match-service:3004
  STATS_SERVICE_URL: http://stats-service:3005
  CHAT_SERVICE_URL: http://chat-service:3006

x-node-service: &node-service      # settings shared by the 6 back-end services
  restart: unless-stopped
  init: true
  networks: [ft-net]
  logging: *logging
  # Development: restart automatically when a file in src/ changes
  command: ["npx", "nodemon", "--legacy-watch", "src/index.js"]
  healthcheck:
    test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:$${PORT}/health >/dev/null || exit 1"]
    interval: 10s
    timeout: 3s
    retries: 5
    start_period: 20s

# ------------------------------------------------------------------
# THE network that links everything
# ------------------------------------------------------------------
networks:
  ft-net:
    name: ft-net

# ------------------------------------------------------------------
# Volumes: data that survives restarts
# ------------------------------------------------------------------
volumes:
  postgres_data:
  redis_data:
  rabbitmq_data:
  frontend_node_modules:

services:
  # ===============================================================
  #  THE FRONT DOOR
  # ===============================================================
  nginx:
    image: nginx:1.27-alpine
    restart: unless-stopped
    ports:
      - "${HTTP_PORT:-80}:80"
      - "${HTTPS_PORT:-443}:443"
    volumes:
      - ./infra/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro
      - ./infra/nginx/proxy.inc:/etc/nginx/conf.d/proxy.inc:ro
      - ./infra/nginx/certs:/etc/nginx/certs:ro
      - ./tests-ui:/usr/share/nginx/test:ro
    networks: [ft-net]
    logging: *logging
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1"]
      interval: 10s
      timeout: 3s
      retries: 5

  # ===============================================================
  #  FRONT-END (Angular dev server, or a placeholder page)
  # ===============================================================
  frontend:
    build: ./infra/frontend
    restart: unless-stopped
    volumes:
      - ./frontend:/app                            # your code (shared with the container)
      - frontend_node_modules:/app/node_modules    # libraries stay inside Docker
    networks: [ft-net]
    logging: *logging
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:4200/ >/dev/null || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 10
      start_period: 180s       # first npm install + Angular compile can be slow

  # ===============================================================
  #  BACK-END SERVICES (Express.js), one container each
  # ===============================================================
  auth-service:
    <<: *node-service
    build: ./services/auth-service
    volumes: ["./services/auth-service/src:/app/src"]
    environment:
      <<: *service-urls
      NODE_ENV: development
      SERVICE_NAME: auth-service
      PORT: "3001"
      ROUTE_PREFIX: /api/auth
      DATABASE_URL: postgresql://auth_svc:${AUTH_DB_PASSWORD}@postgres:5432/${POSTGRES_DB}
      REDIS_URL: redis://:${REDIS_PASSWORD}@redis:6379
      JWT_SECRET: ${JWT_SECRET}
      JWT_EXPIRES_IN: ${JWT_EXPIRES_IN:-15m}
    depends_on:
      postgres: { condition: service_healthy }
      redis:    { condition: service_healthy }

  user-service:
    <<: *node-service
    build: ./services/user-service
    volumes: ["./services/user-service/src:/app/src"]
    environment:
      <<: *service-urls
      NODE_ENV: development
      SERVICE_NAME: user-service
      PORT: "3002"
      ROUTE_PREFIX: /api/users
      DATABASE_URL: postgresql://users_svc:${USERS_DB_PASSWORD}@postgres:5432/${POSTGRES_DB}
      JWT_SECRET: ${JWT_SECRET}
    depends_on:
      postgres: { condition: service_healthy }

  competition-service:
    <<: *node-service
    build: ./services/competition-service
    volumes: ["./services/competition-service/src:/app/src"]
    environment:
      <<: *service-urls
      NODE_ENV: development
      SERVICE_NAME: competition-service
      PORT: "3003"
      ROUTE_PREFIX: /api/competitions
      DATABASE_URL: postgresql://competition_svc:${COMPETITION_DB_PASSWORD}@postgres:5432/${POSTGRES_DB}
      RABBITMQ_URL: amqp://${RABBITMQ_DEFAULT_USER}:${RABBITMQ_DEFAULT_PASS}@rabbitmq:5672
      JWT_SECRET: ${JWT_SECRET}
    depends_on:
      postgres: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }

  match-service:
    <<: *node-service
    build: ./services/match-service
    volumes: ["./services/match-service/src:/app/src"]
    environment:
      <<: *service-urls
      NODE_ENV: development
      SERVICE_NAME: match-service
      PORT: "3004"
      ROUTE_PREFIX: /api/matches
      DATABASE_URL: postgresql://matches_svc:${MATCHES_DB_PASSWORD}@postgres:5432/${POSTGRES_DB}
      REDIS_URL: redis://:${REDIS_PASSWORD}@redis:6379
      RABBITMQ_URL: amqp://${RABBITMQ_DEFAULT_USER}:${RABBITMQ_DEFAULT_PASS}@rabbitmq:5672
      JWT_SECRET: ${JWT_SECRET}
    depends_on:
      postgres: { condition: service_healthy }
      redis:    { condition: service_healthy }
      rabbitmq: { condition: service_healthy }

  stats-service:
    <<: *node-service
    build: ./services/stats-service
    volumes: ["./services/stats-service/src:/app/src"]
    environment:
      <<: *service-urls
      NODE_ENV: development
      SERVICE_NAME: stats-service
      PORT: "3005"
      ROUTE_PREFIX: /api/stats
      DATABASE_URL: postgresql://stats_svc:${STATS_DB_PASSWORD}@postgres:5432/${POSTGRES_DB}
      RABBITMQ_URL: amqp://${RABBITMQ_DEFAULT_USER}:${RABBITMQ_DEFAULT_PASS}@rabbitmq:5672
      JWT_SECRET: ${JWT_SECRET}
    depends_on:
      postgres: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }

  chat-service:
    <<: *node-service
    build: ./services/chat-service
    volumes: ["./services/chat-service/src:/app/src"]
    environment:
      <<: *service-urls
      NODE_ENV: development
      SERVICE_NAME: chat-service
      PORT: "3006"
      ROUTE_PREFIX: /api/chat
      DATABASE_URL: postgresql://chat_svc:${CHAT_DB_PASSWORD}@postgres:5432/${POSTGRES_DB}
      REDIS_URL: redis://:${REDIS_PASSWORD}@redis:6379
      JWT_SECRET: ${JWT_SECRET}
    depends_on:
      postgres: { condition: service_healthy }
      redis:    { condition: service_healthy }

  # ===============================================================
  #  DATA & MESSAGING
  # ===============================================================
  postgres:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      AUTH_DB_PASSWORD: ${AUTH_DB_PASSWORD}
      USERS_DB_PASSWORD: ${USERS_DB_PASSWORD}
      COMPETITION_DB_PASSWORD: ${COMPETITION_DB_PASSWORD}
      MATCHES_DB_PASSWORD: ${MATCHES_DB_PASSWORD}
      STATS_DB_PASSWORD: ${STATS_DB_PASSWORD}
      CHAT_DB_PASSWORD: ${CHAT_DB_PASSWORD}
      EXPORTER_DB_PASSWORD: ${EXPORTER_DB_PASSWORD}
      BACKUP_DB_PASSWORD: ${BACKUP_DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./infra/postgres/init:/docker-entrypoint-initdb.d:ro
    ports:
      - "127.0.0.1:5432:5432"      # only YOUR computer can connect (DBeaver, psql...)
    networks: [ft-net]
    logging: *logging
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 10

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    command: ["redis-server", "--requirepass", "${REDIS_PASSWORD}", "--appendonly", "yes"]
    environment:
      REDISCLI_AUTH: ${REDIS_PASSWORD}     # lets "redis-cli" inside the container log in automatically
    volumes:
      - redis_data:/data
    networks: [ft-net]
    logging: *logging
    healthcheck:
      test: ["CMD-SHELL", "redis-cli ping | grep -q PONG"]
      interval: 5s
      timeout: 3s
      retries: 10

  rabbitmq:
    image: rabbitmq:3.13-management-alpine
    restart: unless-stopped
    hostname: rabbitmq
    environment:
      RABBITMQ_DEFAULT_USER: ${RABBITMQ_DEFAULT_USER}
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_DEFAULT_PASS}
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
    ports:
      - "127.0.0.1:15672:15672"    # web admin page, only from your computer
    networks: [ft-net]
    logging: *logging
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 15s
      timeout: 10s
      retries: 10
      start_period: 30s
```

### Explanation, block by block

**`name: ft_transcendence`** — the *project name*. Docker prefixes container names with it (e.g. `ft_transcendence-postgres-1`) so they're easy to recognise.

**`x-...: &something` blocks ("anchors")** — YAML lets you write a block once with `&name` and reuse it with `*name` (or merge it with `<<: *name`). Without this, the six services would repeat the same 15 lines. Names starting with `x-` are ignored by Docker; they're just storage for reusable pieces.

**`networks: ft-net`** — creates the one private network. Every container lists `networks: [ft-net]` so all 11 can reach each other **by name** (`postgres`, `redis`, `auth-service`…). Docker has a built-in "phone book" (DNS) for this.

**`volumes:`** — declares four named volumes. `postgres_data` keeps your database safe when containers are deleted; same idea for Redis and RabbitMQ. `frontend_node_modules` keeps Angular's libraries inside Docker (see below).

**Each service has these common keys:**

| Key | Meaning |
|---|---|
| `image:` | Use a ready-made image from Docker Hub (nginx, postgres, redis, rabbitmq) |
| `build:` | Instead, build an image from a Dockerfile in this folder (our services and the frontend) |
| `restart: unless-stopped` | If the container crashes, Docker restarts it |
| `ports: "A:B"` | Port mapping: your computer's port A → container's port B. `127.0.0.1:` in front = reachable only from your own computer (not from other machines on the Wi-Fi) |
| `volumes:` | Either a named volume (`postgres_data:/var/lib/...`) or a bind mount (`./folder:/path`) |
| `environment:` | Environment variables given to the program (`${NAME}` is replaced by the value in your `.env`; `${NAME:-x}` means "default x if missing") |
| `depends_on … service_healthy` | Don't start this container until the other one is **healthy** (really ready) |
| `healthcheck:` | The test Docker runs every few seconds. `$${PORT}` — the doubled `$$` means "a `$` to be evaluated *inside* the container"; a single `$` would be replaced by Docker Compose from `.env` |
| `init: true` | Adds a tiny supervisor so `Ctrl+C` / `docker stop` shuts the service down cleanly |

**The back-end services' special lines:**
- `volumes: ["./services/auth-service/src:/app/src"]` — a **bind mount**: your `src` folder *is* the container's `/app/src`. Save a file → the container sees it instantly → `nodemon` restarts the service. (Only `src/` is shared because the libraries — `node_modules` — are installed *inside the image*; sharing the whole folder would hide them.)
- `command: [...nodemon...]` — overrides the Dockerfile's `node src/index.js` with the auto-restarting version.
- `DATABASE_URL: postgresql://auth_svc:PASSWORD@postgres:5432/transcendence` — notice the host is **`postgres`** (the container name), not `localhost`. Inside a container, `localhost` means *itself*.

**The `frontend` container:** `./frontend:/app` shares your Angular project, and `frontend_node_modules:/app/node_modules` stores the libraries in a Docker volume. Why? Libraries installed on a Mac/Windows host can contain native parts that don't work inside Linux containers. This way the container installs its own and your host folder stays clean. Docker creates an empty `frontend/node_modules` folder on your computer as a mount point — it's git-ignored, ignore it.

**Which service uses Redis / RabbitMQ?** Following your architecture diagram — Redis: auth, match, chat. RabbitMQ: competition, match, stats. A service that doesn't get `REDIS_URL` simply doesn't connect. If the team later decides user-service also needs Redis, add one `REDIS_URL` line and one `depends_on` line to it.

---

## Step 12 — The `Makefile` (shortcuts)

`make something` runs a prepared command. This file uses `.RECIPEPREFIX := >` so lines start with `>` instead of an invisible TAB character (a classic source of errors when copy-pasting).

**Design for the future:** `make up-all` automatically includes **any file named `docker-compose.<something>.yml`** you add later (monitoring, logging…). You'll never need to edit the Makefile to add them.

#### File: `Makefile`

```make
.RECIPEPREFIX := >
.DEFAULT_GOAL := help

BASE_FILE  := -f docker-compose.yml
EXTRA      := $(foreach f,$(sort $(wildcard docker-compose.*.yml)),-f $(f))
DC         := docker compose $(BASE_FILE)
DC_ALL     := docker compose $(BASE_FILE) $(EXTRA)

.PHONY: help init up up-all down restart build ps logs test psql redis-cli reset fclean

help: ## Show this help
> @echo "ft_transcendence - available commands:"
> @grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-11s %s\n", $$1, $$2}'

init: ## First-time setup: .env, HTTPS certificate, service folders
> @./scripts/gen-env.sh
> @./scripts/gen-certs.sh
> @./scripts/init-services.sh

up: ## Build and start the 11 core containers
> $(DC) up -d --build --wait --wait-timeout 300

up-all: ## Start core + every docker-compose.<name>.yml you added (monitoring...)
> $(DC_ALL) up -d --build --wait --wait-timeout 600

down: ## Stop everything (your database data is kept)
> $(DC_ALL) down --remove-orphans

restart: ## Restart one service:  make restart s=auth-service
> $(DC_ALL) restart $(s)

build: ## Rebuild an image (after changing package.json):  make build s=auth-service
> $(DC_ALL) build $(s)

ps: ## Show containers and their health
> $(DC_ALL) ps

logs: ## Follow logs:  make logs s=auth-service   (without s= : all)
> $(DC_ALL) logs -f --tail=100 $(s)

test: ## Run the automatic checks (stack must be running)
> ./scripts/smoke-test.sh

psql: ## Open a SQL shell in the database (as superuser)
> $(DC) exec postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

redis-cli: ## Open a Redis shell (already logged in)
> $(DC) exec redis redis-cli

reset: ## DELETE ALL DATA and start again
> $(DC_ALL) down -v --remove-orphans
> $(MAKE) up

fclean: ## Stop everything and delete containers, data and built images
> $(DC_ALL) down -v --remove-orphans --rmi local
```

```bash
$ make help       # prints every command with a description
```

**Reading the Makefile:**
- `wildcard docker-compose.*.yml` — lists files such as `docker-compose.monitoring.yml`; `foreach` turns each into `-f file`.
- `docker compose -f a.yml -f b.yml up` — Docker **merges** several compose files into one project: that is exactly how monitoring will plug into the same network later.
- `up -d` — start in the **d**etached background. `--build` — rebuild images if needed. `--wait` — don't return until everything is healthy.
- `down -v` — the `-v` also deletes **v**olumes = your data.

---

## Step 13 — The automatic test script

Instead of clicking around, one script checks the important things and prints `PASS` / `FAIL`. Run it after every change to the infrastructure. It is also how you prove "everything works".

#### File: `scripts/smoke-test.sh`

```bash
#!/usr/bin/env bash
# Exit code 0 = everything fine, 1 = at least one check failed.
set -uo pipefail
cd "$(dirname "$0")/.."

PASS=0; FAIL=0
G=$'\033[32m'; R=$'\033[31m'; Y=$'\033[33m'; N=$'\033[0m'

ok()      { echo "  ${G}PASS${N} $1"; PASS=$((PASS+1)); }
ko()      { echo "  ${R}FAIL${N} $1"; FAIL=$((FAIL+1)); }
section() { echo; echo "${Y}== $1${N}"; }
env_get() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | tr -d '"'; }
dc()      { docker compose -f docker-compose.yml "$@"; }

check()     { local d="$1"; shift; if "$@" >/dev/null 2>&1; then ok "$d"; else ko "$d"; fi; }
check_not() { local d="$1"; shift; if "$@" >/dev/null 2>&1; then ko "$d"; else ok "$d"; fi; }
check_out() {                       # passes if the command's output matches the regex
  local d="$1" want="$2" out; shift 2
  out=$("$@" 2>&1 | tr -d '\r') || true
  if echo "$out" | grep -Eq -- "$want"; then ok "$d"; else ko "$d  (got: $(echo "$out" | head -c 150))"; fi
}
retry()       { local n="$1" i; shift; for i in $(seq 1 "$n"); do "$@" >/dev/null 2>&1 && return 0; sleep 2; done; return 1; }
check_retry() { local d="$1" n="$2"; shift 2; if retry "$n" "$@"; then ok "$d"; else ko "$d (after $((n*2))s)"; fi; }
http_code()   { curl -ksS -o /dev/null -w '%{http_code}' --max-time 10 "$@" 2>/dev/null || true; }
expect_code() { local d="$1" want="$2" got; shift 2; got=$(http_code "$@"); if [ "$got" = "$want" ]; then ok "$d"; else ko "$d (wanted $want, got ${got:-none})"; fi; }
container_state() {
  local id; id=$(dc ps -q "$1" 2>/dev/null | head -1)
  [ -z "$id" ] && { echo missing; return; }
  docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null
}
is_ready()   { local s; s=$(container_state "$1"); [ "$s" = "healthy" ] || [ "$s" = "running" ]; }
on_ft_net()  { local id; id=$(dc ps -q "$1" | head -1); docker inspect -f '{{json .NetworkSettings.Networks}}' "$id" | grep -q '"ft-net"'; }

[ -f .env ] || { echo "No .env found. Run: make init"; exit 1; }
HTTP_PORT=$(env_get HTTP_PORT);   HTTP_PORT=${HTTP_PORT:-80}
HTTPS_PORT=$(env_get HTTPS_PORT); HTTPS_PORT=${HTTPS_PORT:-443}
DB=$(env_get POSTGRES_DB); ADMIN=$(env_get POSTGRES_USER)
BASE="https://localhost:${HTTPS_PORT}"
SERVICES="auth-service user-service competition-service match-service stats-service chat-service"
ALL="nginx frontend postgres redis rabbitmq $SERVICES"

section "1. All 11 containers are healthy"
for c in $ALL; do check_retry "container $c is healthy" 60 is_ready "$c"; done

section "2. Everything is on the ft-net network"
for c in $ALL; do check "$c is connected to ft-net" on_ft_net "$c"; done

section "3. nginx: HTTP, HTTPS, front-end, test pages"
expect_code "http  /healthz -> 200" 200 "http://localhost:${HTTP_PORT}/healthz"
expect_code "https /healthz -> 200" 200 "${BASE}/healthz"
expect_code "https /  (front-end or placeholder) -> 200" 200 "${BASE}/"
expect_code "https /test/ (HTML test pages) -> 200" 200 "${BASE}/test/"
for p in tester ws auth users competitions matches stats chat; do
  expect_code "test page ${p}.html -> 200" 200 "${BASE}/test/${p}.html"
done
expect_code "test script common.js -> 200" 200 "${BASE}/test/common.js"
expect_code "unknown /api/ route -> JSON 404" 404 "${BASE}/api/does-not-exist"

section "4. nginx routes each URL to the right service"
for r in auth:auth-service users:user-service competitions:competition-service matches:match-service stats:stats-service chat:chat-service; do
  prefix="${r%%:*}"; svc="${r##*:}"
  expect_code "GET /api/${prefix}/health -> 200" 200 "${BASE}/api/${prefix}/health"
  check_out   "GET /api/${prefix}/ping is answered by ${svc}" "\"service\":\"${svc}\"" curl -ks "${BASE}/api/${prefix}/ping"
done
check_out "auth-service reports postgres + redis as up" '"postgres":"up"' curl -ks "${BASE}/api/auth/health"
check_out "stats-service reports rabbitmq as up" '"rabbitmq":"up"' curl -ks "${BASE}/api/stats/health"

section "5. PostgreSQL: one schema per service, enforced"
psql_as() { local u="$1"; shift; dc exec -T postgres psql -U "$u" -d "$DB" -v ON_ERROR_STOP=1 -qAt "$@"; }
check_out "6 service schemas exist" "^6$" psql_as "$ADMIN" -c "SELECT count(*) FROM information_schema.schemata WHERE schema_name IN ('auth','users','competition','matches','stats','chat');"
check     "users_svc can create a table in its own schema" psql_as users_svc -c "CREATE TABLE users.smoke_test(id int);"
check_not "auth_svc can NOT read the 'users' schema" psql_as auth_svc -c "SELECT * FROM users.smoke_test;"
check_not "auth_svc can NOT create tables in 'matches'" psql_as auth_svc -c "CREATE TABLE matches.evil(id int);"
psql_as users_svc -c "DROP TABLE IF EXISTS users.smoke_test;" >/dev/null 2>&1

section "6. Redis and RabbitMQ"
check_out "redis answers PONG" "^PONG$" dc exec -T redis redis-cli ping
check_out "redis refuses clients without password" "NOAUTH" dc exec -T redis sh -c 'REDISCLI_AUTH= redis-cli ping'
RMQ="$(env_get RABBITMQ_DEFAULT_USER):$(env_get RABBITMQ_DEFAULT_PASS)"
check_out "rabbitmq admin API answers" "rabbitmq_version" curl -s -u "$RMQ" http://localhost:15672/api/overview
check_out "exchange 'ft.events' was created by the services" '"name":"ft.events"' curl -s -u "$RMQ" http://localhost:15672/api/exchanges/%2F/ft.events

echo
echo "=============================================="
echo "  ${G}${PASS} passed${N}   ${R}${FAIL} failed${N}"
echo "=============================================="
[ "$FAIL" -eq 0 ]
```

```bash
$ chmod +x scripts/smoke-test.sh
$ bash -n scripts/smoke-test.sh && echo "syntax OK"
```

✅ **Checkpoint:** all files exist. Save your work:

```bash
$ git add -A
$ git commit -m "feat(infra): compose stack, nginx, test pages, scripts"
```

---

## Step 14 — First start and manual checks

We start the system **in layers** and test each layer. If something fails, you instantly know which layer is guilty.

### 14.0 Check the files before starting

```bash
$ make init                               # creates .env / certs / services if not done (safe to repeat)
$ docker compose config -q && echo "COMPOSE FILE OK"
```
`config -q` reads the compose file, replaces all variables and complains about any mistake. If it prints warnings like `variable ... is not set`, your `.env` misses a line from `.env.example`.

### 14.1 Layer 1 — the data containers

```bash
$ docker compose up -d postgres redis rabbitmq
$ docker compose ps
```
After 20–40 seconds all three must say `(healthy)`:
```
ft_transcendence-postgres-1   ... Up 25 seconds (healthy)
ft_transcendence-redis-1      ... Up 25 seconds (healthy)
ft_transcendence-rabbitmq-1   ... Up 25 seconds (healthy)
```

**Test the database** (this proves the "one schema per service" rule):

```bash
$ docker compose exec postgres psql -U users_svc -d transcendence -c "CREATE TABLE users.t(id int);"
# CREATE TABLE
$ docker compose exec postgres psql -U auth_svc -d transcendence -c "SELECT * FROM users.t;"
# ERROR:  permission denied for schema users      <-- this ERROR is the SUCCESS!
$ docker compose exec postgres psql -U users_svc -d transcendence -c "DROP TABLE users.t;"
```
> `docker compose exec postgres psql -U users_svc ...` means: "inside the running `postgres` container, run `psql` (the PostgreSQL command-line client) as the database user `users_svc`".

**Test Redis:**
```bash
$ docker compose exec redis redis-cli ping            # PONG
$ docker compose exec redis redis-cli set hello 42    # OK
$ docker compose exec redis redis-cli get hello       # "42"
```

**Test RabbitMQ:** open http://localhost:15672, log in with the user/password from `grep RABBITMQ .env`. You see the admin dashboard.

### 14.2 Layer 2 — everything

```bash
$ make up
```
First run: 3–6 minutes (downloads images, runs `npm install` six times, installs Angular only if a project exists). When it returns, run:

```bash
$ make ps
```
**11 containers, all `healthy`.**

### 14.3 Look at it in the browser

| Open | Expect |
|---|---|
| https://localhost | (accept the certificate warning) the placeholder page |
| https://localhost/test/ | the test home page, token box, navigation |
| On that page click **Check ALL services** | six lines starting with `OK 200` and showing `{"postgres":"up",...}` |

### 14.4 Try the routes from the terminal

```bash
$ for p in auth users competitions matches stats chat; do printf "%-14s" $p; curl -ks https://localhost/api/$p/ping; echo; done
```
Each line must name a **different** service:
```
auth          {"pong":true,"service":"auth-service"}
users         {"pong":true,"service":"user-service"}
...
```
(If you changed ports in `.env`, use `https://localhost:8443`.)

### 14.5 Hot reload demo

```bash
$ sed -i.bak 's/pong: true/pong: "hot-reload-works"/' services/auth-service/src/routes/index.js
$ sleep 3 && curl -ks https://localhost/api/auth/ping
# {"pong":"hot-reload-works","service":"auth-service"}
$ mv services/auth-service/src/routes/index.js.bak services/auth-service/src/routes/index.js   # undo
```
You edited a file and the running service changed — **no rebuild**. That's what teammates will experience.

### 14.6 What happens when something breaks? (good to know)

```bash
$ docker compose stop user-service
$ curl -ks -o /dev/null -w "%{http_code}\n" https://localhost/api/users/ping    # 502 (Bad Gateway)
$ curl -ks -o /dev/null -w "%{http_code}\n" https://localhost/api/auth/ping     # 200 -> the rest still works
$ docker compose start user-service
```

### 14.7 Run the automatic test

```bash
$ make test
```
Expect `0 failed` at the end.

### 14.8 Prove it works for someone else (the most important test)

Your teammates will start from a fresh clone, so simulate it:

```bash
$ git add -A && git commit -m "feat: verified stack" && git push -u origin infra/foundation
$ make fclean                                         # delete everything locally
$ cd /tmp && git clone -b infra/foundation git@github.com:YOU/ft_transcendence.git fresh && cd fresh
$ make init && make up && make test                   # the only 3 commands a teammate runs
```
If it ends with `0 failed`, your base is ready. Clean up: `make fclean; cd ~; rm -rf /tmp/fresh`.

---

## Step 15 — Commit, push, announce

1. On GitHub open a **Pull Request**: `infra/foundation` → `main`. Ask a teammate to approve it, then **Squash and merge**.
2. Send this to your team:

> **The base is ready!**
> ```
> git clone <repo> && cd ft_transcendence
> make init && make up
> ```
> Then open https://localhost/test/ for the HTML test pages and https://localhost for the front-end.
> Put your code in `services/<your-service>/src/` (back-end) or `frontend/` (Angular).
> Please read "Team handbook" in the README — 10 minutes. Problems: `make logs s=<service>`, then send me the output.

---

# Team handbook

> Give this section to the others (or copy it into `docs/TEAM.md`).

## T.1 First time

```bash
git clone <repo> && cd ft_transcendence
make init          # creates your private .env (random passwords) + HTTPS certificate
make up            # starts everything (first time: a few minutes)
make test          # must end with "0 failed"
```
Open **https://localhost/test/** (accept the certificate warning once).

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

# Adding monitoring / logging later

You made it so **nothing existing has to change**. Here's why, and how.

**Why it's painless:**
1. Every service already exposes `/metrics` (numbers for Prometheus) and writes JSON logs on stdout (for the log collector).
2. All containers share the `ft-net` network, so new containers can reach `auth-service:3001/metrics` by name.
3. The roles `exporter` and `backup` already exist in the database, with passwords in `.env`.
4. The Makefile automatically includes any `docker-compose.<name>.yml` in `make up-all` / `make down` / `make logs`.

**How (when the time comes):** create a *new* file next to `docker-compose.yml`. Example skeleton — **don't create it now**:

```yaml
# docker-compose.monitoring.yml   (merged automatically into the same project and network)
services:
  prometheus:
    image: prom/prometheus:v2.54.1
    volumes:
      - ./infra/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro
    ports: ["127.0.0.1:9090:9090"]
    networks: [ft-net]            # <- joins the SAME network; that's the whole trick

  grafana:
    image: grafana/grafana:11.2.0
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_ADMIN_PASSWORD:-admin}
    ports: ["127.0.0.1:3000:3000"]
    networks: [ft-net]
```
plus `infra/prometheus/prometheus.yml` listing the six `auth-service:3001`-style targets. Then:

```bash
make up-all      # core + monitoring
make down        # stops everything
```
The same pattern gives you `docker-compose.logging.yml` (Filebeat → Logstash → Elasticsearch → Kibana), `docker-compose.ops.yml` (status page, backup cron), etc. When you're ready, ask for those files — they will plug in without touching the 11 base containers.

---

### Final checklist before you announce

- [ ] `make fclean`, fresh clone, `make init && make up && make test` → **0 failed**
- [ ] https://localhost shows the placeholder; https://localhost/test/ works; "Check ALL services" is green
- [ ] Six `/ping` routes name six different services
- [ ] `permission denied` appears when `auth_svc` reads the `users` schema
- [ ] `.env` is not in Git: `git ls-files | grep -c '^.env$'` prints `0`
- [ ] `main` is protected; teammates were invited and have read the Team handbook
