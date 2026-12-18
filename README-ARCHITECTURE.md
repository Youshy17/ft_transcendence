# How Everything Talks: Data Flow, APIs and Containers

> **What this document is:** a complete explanation of how data travels in ft_transcendence — from a click in the browser, through Caddy and a service, into PostgreSQL / Redis / RabbitMQ, and back. Every technical word is explained before it is used.
>
> **Who it's for:** anyone on the team, especially if you can code but are new to web architecture, Docker networking and databases.
>
> **How to use it:** read Part 1 (vocabulary) once, then Parts 2–4 to understand the flow, then use Parts 5–8 as a reference when you write code. Part 9 puts everything together in one complete example.

---

## Table of contents

1. [Vocabulary: the words you need](#part-1--vocabulary-the-words-you-need)
2. [The map: who is who](#part-2--the-map-who-is-who)
3. [The journey of a request, step by step](#part-3--the-journey-of-a-request-step-by-step)
4. [How containers talk to each other](#part-4--how-containers-talk-to-each-other)
5. [Where do I store this? (when and why each store)](#part-5--where-do-i-store-this)
6. [PostgreSQL in practice](#part-6--postgresql-in-practice)
7. [Redis in practice](#part-7--redis-in-practice)
8. [RabbitMQ in practice](#part-8--rabbitmq-in-practice)
9. [Complete example: a moderator records a goal](#part-9--complete-example-a-moderator-records-a-goal)
10. [The front-end / back-end contract](#part-10--the-front-end--back-end-contract)
11. [Cheat sheets and common mistakes](#part-11--cheat-sheetPOST /api/auth/logis-and-common-mistakes)
12. [Practice exercises](#part-12--practice-exercises)

---

# Part 1 — Vocabulary: the words you need

## 1.1 The basics of the web

**Client and server.** Two roles in any conversation on a network. The **client** asks ("give me the list of tournaments"); the **server** answers. Your browser is a client. `auth-service` is a server. A program can be both: when `match-service` asks `auth-service` something, `match-service` is the client in that moment.

**Network.** Computers (or containers) connected so they can send data to each other.

**IP address.** The "street address" of a machine on a network, e.g. `172.18.0.7`. `localhost` (or `127.0.0.1`) is a special address that always means "this same machine".

**Port.** A numbered "door" on a machine. One machine can run many servers at once; the port says which one you want. `localhost:8443` = *this machine, door 8443*. Web servers conventionally use 80 (HTTP) and 443 (HTTPS). Inside the project: Caddy 80/443, auth-service 3001, PostgreSQL 5432, Redis 6379, RabbitMQ 5672.

**DNS (name resolution).** A "phone book" that turns a name into an IP address. On the internet it turns `google.com` into an IP. **Inside Docker**, a built-in phone book turns a container's name, like `postgres` or `auth-service`, into its IP. That's why your code can say `postgres:5432` instead of an IP.

**Protocol.** The agreed rules for how two programs talk. Like human languages: both sides must speak the same one. Our project uses several:

| Protocol | Used between | Think of it as |
|---|---|---|
| HTTP / HTTPS | browser ↔ Caddy ↔ services | asking questions and getting answers |
| WebSocket | browser ↔ chat/match services | an open phone line, both can talk any time |
| PostgreSQL protocol (SQL) | services ↔ postgres | talking to the database |
| Redis protocol (RESP) | services ↔ redis | commands to the fast memory |
| AMQP | services ↔ rabbitmq | handing letters to the post office |

## 1.2 HTTP in detail

**HTTP** (HyperText Transfer Protocol) is the language of the web. It works in pairs: **one request, one response**. The client sends a request; the server sends back a response; the conversation is over. (To ask again, send a new request.)

**HTTPS** is HTTP wrapped in encryption (TLS), so nobody between you and the server can read it. It needs a **certificate** (the server's ID card). In development Caddy makes its own, signed by a local authority (CA) it creates on first start; your browser does not know that authority, which is why it warns you (`make ca-cert` lets you trust it).

**IP address.** The "street address" of a machine on a network, e.g. `172.18.0.7`. `localhost` (or `127.0.0.1`) is a special address that always means "this same machine".

**Port.** A numbered "door" on a machine. One machine can run many servers at once; the port says which one you want. `localhost:8443` = *this machine, door 8443*. Web servers conventionally use 80 (HTTP) and 443 (HTTPS). Inside the project: Caddy 80/443, auth-service 3001, PostgreSQL 5432, Redis 6379, RabbitMQ 5672.

**DNS (name resolution).** A "phone book" that turns a name into an IP address. On the internet it turns `google.com` into an IP. **Inside Docker**, a built-in phone book turns a container's name, like `postgres` or `auth-service`, into its IP. That's why your code can say `postgres:5432` instead of an IP.

**Protocol.** The agreed rules for how two programs talk. Like human languages: both sides must speak the same one. Our project uses several:

| Protocol | Used between | Think of it as |
|---|---|---|
| HTTP / HTTPS | browser ↔ Caddy ↔ services | asking questions and getting answers |
| WebSocket | browser ↔ chat/match services | an open phone line, both can talk any time |
| PostgreSQL protocol (SQL) | services ↔ postgres | talking to the database |
| Redis protocol (RESP) | services ↔ redis | commands to the fast memory |
| AMQP | services ↔ rabbitmq | handing letters to the post office |

## 1.2 HTTP in detail

**HTTP** (HyperText Transfer Protocol) is the language of the web. It works in pairs: **one request, one response**. The client sends a request; the server sends back a response; the conversation is over. (To ask again, send a new request.)

**HTTPS** is HTTP wrapped in encryption (TLS), so nobody between you and the server can read it. It needs a **certificate** (the server's ID card). In development Caddy makes its own, signed by a local authority (CA) it creates on first start; your browser does not know that authority, which is why it warns you (`make ca-cert` lets you trust it).

**Anatomy of a request.** A request is plain text, in this shape:

```
POST /api/auth/login HTTP/1.1                 ← request line: METHOD  PATH  VERSION
Host: localhost:8443                          ← headers: labels about the request
Content-Type: application/json
Authorization: Bearer eyJhbGciOi...
                                              ← empty line = "headers finished"
{"email":"alice@example.com","password":"Passw0rd!"}   ← body: the data
```

| Part | Meaning |
|---|---|
| **Method** | The verb: what you want to do (see below) |
| **URL** | The full address: `https://localhost:8443/api/competitions/tournaments?status=open` |
| **Path** | The part after the host: `/api/competitions/tournaments` |
| **Query string** | Optional filters after `?`, as `name=value` pairs joined by `&`: `?status=open&limit=10` |
| **Path parameter** | A variable inside the path: in `/api/matches/12/goals`, `12` is the match id |
| **Headers** | Small labels (`Content-Type`, `Authorization`...). Like writing on an envelope |
| **Body** | The data you send (only for POST/PUT/PATCH) |

**Methods** (the verbs):

| Method | Meaning | Has a body? | Example |
|---|---|---|---|
| `GET` | **Read** something. Must not change anything | no | `GET /api/matches/12` |
| `POST` | **Create** something, or trigger an action | yes | `POST /api/matches/12/goals` |
| `PUT` | **Replace** something entirely | yes | `PUT /api/teams/3` |
| `PATCH` | **Change part** of something | yes | `PATCH /api/matches/12/score` |
| `DELETE` | **Remove** something | usually no | `DELETE /api/chat/messages/55` |

**Anatomy of a response:**

```
HTTP/1.1 201 Created                          ← status line: VERSION  CODE  TEXT
Content-Type: application/json                ← headers
                                              ← empty line
{"id":7,"matchId":12,"playerId":10,"minute":23}   ← body
```

**Status codes** — the first thing to look at in a response:

| Range | Meaning | Common codes |
|---|---|---|
| `2xx` | Success | `200 OK`, `201 Created`, `204 No Content` (success, nothing to send back) |
| `4xx` | **The client** made a mistake | `400 Bad Request` (invalid data), `401 Unauthorized` (not logged in / bad token), `403 Forbidden` (logged in but not allowed), `404 Not Found`, ser warns you.

**Anatomy of a request.** A request is plain text, in this shape:

```
POST /api/auth/login HTTP/1.1                 ← request line: METHOD  PATH  VERSION
Host: localhost:8443                          ← headers: labels about the request
Content-Type: application/json
Authorization: Bearer eyJhbGciOi...
                                              ← empty line = "headers finished"
{"email":"alice@example.com","password":"Passw0rd!"}   ← body: the data
```

| Part | Meaning |
|---|---|
| **Method** | The verb: what you want to do (see below) |
| **URL** | The full address: `https://localhost:8443/api/competitions/tournaments?status=open` |
| **Path** | The part after the host: `/api/competitions/tournaments` |
| **Query string** | Optional filters after `?`, as `name=value` pairs joined by `&`: `?status=open&limit=10` |
| **Path parameter** | A variable inside the path: in `/api/matches/12/goals`, `12` is the match id |
| **Headers** | Small labels (`Content-Type`, `Authorization`...). Like writing on an envelope |
| **Body** | The data you send (only for POST/PUT/PATCH) |

**Methods** (the verbs):

| Method | Meaning | Has a body? | Example |
|---|---|---|---|
| `GET` | **Read** something. Must not change anything | no | `GET /api/matches/12` |
| `POST` | **Create** something, or trigger an action | yes | `POST /api/matches/12/goals` |
| `PUT` | **Replace** something entirely | yes | `PUT /api/teams/3` |
| `PATCH` | **Change part** of something | yes | `PATCH /api/matches/12/score` |
| `DELETE` | **Remove** something | usually no | `DELETE /api/chat/messages/55` |

**Anatomy of a response:**

```
HTTP/1.1 201 Created                          ← status line: VERSION  CODE  TEXT
Content-Type: application/json                ← headers
                                              ← empty line
{"id":7,"matchId":12,"playerId":10,"minute":23}   ← body
```

**Status codes** — the first thing to look at in a response:

| Range | Meaning | Common codes |
|---|---|---|
| `2xx` | Success | `200 OK`, `201 Created`, `204 No Content` (success, nothing to send back) |
| `4xx` | **The client** made a mistake | `400 Bad Request` (invalid data), `401 Unauthorized` (not logged in / bad token), `403 Forbidden` (logged in but not allowed), `404 Not Found`, `409 Conflict` (e.g. duplicate email), `429 Too Many Requests` |
| `5xx` | **The server** has a problem | `500 Internal Server Error` (a bug), `502 Bad Gateway` (Caddy can't reach the service), `503 Service Unavailable` |

> Rule: **4xx = fix the request. 5xx = fix the server.**

**JSON** (JavaScript Object Notation) is the text format we use for data in bodies. `{ "name": "Red Lions", "players": 11, "active": true, "tags": ["u21", "city"] }`. Names and text use double quotes, values can be text, number, true/false, null, a list `[...]` or another object `{...}`. In JavaScript: `JSON.stringify(obj)` object → text, `JSON.parse(text)` text → object.

**Stateless.** The server doesn't remember you between requests. Each request must carry everything needed to understand it (including *who you are*, via a token). This is what lets us run several copies of a service later.

## 1.3 API terms

**API** (Application Programming Interface). A defined way for **one program to use another**. For a web API: "send this request to this address and you get this kind of response". The API of `match-service` is the list of requests it understands. Think of a restaurant menu: you don't enter the kitchen; you order from the menu and get a dish. The menu is the API.

**Endpoint / route.** One entry on the menu: a method + path, like `POST /api/matches/{id}/goals`. In Express you create one with `router.post('/:id/goals', handler)`.

**Handler.** The function that runs when a request matches a route. It reads the request (`req`) and builds the response (`res`).

**REST** (Representational State Transfer). A common style for designing web APIs: paths name **things** (nouns, plural), methods say **what to do** with them:

```
GET    /api/competitions/tournaments        → list tournaments
POST   /api/competitions/tournaments        → create one
GET    /api/competitions/tournaments/5      → read tournament 5
PATCH  /api/competitions/tournaments/5      → edit tournament 5
DELETE /api/competitions/tournaments/5      → delete tournament 5
POST   /api/competitions/tournaments/5/registrations   → create a registration inside tournament 5
```
Avoid verbs in paths (`/getTournament`, `/createTeam`). The method already is the verb.

**Middleware.** A function that runs **before** your handler, for every request or a group of them. Examples: parse the JSON body (`express.json()`), log the request, check the login token. Requests pass through a chain: middleware → middleware → handler.

**Authentication vs authorization.** *Authentication* = "who are you?" (login). *Authorization* = "are you allowed to do this?" (an admin can create tournaments, a moderator can change scores of *their* tournament). Failing the first gives `401`; failing the second gives `403`.

**Token / JWT.** After login the server gives the client a **token**: a signed string, like a festival wristband. The client shows it with each request, in the header `Authorization: Bearer <token>`. A **JWT** (JSON Web Token) is a token made of three parts `header.payload.signature`; the payload is JSON such as `{"sub":42,"role":"moderator","exp":1761212345}`. The server that created it signs it with a secret key (`JWT_SECRET`); any service with the same key can verify nobody tampered with it, **without calling auth-service each time**.

**Same-origin and CORS.** Browsers block a web page from calling a *different* site's API unless that API allows it (CORS = Cross-Origin Resource Sharing). In our setup the website and the API are served from **the same address** (Caddy), so there's no cross-origin call and **no CORS configuration is needed**. This is why the front end should always use **relative URLs** like `/api/matches` and never `http://localhost:3004`.

**WebSocket.** HTTP is ask-and-answer. A WebSocket starts as an HTTP request that asks to "upgrade", then stays **open**: either side can send messages at any time. Used for chat and live scores, where the server must *push* data without being asked.

## 1.4 Infrastructure terms

**Container.** An isolated, lightweight box running one program with its own files and network identity. **Image** = the template; container = a running instance.

**Reverse proxy.** A server that receives requests on behalf of other servers and forwards them. Caddy is ours: one public entrance, many private services behind it.

**Docker network.** A private virtual network connecting containers. Ours is `ft-net`.

**Published port.** A port opened *from your machine into a container* (`ports: "8443:443"`). Only published ports are reachable from outside Docker.

**Environment variable.** A setting provided to a program from outside (`DATABASE_URL`, `JWT_SECRET`), read in code with `process.env.NAME`.

## 1.5 Data terms

**Database.** Organised, permanent storage you can query.

**SQL.** The language to talk to a relational database: `SELECT`, `INSERT`, `UPDATE`, `DELETE`.

**Table / row / column.** A table is like a spreadsheet: columns define the fields (`id`, `name`), each row is one record.

**Primary key.** The column that uniquely identifies a row (usually `id`).

**Schema.** A named group of tables inside one database. Ours: `auth`, `users`, `competition`, `matches`, `stats`, `chat`.

**Transaction.** A group of SQL steps that succeed **all together or not at all** ("move money: subtract here AND add there").

**Migration.** A versioned script that changes the database structure (create a table, add a column), so every developer's database evolves the same way.

**SQL injection.** An attack where user input is pasted into an SQL string and changes its meaning. Prevented by **parameterised queries** (`$1`, `$2`), never string concatenation.

**Cache.** A temporary fast copy of data that's slow to get, to avoid repeating the slow work.

**TTL** (time to live). An automatic expiry: "delete this key after 60 seconds".

**Message broker / queue.** A middleman that stores messages from senders until receivers collect them (RabbitMQ).

**Publish/subscribe (pub/sub).** One side *publishes* messages on a channel; everyone currently *subscribed* gets them.

**Synchronous vs asynchronous.** *Synchronous*: you ask and **wait** for the answer (HTTP call). *Asynchronous*: you hand off the work and **move on**; the result comes later or never matters to you (RabbitMQ event).

**Eventual consistency.** When data in different places is updated by events, the copies are briefly out of date, but become correct a moment later. (After a goal, the match page is correct instantly; the top-scorers page updates a fraction of a second later.)

**Idempotent.** An operation you can safely do twice with the same result. Important for events, because a message can be delivered more than once.

---

# Part 2 — The map: who is who

```
 ┌───────────────────────────────────────────────────────────────────────────────┐
 │  YOUR COMPUTER                                                                │
 │                                                                               │
 │  Browser ──────────────► localhost:8443 (the only door into Docker for the web)│
 │                               │                                               │
 │  ╔════════════════════════════▼══════════════ Docker network "ft-net" ═══════╗ │
 │  ║                         ┌───────┐                                         ║ │
 │  ║                         │ caddy │  reverse proxy, HTTPS, static test pages║ │
 │  ║                         └───┬───┘                                         ║ │
 │  ║        ┌────────┬───────────┼───────────┬──────────┬───────────┐          ║ │
 │  ║        ▼        ▼           ▼           ▼          ▼           ▼          ║ │
 │  ║  frontend    auth       user      competition   match       stats  chat   ║ │
 │  ║  (Angular)  :3001      :3002        :3003       :3004       :3005  :3006  ║ │
 │  ║                 └───────────┴─────┬─────┴───────────┴───────────┘          ║ │
 │  ║                                   │ each service uses what it needs:       ║ │
 │  ║                    ┌──────────────┼───────────────┐                        ║ │
 │  ║                    ▼              ▼               ▼                        ║ │
 │  ║              ┌──────────┐   ┌─────────┐    ┌──────────┐                    ║ │
 │  ║              │ postgres │   │  redis  │    │ rabbitmq │                    ║ │
 │  ║              │ :5432    │   │ :6379   │    │ :5672    │                    ║ │
 │  ║              └──────────┘   └─────────┘    └──────────┘                    ║ │
 │  ╚═══════════════════════════════════════════════════════════════════════════╝ │
 └───────────────────────────────────────────────────────────────────────────────┘
```

| Component | Role in one sentence |
|---|---|
| **Browser** | The client the user sees. Runs the Angular app, sends requests |
| **Caddy** | The receptionist: encrypts/decrypts HTTPS, forwards each URL to the right container |
| **frontend** | Serves the Angular app (HTML/JS files) |
| **6 services** | The back-end logic. Each owns one area and exposes an API |
| **postgres** | Permanent storage: the **source of truth** |
| **redis** | Very fast, short-lived memory: sessions, online status, cache, live broadcast |
| **rabbitmq** | The post office: carries "something happened" events between services |

**The golden rules of the architecture:**
1. The browser talks **only to Caddy**. Never directly to a service, database, Redis or RabbitMQ.
2. A service reads and writes **only its own schema**. For other data it asks the other service's API, or reacts to its events.
3. Postgres holds the truth. Redis and RabbitMQ can be lost and the system must still be recoverable.

---

# Part 3 — The journey of a request, step by step

We follow **two** requests: reading data (`GET`) and creating data (`POST`).

## 3.1 A page loads

You type `https://localhost:8443/` in the browser.

1. **Browser → your machine's port 8443.** `localhost` means this machine; 8443 is the door.
2. **Docker's port mapping forwards it into the Caddy container** (port 443 inside). This is the one published port of the web side.
3. **TLS handshake.** The browser and Caddy agree on encryption (here you click through the certificate warning).
4. **The browser sends** `GET / HTTP/1.1`.
5. **Caddy picks a rule.** The path `/` doesn't start with `/api/`, `/ws/` or `/test/`, so the last rule applies: forward to `frontend:4200`.
6. **Caddy asks Docker DNS** "what is the IP of `frontend`?" and gets e.g. `172.18.0.4`.
7. **The frontend container answers** with the Angular app's `index.html` and its JavaScript files.
8. Caddy relays that response back, encrypted, to the browser. The browser now runs the Angular app.

At this point **no API has been called yet** — the browser only downloaded the app.

## 3.2 The app reads data: `GET`

The Angular app runs `this.http.get('/api/competitions/tournaments?status=open')`.

**What the browser sends (on the wire):**
```
GET /api/competitions/tournaments?status=open HTTP/1.1
Host: localhost:8443
Accept: application/json
Authorization: Bearer eyJhbGciOi...
```

Step by step:

| # | Who | What happens |
|---|---|---|
| 1 | Browser | Sends the request to `localhost:8443` (relative URL → same site) |
| 2 | Caddy | Decrypts HTTPS. Matches `handle /api/competitions/*` → target `competition-service:3003` |
| 3 | Caddy | Resolves `competition-service` through Docker DNS, opens a plain HTTP connection to it and forwards the **same path**, adding headers like `X-Forwarded-For` (your real IP) |
| 4 | competition-service | Express matches `GET /api/competitions` + `/tournaments` to your route handler (the prefix is mounted by the template) |
| 5 | competition-service | Runs middleware (JSON parsing, request log), then the handler. The handler checks the token |
| 6 | competition-service | Runs SQL on `postgres:5432` (own role, own schema): `SELECT * FROM tournaments WHERE status = $1` |
| 7 | postgres | Returns rows |
| 8 | competition-service | Turns rows into JSON and answers `200 OK` |
| 9 | Caddy | Relays the response, re-encrypts it, writes an access-log line |
| 10 | Browser | Receives the JSON; Angular updates the screen |

**The response:**
```
HTTP/1.1 200 OK
Content-Type: application/json

[{"id":5,"name":"Summer Cup","status":"open","maxTeams":8},
 {"id":6,"name":"City League","status":"open","maxTeams":16}]
```

## 3.3 The app creates data: `POST`

A user clicks "Create team". Angular runs `this.http.post('/api/competitions/teams', { name: 'Red Lions' })`.

```
POST /api/competitions/teams HTTP/1.1
Host: localhost:8443
Content-Type: application/json
Authorization: Bearer eyJhbGciOi...

{"name":"Red Lions"}
```

Steps 1–4 are the same as above. Then:

| # | Who | What happens |
|---|---|---|
| 5 | competition-service | `express.json()` middleware reads the body bytes and turns them into `req.body = { name: 'Red Lions' }` |
| 6 | handler | **Validates**: is `name` present, text, not too long? If not → `400` and stop |
| 7 | handler | **Authorises**: reads the JWT → user id 42. (`401` if no valid token) |
| 8 | handler | `INSERT INTO teams (name, owner_id) VALUES ($1, $2) RETURNING id` → Postgres stores it permanently and returns the new id |
| 9 | handler | **Announces** (optionally): publishes `competition.team_registered` to RabbitMQ so other services can react |
| 10 | handler | Responds `201 Created` with the new team as JSON |
| 11 | browser | Receives it, Angular shows "Team created" |

Notice steps 8 and 9: **the database write is the important, awaited step. The event is a side announcement.** We'll come back to why.

## 3.4 Live data: WebSocket

For things that must appear without refreshing (live score, chat):

1. The page runs `new WebSocket('wss://localhost:8443/ws/matches/')`. (`wss` = WebSocket over TLS.)
2. The browser sends a normal HTTP request with `Upgrade: websocket`.
3. Caddy recognises `/ws/matches/`, forwards it to `match-service:3004` **keeping the Upgrade headers**.
4. The service agrees (`101 Switching Protocols`). From now on the connection stays open and is no longer request/response: **either side can send a message whenever it wants**.
5. When a moderator records a goal, match-service **pushes** `{"type":"goal", ...}` to every connected browser.

## 3.5 Why the URL doesn't change at Caddy

Caddy forwards the path **unchanged**: `/api/auth/login` arrives at auth-service as `/api/auth/login`. So every service writes its routes under its own prefix; the template mounts `routes/index.js` under `ROUTE_PREFIX` for you.

---

# Part 4 — How containers talk to each other

## 4.1 One network, names instead of IPs

All 11 containers are attached to the Docker network `ft-net`. Docker runs a small **DNS server** on that network. Each container is registered under its **service name** from `docker-compose.yml`:

| To reach... | Use this address (from inside any container) |
|---|---|
| the database | `postgres:5432` |
| Redis | `redis:6379` |
| RabbitMQ | `rabbitmq:5672` |
| auth-service | `http://auth-service:3001` |
| match-service | `http://match-service:3004` |

IPs change every time a container restarts; names don't. **Always use names.**

> ⚠️ **The most common beginner mistake: `localhost` inside a container means *that container itself*.** If match-service connects to `localhost:5432` it looks for PostgreSQL *inside its own box* and fails with `ECONNREFUSED`. Use `postgres:5432` (and use the provided environment variables, never hard-coded addresses).

## 4.2 Two kinds of ports (don't confuse them)

| | Internal port | Published port |
|---|---|---|
| Where it exists | inside `ft-net`, between containers | on your machine, towards the outside world |
| Who uses it | other containers | your browser, your terminal, GUI tools |
| Declared by | the program itself listening (e.g. Express on 3004) | `ports:` in compose |
| Example | `match-service:3004` | `8443 → caddy:443`, `127.0.0.1:5432 → postgres:5432`, `127.0.0.1:15672 → rabbitmq` |

**Only published ports are reachable from your computer.** The six services have **no** published ports on purpose: the only way in from outside is through Caddy. That is a security feature — nobody can talk to a service, bypassing Caddy's rules.

The `127.0.0.1:` prefix on a published port means "only from this machine, not from other computers on the Wi-Fi".

## 4.3 How a container learns where things are: environment variables

Compose gives each container its settings:

```yaml
match-service:
  environment:
    DATABASE_URL: postgresql://matches_svc:<password>@postgres:5432/transcendence
    REDIS_URL:    redis://:<password>@redis:6379
    RABBITMQ_URL: amqp://<user>:<password>@rabbitmq:5672
    AUTH_SERVICE_URL: http://auth-service:3001
```
Reading the `DATABASE_URL` pattern: `protocol://user:password@host:port/database`. Your code never contains these values; the libraries (`pg`, `ioredis`, `amqplib`) take the URL directly:

```js
new Pool({ connectionString: process.env.DATABASE_URL });
new Redis(process.env.REDIS_URL);
amqp.connect(process.env.RABBITMQ_URL);
```

## 4.4 Starting order and health

`depends_on: postgres: { condition: service_healthy }` makes Docker wait until PostgreSQL's **healthcheck** passes (`pg_isready`) before starting the service. "Started" isn't enough: a database process can be running but not yet accepting connections. For RabbitMQ the template's code additionally retries until the broker is ready.

## 4.5 Service calls service (synchronous)

When match-service needs an answer from another service right now:

```js
// inside match-service: ask competition-service "is this user a moderator of tournament 5?"
const url = `${process.env.COMPETITION_SERVICE_URL}/api/competitions/tournaments/5/moderators/42`;
const reply = await fetch(url, { signal: AbortSignal.timeout(3000) });   // never wait forever
if (reply.status === 404) return res.status(403).json({ error: 'not_a_moderator' });   // "res" = OUR response to the browser
const data = await reply.json();                                          // "reply" = the other service's answer
```
Important: this goes **directly container-to-container** on `ft-net`. It does **not** pass through Caddy. (Caddy is only the entrance for the outside world.) Always set a **timeout**, and handle the case where the other service is down.

**Try it yourself** — from inside one container, reach another:
```bash
docker compose exec match-service wget -qO- http://stats-service:3005/health
# {"status":"ok","service":"stats-service", ...}
docker compose exec match-service wget -qO- http://localhost:3005/health
# fails: "localhost" is match-service itself, nothing listens on 3005 there
docker network inspect ft-net | grep -E '"Name"|IPv4Address'    # every container and its IP
```

## 4.6 Who may talk to whom

Right now all 11 containers share one network, so technically any container could reach any other. The *rules* (a service only touches its own schema; only Caddy is public) are enforced by database permissions and by not publishing ports. If the project grows, you can split `ft-net` into several networks so e.g. Caddy cannot reach postgres at all.

---

# Part 5 — Where do I store this?

You have three stores. Choosing the right one is the most important design decision for each piece of data.

## 5.1 The core idea

> **PostgreSQL = the truth. Redis = speed. RabbitMQ = announcements.**

| | **PostgreSQL** | **Redis** | **RabbitMQ** |
|---|---|---|---|
| **What it is** | Relational database on disk | Key-value store in memory | Message broker |
| **Holds** | Records you must never lose | Short-lived or rebuildable data | Messages waiting to be processed |
| **Lifetime of data** | Forever (until you delete it) | Seconds to hours (expiry) | Until a consumer acknowledges it |
| **Speed** | Fast (milliseconds) | Extremely fast (microseconds) | Fast delivery |
| **Query power** | Very high: filters, joins, sorting, aggregates | Low: get by key | None: it delivers, it doesn't store history |
| **If it's lost** | Disaster: restore from backup | Annoying: rebuild from Postgres | You lose in-flight events (queues can be durable to prevent this) |
| **Question it answers** | "What is the final score of match 12?" | "Is user 42 online right now?" | "Tell stats that a goal happened" |

## 5.2 Decision table for your project

| Data / need | Where | Why |
|---|---|---|
| User accounts, password hashes | **Postgres** (`auth`) | Permanent, must be queried and never lost |
| Profiles, friendships | **Postgres** (`users`) | Permanent and relational |
| Tournaments, teams, registrations, brackets | **Postgres** (`competition`) | Permanent, many relations |
| Matches, final scores, goals, substitutions | **Postgres** (`matches`) | The permanent record |
| Computed statistics | **Postgres** (`stats`) | Permanent and queried (top scorers) |
| Chat messages (history) | **Postgres** (`chat`) | History must be kept |
| Login session / refresh token | **Redis** (`auth:session:…`) | Auto-expiry, constant lookups |
| "User is online" | **Redis** (`presence:…`) | Auto-expiry = automatic "offline" |
| Cached list of tournaments / top scorers | **Redis** (cache) | Avoid repeating heavy queries |
| Rate-limit counters, "how many attempts?" | **Redis** (`INCR` + expiry) | Atomic counters |
| Pushing a live goal to all connected browsers | **Redis** pub/sub → WebSocket | Instant, fire and forget |
| "A goal was scored" (so stats can update) | **RabbitMQ** (`match.goal_scored`) | Must not be lost even if stats is down |
| "A tournament was approved" | **RabbitMQ** | Other services react in their own time |

## 5.3 Questions to ask yourself

1. **Would I be in trouble if this vanished after a restart?** Yes → Postgres. No → Redis may be fine.
2. **Does it have a natural expiry?** (session, "online" flag, cache) → Redis with a TTL.
3. **Do I need to filter, sort, join or count it?** → Postgres.
4. **Am I telling another service that something happened, and I don't need its answer?** → RabbitMQ.
5. **Do I need an answer from another service right now?** → HTTP call to that service.
6. **Do connected browsers need to see this instantly?** → WebSocket, fed by Redis pub/sub.

## 5.4 Redis pub/sub vs RabbitMQ — both "send messages"; which?

| | Redis pub/sub | RabbitMQ |
|---|---|---|
| If the receiver is **offline** | message is **lost** | message **waits** in the queue |
| Receiver collects it | must be listening *at that moment* | whenever it comes back |
| Confirmation (ack) | none | yes, and re-delivery if not acked |
| Best for | live, disposable data (chat typing, live score ticks to browsers) | important business events (goal recorded, tournament approved) |

---
# Part 6 — PostgreSQL in practice

## 6.1 What your service gets

Each service receives a `DATABASE_URL` that connects as **its own role** to **its own schema**. The template's `src/lib/db.js` already builds a **connection pool** (a small set of reusable connections, so you don't reconnect for every request):

```js
const { pool } = require('../lib/db');
const result = await pool.query('SELECT 1');
```

`pool.query(sql, [values])` returns `{ rows, rowCount }`. `rows` is an array of JavaScript objects, one per row.

Because the role's `search_path` is set to your schema, you write `goals`, not `matches.goals`. The table lands in your schema automatically.

## 6.2 Creating a table

A table needs a **definition**: column names, **types**, and **constraints** (rules the database enforces for you):

```js
'use strict';
const { pool } = require('../lib/db');

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS goals (
      id         SERIAL PRIMARY KEY,                       -- auto-incrementing unique id
      match_id   INTEGER     NOT NULL,                     -- NOT NULL = required
      team_id    INTEGER     NOT NULL,
      player_id  INTEGER     NOT NULL,
      minute     INTEGER     NOT NULL CHECK (minute BETWEEN 0 AND 130),
      own_goal   BOOLEAN     NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()        -- timestamp with time zone
    )
  `);
  await pool.query('CREATE INDEX IF NOT EXISTS goals_match_idx ON goals (match_id)');
}

module.exports = { initDb };
```

| Piece | Meaning |
|---|---|
| `PRIMARY KEY` | Unique identity of each row. `SERIAL` makes Postgres generate 1, 2, 3... |
| `NOT NULL` | The column can't be empty |
| `DEFAULT` | Value used when you don't provide one |
| `CHECK (...)` | A rule on values. Postgres refuses rows that break it, even if your code has a bug |
| `UNIQUE` | No two rows may have the same value (use for emails) |
| `REFERENCES other(id)` | Foreign key: must point to an existing row — **only within your own schema** |
| `INDEX` | A lookup shortcut so `WHERE match_id = 12` is fast on large tables |

Common column types: `INTEGER`, `BIGINT`, `TEXT`, `BOOLEAN`, `TIMESTAMPTZ` (store times in UTC), `JSONB` (flexible JSON data), `UUID`, `NUMERIC(10,2)` (exact decimals).

> **Cross-service rule:** a goal stores `player_id` and `team_id` as plain numbers. There is **no foreign key** to the `users` or `competition` schemas, because your role can't see them. The services agree on the ids by contract.

## 6.3 The four basic operations (CRUD)

**Create (INSERT)**
```js
const { rows } = await pool.query(
  `INSERT INTO goals (match_id, team_id, player_id, minute)
   VALUES ($1, $2, $3, $4)
   RETURNING *`,                      // gives you back the inserted row, including its new id
  [12, 3, 10, 23],
);
const goal = rows[0];                 // { id: 1, match_id: 12, ... }
```

**Read (SELECT)**
```js
// many rows
const { rows } = await pool.query(
  'SELECT * FROM goals WHERE match_id = $1 ORDER BY minute ASC',
  [12],
);

// one row
const one = await pool.query('SELECT * FROM goals WHERE id = $1', [7]);
if (one.rowCount === 0) { /* respond 404 */ }
```

**Update**
```js
const { rows, rowCount } = await pool.query(
  'UPDATE goals SET minute = $1 WHERE id = $2 RETURNING *',
  [24, 7],
);
```

**Delete**
```js
await pool.query('DELETE FROM goals WHERE id = $1', [7]);
```

**Aggregates** (counting and grouping done by the database, which is why Postgres is better than looping in JS):
```js
const { rows } = await pool.query(
  `SELECT player_id, COUNT(*)::int AS goals
     FROM goals
    WHERE own_goal = false
    GROUP BY player_id
    ORDER BY goals DESC
    LIMIT 10`,
);
```

## 6.4 Never build SQL by pasting strings (SQL injection)

```js
// ❌ DANGEROUS — if name is  x'; DROP TABLE goals; --   the attacker runs their own SQL
await pool.query(`SELECT * FROM teams WHERE name = '${req.query.name}'`);

// ✅ SAFE — the value travels separately from the SQL; it can never become SQL
await pool.query('SELECT * FROM teams WHERE name = $1', [req.query.name]);
```
`$1`, `$2`... are **placeholders** filled from the array. Always use them for anything that came from a user.

## 6.5 Transactions: all or nothing

Use one when several writes belong together. Example: creating a team must also add its creator as captain; if the second insert fails, the first must be undone.

```js
async function createTeamWithCaptain(name, userId) {
  const client = await pool.connect();          // take ONE connection (a transaction lives on one connection)
  try {
    await client.query('BEGIN');
    const team = await client.query(
      'INSERT INTO teams (name, owner_id) VALUES ($1, $2) RETURNING id', [name, userId]);
    await client.query(
      'INSERT INTO team_members (team_id, user_id, role) VALUES ($1, $2, $3)',
      [team.rows[0].id, userId, 'captain']);
    await client.query('COMMIT');               // make both permanent
    return team.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');             // undo both
    throw err;
  } finally {
    client.release();                           // ALWAYS give the connection back to the pool
  }
}
```
Forgetting `client.release()` slowly uses up the pool until the service freezes.

## 6.6 Handling database errors

Postgres reports problems with codes. The most useful in an API:

| `err.code` | Meaning | Respond with |
|---|---|---|
| `23505` | unique violation (duplicate email) | `409 Conflict` |
| `23503` | foreign key violation | `400` or `404` |
| `23514` | CHECK constraint failed | `400` |
| `23502` | NOT NULL violated | `400` |

```js
try {
  await pool.query('INSERT INTO users (email) VALUES ($1)', [email]);
} catch (err) {
  if (err.code === '23505') return res.status(409).json({ error: 'email_already_used' });
  throw err;       // anything else is a real bug -> 500
}
```

## 6.7 Migrations (changing tables over time)

`CREATE TABLE IF NOT EXISTS` is fine at the start. Problems appear when you must **change** a table that already has data, and four developers each have their own database. A **migration tool** (e.g. `node-pg-migrate`) keeps numbered files:

```
migrations/
  001_create_goals.sql
  002_add_assist_to_goals.sql      -- ALTER TABLE goals ADD COLUMN assist_player_id INTEGER;
```
It records which files were already applied (in a table inside **your own schema**) and runs only the new ones at startup. Everyone's database ends in the same shape. Adopt it as soon as your first table needs a change.

## 6.8 Looking at your data

```bash
make psql                                  # opens psql as the superuser
```
Then, inside psql:
```sql
\dn                                        -- list schemas
\dt matches.*                              -- list tables in the matches schema
\d matches.goals                           -- describe one table (columns, types, indexes)
SELECT * FROM matches.goals ORDER BY id DESC LIMIT 5;
\q                                         -- quit
```
Or connect a GUI (DBeaver, TablePlus) to `localhost:5432`, database `transcendence`, user = a service role such as `matches_svc`, password from `.env`.

## 6.9 Common mistakes

| Mistake | Result | Fix |
|---|---|---|
| String-building SQL | injection | `$1` placeholders |
| Forgetting `await` on `pool.query` | request answers before the query runs, errors vanish | always `await` |
| Forgetting `client.release()` | pool exhausted, service hangs | `finally { client.release(); }` |
| `SELECT *` on huge tables with no `LIMIT` | slow, huge responses | paginate: `LIMIT $1 OFFSET $2` |
| Joining another service's table | `permission denied for schema` | call its API or consume its events |
| Storing the plain password | catastrophic if leaked | hash it (scrypt/bcrypt/argon2) |
| Storing money in floats | rounding errors | `NUMERIC` or integer cents |

---

# Part 7 — Redis in practice

## 7.1 The mental model

Redis is **one big dictionary in memory shared by services**: you store a **value** under a **key**. Every command is atomic (never half-done). The template gives auth, match and chat a connected client:

```js
const { client: redis } = require('../lib/redis');
```

Redis stores **strings** (and a few structures). To store an object, convert it yourself:
```js
await redis.set('key', JSON.stringify({ a: 1 }));
const obj = JSON.parse(await redis.get('key'));
```

## 7.2 Key naming

All services share one Redis, so **prefix every key with your service**, and use `:` as a separator:

```
auth:session:42:abc123        ← service : thing : userId : tokenId
presence:42                   ← who is online
matches:cache:goals:12        ← cache of match 12's goals
ratelimit:login:203.0.113.5   ← attempts from an IP
ws:match:12                   ← pub/sub channel for live match 12
```

## 7.3 Commands you'll use

| Command (redis-cli) | In code (ioredis) | Meaning |
|---|---|---|
| `SET k v` | `redis.set(k, v)` | store |
| `SET k v EX 60` | `redis.set(k, v, 'EX', 60)` | store and **delete after 60 s** |
| `GET k` | `redis.get(k)` | read (`null` if missing/expired) |
| `DEL k` | `redis.del(k)` | delete |
| `EXISTS k` | `redis.exists(k)` | 1 or 0 |
| `EXPIRE k 60` | `redis.expire(k, 60)` | set/refresh the expiry |
| `TTL k` | `redis.ttl(k)` | seconds left (-2 = gone, -1 = no expiry) |
| `INCR k` | `redis.incr(k)` | atomic +1 (creates at 1) |
| `HSET k field v` / `HGETALL k` | `redis.hset`, `redis.hgetall` | small object (a "hash") |
| `SADD k m` / `SMEMBERS k` | `redis.sadd`, `redis.smembers` | a set (unique members) |
| `PUBLISH ch msg` / `SUBSCRIBE ch` | `redis.publish`, subscriber | pub/sub |

## 7.4 Pattern 1 — Sessions with expiry

```js
// at login (auth-service): remember this token for 15 minutes
await redis.set(`auth:session:${user.id}:${tokenId}`, '1', 'EX', 900);

// when checking a request: is the session still valid?
const alive = await redis.exists(`auth:session:${userId}:${tokenId}`);
if (!alive) return res.status(401).json({ error: 'session_expired' });

// at logout: forget it immediately
await redis.del(`auth:session:${userId}:${tokenId}`);
```
No cleanup job needed: Redis deletes expired keys by itself.

## 7.5 Pattern 2 — "Is the user online?" with a heartbeat

```js
// every time the user's client sends a heartbeat (e.g. every 30 s while the tab is open)
await redis.set(`presence:${userId}`, '1', 'EX', 60);

// is the user online?
const online = (await redis.exists(`presence:${userId}`)) === 1;
```
The user closes the tab → heartbeats stop → the key expires in ≤ 60 s → they're "offline". No code runs, nothing to forget.

## 7.6 Pattern 3 — Cache-aside (the standard cache recipe)

Goal: don't ask Postgres the same question 100 times a second.

```js
async function getGoalsCached(matchId) {
  const key = `matches:cache:goals:${matchId}`;

  const cached = await redis.get(key);                    // 1. look in Redis first
  if (cached) return JSON.parse(cached);                  //    hit: done, Postgres not touched

  const { rows } = await pool.query(                      // 2. miss: ask Postgres (the truth)
    'SELECT * FROM goals WHERE match_id = $1 ORDER BY minute', [matchId]);

  await redis.set(key, JSON.stringify(rows), 'EX', 30);   // 3. keep a copy for 30 s
  return rows;
}

// whenever the data changes, throw the stale copy away:
await redis.del(`matches:cache:goals:${matchId}`);
```
Two golden rules of caching: (1) **always set an expiry**, (2) **invalidate (delete) on every write**, otherwise users see old data.

## 7.7 Pattern 4 — Counters and rate limiting

```js
const key = `ratelimit:login:${ip}`;
const attempts = await redis.incr(key);                   // atomic, safe with many requests at once
if (attempts === 1) await redis.expire(key, 60);          // start the 60 s window on the first attempt
if (attempts > 5) return res.status(429).json({ error: 'too_many_attempts' });
```

## 7.8 Pattern 5 — Pub/sub for live data

```js
// PUBLISHER (e.g. when a goal is recorded)
await redis.publish('ws:match:12', JSON.stringify({ type: 'goal', matchId: 12, minute: 23 }));

// SUBSCRIBER (at service startup). A connection that subscribes can ONLY subscribe,
// so make a dedicated one with duplicate():
const sub = redis.duplicate();
await sub.subscribe('ws:match:12');
sub.on('message', (channel, message) => {
  // forward `message` to every WebSocket client watching match 12
});
```
Messages are **fire-and-forget**: a subscriber that isn't connected at that moment never sees them. That's right for live ticks, wrong for important business events (use RabbitMQ).

**Why pub/sub matters for WebSockets:** if you run two copies of chat-service, a user connected to copy A and a user on copy B can't talk, because each copy only knows its own connections. If each copy publishes incoming messages to Redis and subscribes to the same channel, all copies deliver messages to all their clients.

## 7.9 Looking inside Redis

```bash
make redis-cli
```
```
KEYS auth:*          # list keys (DEBUGGING ONLY: it blocks Redis on big datasets; real code uses SCAN)
GET presence:42
TTL presence:42      # seconds left
SUBSCRIBE ws:match:12     # then, in a second terminal: PUBLISH ws:match:12 hello
```

## 7.10 Common mistakes

| Mistake | Result | Fix |
|---|---|---|
| Treating Redis as the permanent record | data loss after a crash/flush | Postgres is the truth; Redis only caches/derives |
| Keys with no expiry | memory fills up | `EX` on every cache/session key |
| Forgetting to invalidate the cache on writes | stale data on screen | `redis.del(key)` after each write |
| Same key name in two services | one service overwrites the other | prefix with the service name |
| `KEYS *` in production code | freezes Redis | use `SCAN`, or design keys so you know them |
| Storing objects without `JSON.stringify` | `[object Object]` stored | stringify on write, parse on read |
| Using the main connection to `subscribe` | all other commands fail | use `redis.duplicate()` |

---

# Part 8 — RabbitMQ in practice

## 8.1 Why events at all

Without a broker, when a goal is recorded, `match-service` would have to call `stats-service`, then maybe `competition-service`, then a future notification service. It would need to know them all, wait for each, and fail if one is down.

With RabbitMQ, `match-service` **announces** "goal scored" **once**. Whoever cares receives it, whenever they are ready. Adding a new interested service later requires **no change** to `match-service`.

## 8.2 The five concepts

```
publisher ──► [ EXCHANGE ft.events ] ──(binding: "match.*")──► [ QUEUE stats.match_events ] ──► consumer
 match-svc      sorting desk                rule                    mailbox                     stats-svc
```

| Term | Meaning |
|---|---|
| **Publisher / producer** | Sends messages |
| **Exchange** | Receives messages and **routes** them. Stores nothing. Ours: `ft.events`, type `topic` |
| **Routing key** | The label on a message: `match.goal_scored` |
| **Queue** | A **mailbox that stores** messages until a consumer takes them |
| **Binding** | A rule linking an exchange to a queue: "send me messages whose key matches `match.*`" |
| **Consumer** | Reads messages from a queue |
| **Ack / nack** | The consumer's confirmation: *ack* = "processed, delete it"; *nack* = "I failed" |

**Topic wildcards:** `*` = exactly one word, `#` = zero or more words. `match.*` matches `match.goal_scored` and `match.started`. `*.tournament_approved` matches any domain. `#` matches everything.

> ⚠️ **The trap:** the exchange keeps nothing. If **no queue is bound** when a message is published, the message is **silently discarded**. So the **consumer** must create and bind its queue at startup, before events happen.

## 8.3 Designing an event

**Name** (routing key): `<domain>.<what_happened_past_tense>` — `match.goal_scored`, `competition.team_registered`. An event states a **fact that already happened**, not a command.

**Payload** (JSON body). Always include:

| Field | Why |
|---|---|
| `eventId` | A unique id (UUID). Lets consumers detect duplicates |
| `v` | Payload version (`1`). You can change the shape later without breaking consumers |
| `occurredAt` | ISO timestamp of when it happened |
| the data | Enough for consumers to act **without calling back** (matchId, teamId, playerId, minute...) |

```json
{
  "eventId": "6f1c3a52-7d0b-4a7e-9a40-1f2b8a77c9d1",
  "v": 1,
  "occurredAt": "2026-10-23T18:23:41.000Z",
  "matchId": 12, "teamId": 3, "playerId": 10, "minute": 23, "ownGoal": false
}
```
Never put passwords or tokens in events.

## 8.4 Publishing (template helper)

```js
const crypto = require('crypto');
const rabbit = require('../lib/rabbit');

function announceGoal(goal) {
  try {
    rabbit.publish('match.goal_scored', {
      eventId: crypto.randomUUID(),
      v: 1,
      occurredAt: new Date().toISOString(),
      matchId: goal.match_id,
      teamId: goal.team_id,
      playerId: goal.player_id,
      minute: goal.minute,
      ownGoal: goal.own_goal,
    });
  } catch (err) {
    // The goal is ALREADY safely in Postgres. Don't fail the user's request because the broker blinked.
    console.error(JSON.stringify({ msg: 'could not publish event', err: err.message }));
  }
}
```
`rabbit.publish` converts the object to JSON and publishes it as **persistent** to the durable `ft.events` exchange.

## 8.5 Consuming — with acknowledgements and no double counting

```js
'use strict';
const rabbit = require('./lib/rabbit');
const { pool } = require('./lib/db');

const QUEUE = 'stats.goals';

async function startConsumer() {
  await rabbit.ready;                                          // wait until the connection exists
  const ch = rabbit.getChannel();

  await ch.assertQueue(QUEUE, { durable: true });              // MY mailbox; survives broker restarts
  await ch.bindQueue(QUEUE, rabbit.EXCHANGE, 'match.goal_scored');   // "send me goal events"
  ch.prefetch(10);                                             // at most 10 unacknowledged messages at once

  ch.consume(QUEUE, async (msg) => {
    if (!msg) return;
    const client = await pool.connect();
    try {
      const evt = JSON.parse(msg.content.toString());

      await client.query('BEGIN');
      // Idempotency: remember which events we've processed. A duplicate delivery inserts 0 rows.
      const seen = await client.query(
        'INSERT INTO processed_events (event_id) VALUES ($1) ON CONFLICT DO NOTHING', [evt.eventId]);
      if (seen.rowCount === 1 && !evt.ownGoal) {
        await client.query(
          `INSERT INTO player_stats (player_id, goals) VALUES ($1, 1)
           ON CONFLICT (player_id) DO UPDATE SET goals = player_stats.goals + 1`, [evt.playerId]);
      }
      await client.query('COMMIT');

      ch.ack(msg);                                             // success: RabbitMQ deletes the message
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(JSON.stringify({ msg: 'event processing failed', err: err.message }));
      ch.nack(msg, false, false);                              // failed: don't re-queue forever (poison message)
    } finally {
      client.release();
    }
  });
}

module.exports = { startConsumer };
```

| Concept in the code | Why |
|---|---|
| `durable: true` queue | The mailbox survives a RabbitMQ restart |
| `ack` after success | If the service crashes *before* acking, RabbitMQ **redelivers** the message: nothing is lost |
| `processed_events` table | Redelivery means a message can arrive **twice**; the consumer must be **idempotent**, or goals get counted twice |
| `nack(msg, false, false)` | Reject without requeue, so one broken message can't block the queue forever (later: route to a *dead-letter queue* for inspection) |
| `prefetch(10)` | Don't swallow thousands of messages at once |

## 8.6 When NOT to use RabbitMQ

- You need the answer **now** (is this user an admin?) → HTTP call.
- Browsers need an instant update → WebSocket (fed by Redis pub/sub).
- You want to **store** data → Postgres. A queue is a conveyor belt, not a warehouse.

## 8.7 Looking inside RabbitMQ

Open **http://localhost:15672** (login from `grep RABBITMQ .env`):
- **Exchanges** → `ft.events`: shows publish rates.
- **Queues and Streams** → `stats.goals`: *Ready* = waiting messages, *Unacked* = being processed, *Consumers* = how many are connected. **Ready growing forever = nobody is consuming.**
- Click a queue → **Get messages** to peek at the content.
- Click an exchange → **Publish message** to inject a test event by hand.

---

# Part 9 — Complete example: a moderator records a goal

We follow **one action through the entire system**, with real code you can paste.

## 9.1 The story

A moderator presses "Goal!" for player 10 of team 3 in match 12, minute 23. What must happen:

| # | What | Where | Why there |
|---|---|---|---|
| 1 | The goal is **saved permanently** | Postgres `matches.goals` | Truth |
| 2 | The old cached goal list is **thrown away** | Redis | Avoid stale data |
| 3 | Viewers watching the match see it **instantly** | Redis pub/sub → WebSocket | Live push |
| 4 | Stats are **updated** (player 10 now has +1 goal) | RabbitMQ → stats-service → Postgres `stats.player_stats` | Another service's job, in its own time |
| 5 | The moderator gets **`201 Created`** | HTTP response | Confirms success |

```
Moderator's browser
   │ ① POST /api/matches/12/goals {teamId:3, playerId:10, minute:23}
   ▼
 Caddy ──► match-service
              ├─② INSERT into Postgres (matches.goals)  ← the truth, awaited
              ├─③ DEL Redis cache key                    ← invalidate
              ├─④ PUBLISH Redis ws:match:12              ← live viewers (WebSocket)
              ├─⑤ PUBLISH RabbitMQ match.goal_scored     ← announce
              └─⑥ 201 Created  ──────────────► moderator
                                                   │
                       RabbitMQ ──► stats-service ─┴─⑦ UPDATE player_stats (own schema)
```

## 9.2 match-service: `src/routes/index.js`

```js
'use strict';
const crypto = require('crypto');
const { Router } = require('express');
const { pool } = require('../lib/db');
const { client: redis } = require('../lib/redis');
const rabbit = require('../lib/rabbit');

const router = Router();

// Create the table if it doesn't exist (replace by a migration later)
pool
  .query(`
    CREATE TABLE IF NOT EXISTS goals (
      id         SERIAL PRIMARY KEY,
      match_id   INTEGER     NOT NULL,
      team_id    INTEGER     NOT NULL,
      player_id  INTEGER     NOT NULL,
      minute     INTEGER     NOT NULL CHECK (minute BETWEEN 0 AND 130),
      own_goal   BOOLEAN     NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`)
  .catch((err) => console.error(JSON.stringify({ msg: 'cannot create goals table', err: err.message })));

router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

// ---------- POST /api/matches/:id/goals : record a goal ----------
router.post('/:id/goals', async (req, res, next) => {
  try {
    // 1. Read and validate input (answer 400 if wrong)
    const matchId = Number(req.params.id);
    const { teamId, playerId, minute, ownGoal = false } = req.body || {};
    if (![matchId, teamId, playerId, minute].every(Number.isInteger)) {
      return res.status(400).json({
        error: 'invalid_input',
        message: 'matchId (in the URL), teamId, playerId and minute must be integers',
      });
    }
    if (minute < 0 || minute > 130) {
      return res.status(400).json({ error: 'invalid_minute', message: 'minute must be between 0 and 130' });
    }

    // (A real version would also: verify the JWT, check this user is a moderator of the
    //  match's tournament -> 401 / 403, and check the match exists and is live.)

    // 2. SAVE in Postgres: the step that matters. We await it.
    const { rows } = await pool.query(
      `INSERT INTO goals (match_id, team_id, player_id, minute, own_goal)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, match_id AS "matchId", team_id AS "teamId", player_id AS "playerId",
                 minute, own_goal AS "ownGoal", created_at AS "createdAt"`,
      [matchId, teamId, playerId, minute, Boolean(ownGoal)],
    );
    const goal = rows[0];

    // 3. Everything below is a SIDE EFFECT: if one fails, the goal is still saved,
    //    so we log the problem instead of failing the request.
    try {
      await redis.del(`matches:cache:goals:${matchId}`);                       // invalidate the cache
      await redis.publish(`ws:match:${matchId}`, JSON.stringify({ type: 'goal', goal }));   // live viewers
    } catch (err) {
      req.log.warn({ err: err.message }, 'redis step failed');
    }

    try {
      rabbit.publish('match.goal_scored', {                                   // announce to other services
        eventId: crypto.randomUUID(),
        v: 1,
        occurredAt: new Date().toISOString(),
        matchId, teamId, playerId, minute, ownGoal: Boolean(ownGoal),
      });
    } catch (err) {
      req.log.warn({ err: err.message }, 'rabbitmq publish failed');
    }

    // 4. Answer: 201 Created + the new goal as JSON
    return res.status(201).json(goal);
  } catch (err) {
    return next(err);        // Express 4 doesn't catch errors in async handlers by itself: forward them
  }
});

// ---------- GET /api/matches/:id/goals : list goals (cache-aside) ----------
router.get('/:id/goals', async (req, res, next) => {
  try {
    const matchId = Number(req.params.id);
    if (!Number.isInteger(matchId)) return res.status(400).json({ error: 'invalid_match_id' });

    const key = `matches:cache:goals:${matchId}`;
    const cached = await redis.get(key);
    if (cached) return res.set('X-Cache', 'HIT').json(JSON.parse(cached));

    const { rows } = await pool.query(
      `SELECT id, match_id AS "matchId", team_id AS "teamId", player_id AS "playerId",
              minute, own_goal AS "ownGoal", created_at AS "createdAt"
         FROM goals WHERE match_id = $1 ORDER BY minute, id`,
      [matchId],
    );
    await redis.set(key, JSON.stringify(rows), 'EX', 30);
    return res.set('X-Cache', 'MISS').json(rows);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
```

Why `AS "matchId"`? Postgres columns use `snake_case` (`match_id`), but the **JSON contract** uses `camelCase` (`matchId`). The SQL `AS` renames columns on the way out.

## 9.3 stats-service: the consumer and the read route

**`src/consumers.js`** — the consumer from section 8.5, plus table creation. Add the two tables at the top of the file's `startConsumer`:

```js
'use strict';
const rabbit = require('./lib/rabbit');
const { pool } = require('./lib/db');

const QUEUE = 'stats.goals';

async function createTables() {
  await pool.query('CREATE TABLE IF NOT EXISTS processed_events (event_id UUID PRIMARY KEY, processed_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  await pool.query('CREATE TABLE IF NOT EXISTS player_stats (player_id INTEGER PRIMARY KEY, goals INTEGER NOT NULL DEFAULT 0)');
}

async function startConsumer() {
  await createTables();
  await rabbit.ready;
  const ch = rabbit.getChannel();
  await ch.assertQueue(QUEUE, { durable: true });
  await ch.bindQueue(QUEUE, rabbit.EXCHANGE, 'match.goal_scored');
  ch.prefetch(10);

  ch.consume(QUEUE, async (msg) => {
    if (!msg) return;
    const client = await pool.connect();
    try {
      const evt = JSON.parse(msg.content.toString());
      await client.query('BEGIN');
      const seen = await client.query(
        'INSERT INTO processed_events (event_id) VALUES ($1) ON CONFLICT DO NOTHING', [evt.eventId]);
      if (seen.rowCount === 1 && !evt.ownGoal) {
        await client.query(
          `INSERT INTO player_stats (player_id, goals) VALUES ($1, 1)
           ON CONFLICT (player_id) DO UPDATE SET goals = player_stats.goals + 1`, [evt.playerId]);
      }
      await client.query('COMMIT');
      ch.ack(msg);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(JSON.stringify({ msg: 'event processing failed', err: err.message }));
      ch.nack(msg, false, false);
    } finally {
      client.release();
    }
  });
}

module.exports = { startConsumer };
```

**`src/routes/index.js`** in stats-service:

```js
'use strict';
const { Router } = require('express');
const { pool } = require('../lib/db');
const { startConsumer } = require('../consumers');

const router = Router();

startConsumer().catch((err) =>
  console.error(JSON.stringify({ msg: 'consumer failed to start', err: err.message })));

router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

// GET /api/stats/players/:id
router.get('/players/:id', async (req, res, next) => {
  try {
    const playerId = Number(req.params.id);
    if (!Number.isInteger(playerId)) return res.status(400).json({ error: 'invalid_player_id' });
    const { rows } = await pool.query('SELECT goals FROM player_stats WHERE player_id = $1', [playerId]);
    return res.json({ playerId, goals: rows.length ? rows[0].goals : 0 });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
```

## 9.4 The live part (sketch)

To push to browsers, match-service needs a **WebSocket server**. This is a sketch showing the idea, not a drop-in file (it needs `npm install ws` plus `make build s=match-service`, and the HTTP `server` object from `index.js` must be exported so `ws` can attach to it):

```javascript
const { WebSocketServer } = require('ws');
const wss = new WebSocketServer({ server, path: '/ws/matches/' });    // `server` = the HTTP server from index.js

const sub = redis.duplicate();                                        // dedicated subscriber connection
sub.psubscribe('ws:match:*');                                         // listen to every match channel
sub.on('pmessage', (_pattern, channel, message) => {
  const matchId = channel.split(':')[2];
  for (const socket of wss.clients) {
    if (socket.matchId === matchId && socket.readyState === 1) socket.send(message);   // push to watchers
  }
});

wss.on('connection', (socket, req) => {
  // the browser connects to /ws/matches/?matchId=12
  socket.matchId = new URL(req.url, 'http://x').searchParams.get('matchId');
});
```

## 9.5 The browser side (Angular)

```ts
// match-api.service.ts
@Injectable({ providedIn: 'root' })
export class MatchApi {
  constructor(private http: HttpClient) {}

  addGoal(matchId: number, body: { teamId: number; playerId: number; minute: number }) {
    return this.http.post<Goal>(`/api/matches/${matchId}/goals`, body);   // relative URL: same origin, no CORS
  }
  goals(matchId: number) {
    return this.http.get<Goal[]>(`/api/matches/${matchId}/goals`);
  }
}

// live updates
const socket = new WebSocket(`wss://${location.host}/ws/matches/?matchId=12`);
socket.onmessage = (e) => {
  const msg = JSON.parse(e.data);              // { type: 'goal', goal: {...} }
  if (msg.type === 'goal') { /* add msg.goal to the screen */ }
};
```

## 9.6 Test it and check every store

**Step 1 — send the request.** In `https://localhost:8443/test/tester.html`: method `POST`, path `/api/matches/12/goals`, body:
```json
{ "teamId": 3, "playerId": 10, "minute": 23 }
```
Expected: `HTTP 201` and a body with `"id": 1, "matchId": 12, ...`. Try bad inputs too: `"minute": 999` → `400 invalid_minute`; omit `playerId` → `400 invalid_input`.

**Step 2 — Postgres (the truth).**
```bash
make psql
```
```sql
SELECT * FROM matches.goals;                        -- your goal is there
```

**Step 3 — the cache.** `GET /api/matches/12/goals` in the tester twice; inspect the response header with curl:
```bash
curl -ks -D - -o /dev/null https://localhost:8443/api/matches/12/goals | grep -i x-cache    # MISS
curl -ks -D - -o /dev/null https://localhost:8443/api/matches/12/goals | grep -i x-cache    # HIT
make redis-cli
> GET matches:cache:goals:12
> TTL matches:cache:goals:12            # counts down from 30
```
Post another goal, then GET again: it's a `MISS` again because the write deleted the cache.

**Step 4 — RabbitMQ.** Open http://localhost:15672 → *Queues and Streams* → `stats.goals`. *Ready* should be `0` (already consumed), and the *message rates* graph shows activity.

**Step 5 — the other service's database.**
```bash
make psql
```
```sql
SELECT * FROM stats.player_stats;                   -- player 10 has goals = 1
SELECT * FROM stats.processed_events;               -- the event id, recorded for idempotency
```
And through the API: `GET /api/stats/players/10` → `{"playerId":10,"goals":1}`.

**Step 6 — the resilience experiment (the point of RabbitMQ).**
```bash
docker compose stop stats-service
# POST 3 more goals for player 10 in the tester -> all return 201: match-service doesn't care that stats is down
# GET /api/stats/players/10 -> still 1 (stats didn't see them)
docker compose start stats-service
# a few seconds later: GET /api/stats/players/10 -> 4. The queue kept the 3 events until stats came back.
```
That is **eventual consistency** in action.

**Step 7 — follow the request in the logs.**
```bash
make logs s=caddy           # the access-log line:  "POST /api/matches/12/goals" 201
make logs s=match-service   # JSON line: request completed, statusCode 201
make logs s=stats-service   # (if you log in the consumer) the event processing
```

---

# Part 10 — The front-end / back-end contract

The front end and back end can't see each other's code. **The only thing they share is the API: paths, methods, JSON shapes and status codes.** Agree on it *before* coding, and write it down.

## 10.1 Conventions to agree on

| Topic | Convention |
|---|---|
| Field names in JSON | `camelCase`: `matchId`, `playerId` |
| Ids | integers (or UUID strings): pick one and keep it |
| Dates and times | ISO 8601 in UTC as text: `"2026-10-23T18:23:41.000Z"` |
| Booleans | real `true`/`false`, never `"true"` |
| Lists | return a plain array, or `{ "items": [...], "total": 120 }` if paginated |
| Pagination | `?limit=20&offset=40` |
| Errors | one shape everywhere: `{ "error": "email_already_used", "message": "Human readable text" }` |
| Success codes | `200` read/update, `201` created, `204` deleted/no content |
| Auth | `Authorization: Bearer <JWT>` on every protected request |
| Empty result | `[]` for a list (not 404); `404` only when a specific thing doesn't exist |

**Error handling in the browser** depends on status codes: `400` → show the validation message; `401` → send the user to the login page (token missing/expired); `403` → "you're not allowed"; `404` → "not found"; `409` → "already exists"; `5xx` → "something went wrong, try again".

## 10.2 One line per endpoint, in a shared document

Keep a table like this in `docs/API.md` and update it in the same Pull Request that changes an endpoint:

| Method | Path | Auth | Request body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/api/auth/register` | none | `{username, email, password}` | `201 {id, username, email}` | `400 invalid_*`, `409 email_already_used` |
| POST | `/api/auth/login` | none | `{email, password}` | `200 {token, user}` | `400`, `401 bad_credentials` |
| POST | `/api/matches/:id/goals` | moderator | `{teamId, playerId, minute, ownGoal?}` | `201 {id, matchId, ...}` | `400`, `401`, `403`, `404` |
| GET | `/api/matches/:id/goals` | none | — | `200 [{id, matchId, ...}]` | `400` |

The HTML test pages are the **executable** version of this table: if the table says it exists, a form in `tests-ui/` should be able to call it.

## 10.3 Attaching the token automatically (Angular)

Instead of adding the header to every call, one **interceptor** (a function that touches every outgoing request) does it:

```ts
// core/auth.interceptor.ts
import { HttpInterceptorFn } from '@angular/common/http';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('token');
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);
};
// app.config.ts:  provideHttpClient(withInterceptors([authInterceptor]))
```

## 10.4 Verifying the JWT in a service (Express middleware)

A **middleware** that every protected route can use (needs `npm install jsonwebtoken` and `make build s=<service>`):

```javascript
const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'missing_token' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);     // checks signature and expiry; gives the payload
    return next();
  } catch (_err) {
    return res.status(401).json({ error: 'invalid_token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) =>
    roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'forbidden' });
}

// usage:  router.post('/:id/goals', requireAuth, requireRole('moderator', 'admin'), handler)
```

---

# Part 11 — Cheat sheets and common mistakes

## 11.1 "Which tool?" in one table

| I want to... | Use |
|---|---|
| Keep something forever | **Postgres** |
| Filter, sort, count, join | **Postgres** |
| Remember something briefly, with automatic expiry | **Redis** (`EX`) |
| Make a repeated read faster | **Redis** cache-aside |
| Count attempts / enforce a rate limit | **Redis** `INCR` + `EXPIRE` |
| Show something instantly on connected screens | **Redis pub/sub** → **WebSocket** |
| Tell other services "this happened" | **RabbitMQ** event |
| Get an answer from another service now | **HTTP call** to its internal URL |
| Let the browser read or change data | **HTTP API** through Caddy |

## 11.2 Common architecture mistakes

| Mistake | Why it hurts | Instead |
|---|---|---|
| Browser calls `http://localhost:3004` directly | Services aren't published; also breaks HTTPS and CORS | Relative URL `/api/matches/...` through Caddy |
| Using `localhost` between containers | It means "myself" | Service names / env variables |
| Joining another service's tables | Blocked, and couples services | Their API or their events |
| Doing the work for event consumers inside the HTTP request | Slow, fragile | Publish an event |
| Publishing an event *before* saving to Postgres | Others react to something that may not exist | Save first, then announce |
| Failing the request when the cache or broker hiccups | Redis/RabbitMQ outage takes the whole feature down | Wrap side effects in try/catch and log |
| Consumers that aren't idempotent | Double-counted stats | Track `eventId` |
| Treating Redis as the truth | Data loss | Postgres is the truth |
| Forgetting `await` | Errors vanish, wrong order | Always `await` async calls |
| Forgetting `return` after `res.status(...).json(...)` | "Cannot set headers after they are sent" | `return res...` |
| No timeout on service-to-service calls | One slow service freezes everyone | `AbortSignal.timeout(3000)` |
| Inconsistent JSON shapes between endpoints | Front end full of special cases | Agree on conventions (Part 10) |

## 11.3 "My feature doesn't work": follow the request

Walk the path from the outside in; the first step that looks wrong is the culprit:

| Step | Check | Command / place |
|---|---|---|
| 1 | Did the browser send it, and what status came back? | Browser F12 → **Network** tab |
| 2 | Did Caddy receive it and where did it send it? | `make logs s=caddy` (JSON access log: look for your path and status) |
| 3 | `502`? The service is down | `make ps`, `make logs s=<service>` |
| 4 | Did the service run your handler? | `make logs s=<service>` (JSON line with `statusCode`) |
| 5 | Is it a code error (500)? | The same logs show the error message and line |
| 6 | Was the data saved? | `make psql` → `SELECT ... FROM <schema>.<table>` |
| 7 | Cache involved? | `make redis-cli` → `GET key`, `TTL key` |
| 8 | Event not arriving? | http://localhost:15672 → queue *Ready/Unacked/Consumers* |
| 9 | Service can't reach another container? | `docker compose exec <svc> wget -qO- http://other:port/health` |

---

# Part 12 — Practice exercises

Do these in order; each uses something from this document.

1. **Raw HTTP.** From a terminal run `curl -ks -i https://localhost:8443/api/auth/ping`. Identify the status line, two headers, and the body.
2. **Follow a request.** Call `/api/matches/ping` in the tester, then find the matching lines in `make logs s=caddy` and `make logs s=match-service`.
3. **Container DNS.** Run `docker compose exec match-service wget -qO- http://stats-service:3005/health`. Then try `http://localhost:3005/health` from the same place and explain why it fails.
4. **Postgres.** In `make psql`, create `CREATE TABLE matches.notes (id SERIAL PRIMARY KEY, body TEXT NOT NULL);`, insert two rows, select them, then run `SELECT * FROM users.anything;` as `auth_svc` to see the permission wall (`docker compose exec postgres psql -U auth_svc -d transcendence -c "SELECT 1 FROM users.x"`).
5. **Redis expiry.** In `make redis-cli`: `SET demo hello EX 20`, then run `TTL demo` a few times and `GET demo` after 20 seconds.
6. **Redis pub/sub.** Two terminals: `SUBSCRIBE ws:test` in one, `PUBLISH ws:test hello` in the other. Stop the subscriber, publish again, restart the subscriber: confirm the missed message is gone.
7. **RabbitMQ.** In the management UI, create a queue, bind it to `ft.events` with `match.*`, publish `match.goal_scored` by hand, fetch it with *Get messages*. Publish `competition.x` and observe "not routed".
8. **The goal flow.** Implement section 9.2 and 9.3 in a branch, run section 9.6 step by step, including the "stop stats-service" experiment.
9. **Break it on purpose.** Stop Redis (`docker compose stop redis`), post a goal, and check what the response is. Then decide whether your handler should still return `201`.
10. **Write the contract.** Add the five endpoints you built to `docs/API.md` in the table format of 10.2.

---

*If something in this document disagrees with what you observe in the running system, trust the running system and fix this document in the same Pull Request.*
