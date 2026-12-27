*This project has been created as part of the 42 curriculum by yel-hamr, saamouss, mohalaou, sessaki.*

# PITCH (ft_transcendence)

## Description

**PITCH** is a web platform for organizing and following football tournaments. An organizer creates a tournament, players form teams and register, the bracket or league is generated, and every match can be followed live. Statistics and standings update by themselves from the match results.

**Key features**

- Knockout and league tournaments, with registration, team review, seeding, brackets and standings
- Teams with invites and join requests
- Live matches: lineups, goals, cards and substitutions appear without reloading the page
- Player, team and tournament statistics
- Accounts with email verification, Google login and two-factor authentication
- Profiles, avatars, friends and online status
- Live notifications
- Three global roles (player, organizer, admin), plus moderators per tournament
- Centralized logs, monitoring, a status page and automatic backups

## Instructions

### Prerequisites

| Tool | Notes |
|---|---|
| Docker with Docker Compose v2 | Regular or rootless. On Windows, use WSL 2 |
| GNU Make, Bash, OpenSSL | Used by `make init` |
| Google Chrome | Latest stable version |
| Memory | `make up` runs 10 containers. `make up-all` runs 21, including Elasticsearch, and needs much more RAM |

Node.js is not needed on your machine: it runs inside the containers.

### Run the project

```bash
git clone https://github.com/Youshy17/ft_transcendence.git
cd ft_transcendence
make init       # once: creates .env with random passwords, and the JWT keys
make up         # the application
```

Then open **https://localhost:8443**. The browser warns about the certificate the first time, because it is signed by Caddy's local authority: choose *Advanced*, then *Proceed*.

The first start takes several minutes, since each container installs its libraries.

To also start logging, monitoring, the status page and backups:

```bash
make up-all
make urls       # the address of every web interface
```

### Configuration

`make init` creates `.env` from [.env.example](.env.example). `.env` and the keys are ignored by Git. Running it again only adds missing variables.

These must be filled in by hand:

| Variables | Needed for |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google login (optional) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | **Signing up by email**, since a code is sent to confirm the address, and 2FA codes |
| `HTTP_PORT`, `HTTPS_PORT`, `PUBLIC_URL` | Using other ports (optional, 8080 and 8443 by default) |

### Useful commands

| Command | What it does |
|---|---|
| `make` | Lists every command |
| `make ps` | Containers and their health |
| `make up` again | Rebuilds the front end after a change in `frontend/` |
| `make restart s=auth-service` | Restarts one service after a change in its code |
| `make logs s=auth-service` | Follows the logs of one container |
| `make down` | Stops everything and keeps the data |
| `make backup-now` | Makes a backup now |
| `make restore f=backups/<file>.sql.gz` | Replaces the database with a backup |
| `make reset` | **Deletes all data** and starts again |

### If something goes wrong

| Problem | Fix |
|---|---|
| A container is unhealthy | `make logs s=<service>`. On the first start, wait for `npm install` to finish |
| `cannot expose privileged port` | Rootless Docker needs ports above 1024: keep 8080 and 8443 in `.env` |
| `password authentication failed` | The passwords in `.env` changed after the database was created. `make reset` fixes it but deletes all data |
| Filebeat or cAdvisor cannot mount a folder | Start with `make up-all`, not `docker compose up`: the Makefile finds Docker's folder |

## Team Information

| Member | Role(s) | Responsibilities |
|---|---|---|
| Youssef El Hamrani (`yel-hamr`) | Technical Lead, Developer (DevOps) | Infrastructure and DevOps: Docker, HTTPS, logging, monitoring, backups |
| Salaheddine Amoussaoui (`saamouss`) | Developer (back end) | Back end: auth-service, match-service and notification-service |
| Mohammed Alaoui Mrani (`mohalaou`) | Project Manager, Developer (back end) | Back end: user-service, competition-service and stats-service |
| Sofyane Essaki (`sessaki`, `sakiSOF1` on GitHub) | Product Owner, Developer (front end) | Front end: design, pages and integration with the API |

## Project Management

- **Work split:** by area. Each back-end service, the front end and the infrastructure has one main owner.
- **Version control:** Git and GitHub, with feature branches (`feat/...`) and pull requests merged into `infra/foundation`.
- **Meetings and planning:** the whole team met twice a week, and every day during the last two weeks.
- **Task tracking:** tasks were followed during the meetings and on Discord.
- **Communication:** Discord.

## Technical Stack

| Part | Technologies |
|---|---|
| Front end | React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Socket.IO client |
| Back end | NestJS 12 (user, competition, stats) and Express 4 (auth, match, notification), on Node.js 24 |
| ORM | TypeORM (NestJS services), Sequelize (auth, match). notification-service uses plain SQL for its single table |
| Database | PostgreSQL 16 |
| Messages and cache | RabbitMQ 3.13, Redis 7 |
| Entrance and HTTPS | Caddy 2 |
| Logging | Filebeat, Logstash, Elasticsearch and Kibana 8.14 |
| Monitoring | Prometheus, Grafana, node-exporter, cAdvisor, postgres-exporter |
| Status page | Gatus |

**Why these choices**

- **PostgreSQL:** tournaments, teams and matches are strongly related data. Transactions and constraints protect them when several users act at once, and separate schemas and logins isolate the services inside one server.
- **Microservices:** each service has one responsibility and its own data, so each member could work without blocking the others.
- **RabbitMQ:** a finished match concerns several services. Events let them react on their own, and wait in a queue if a service is down.
- **Redis:** short-lived data such as sessions, login codes and rate limits, and broadcasting live match updates.
- **Caddy:** a short configuration, and it creates its own HTTPS certificates.

### Architecture

**The application** (`make up`, 10 containers)

```mermaid
flowchart LR
  B[Browser] -->|HTTPS, WSS| C[Caddy]
  C --> F[built React files]
  C --> A[auth-service]
  C --> U[user-service]
  C --> K[competition-service]
  C --> M[match-service]
  C --> S[stats-service]
  C --> N[notification-service]
  A & U & K & M & S & N --> P[(PostgreSQL)]
  A & M --> R[(Redis)]
  A & U & K & M & S & N <-->|events| Q[[RabbitMQ]]
```

The browser only talks to Caddy. Services call each other on the private Docker network or exchange events.

**The DevOps tools** (added by `make up-all`, 11 more containers)

```mermaid
flowchart LR
  APP[Application containers]
  P[(PostgreSQL)]
  AV[Uploaded avatars]
  HOST[Host machine]

  subgraph LOG[Logging]
    FB[Filebeat] --> LS[Logstash] --> ES[(Elasticsearch)] --> KB[Kibana]
  end
  subgraph MON[Monitoring]
    NE[node-exporter] --> PR[Prometheus]
    CA[cAdvisor] --> PR
    PE[postgres-exporter] --> PR
    PR --> GR[Grafana]
  end
  subgraph OPS[Status page and backups]
    GA[Gatus]
    BK[backup] --> BF[backups folder]
  end

  APP -->|logs| FB
  APP -->|metrics of the 6 services| PR
  APP -->|container usage| CA
  APP -->|health checks| GA
  HOST -->|CPU, memory, disk| NE
  P --> PE
  P -->|dump every 24 h| BK
  AV --> BK
```

Arrows follow the data: the tools read from the application, which works the same without them. Filebeat, cAdvisor and Gatus also cover PostgreSQL, Redis and RabbitMQ, and the first two read the DevOps containers as well. The web pages of these tools do not go through Caddy: they open only on the machine that runs the project (`make urls`).

## Database Schema

One PostgreSQL database, with **one schema and one login per service**. A service cannot read another service's tables, so links between schemas are plain UUIDs (dotted lines) and not foreign keys (solid lines).

```mermaid
erDiagram
  AUTH_USERS ||..o| USERS : "same id"
  USERS ||--o| PLAYER_PROFILES : has
  USERS ||--o{ FRIENDSHIPS : "requests or receives"
  TOURNAMENTS ||--o{ TOURNAMENT_TEAMS : contains
  TOURNAMENTS ||--o{ TOURNAMENT_MODERATORS : "run by"
  TOURNAMENTS ||--o{ FIXTURES : schedules
  TOURNAMENT_TEAMS ||--o{ TEAM_MEMBERS : has
  TOURNAMENT_TEAMS ||--o{ TEAM_REQUESTS : receives
  TOURNAMENT_TEAMS ||--o{ FIXTURES : plays
  USERS ||..o{ TEAM_MEMBERS : "is"
  FIXTURES ||..o| MATCHES : "same id"
  MATCHES ||--o{ LINEUPS : has
  MATCHES ||--o{ MATCH_EVENTS : has
  USERS ||..o{ NOTIFICATIONS : receives
```

| Schema | Table | Key fields |
|---|---|---|
| `auth` | `users` | `id` uuid, `email` varchar unique, `password_hash` varchar, `role` text[], `google_id` varchar, `two_factor_enabled` boolean, `email_verified_at` timestamptz |
| `users` | `users` | `id` uuid, `username` varchar unique, `first_name`, `last_name` varchar, `date_of_birth` date, `avatar_file` varchar, `roles` enum[], `deleted_at` timestamptz |
| | `player_profiles` | `user_id` uuid unique, `position` enum, `preferred_foot` enum, `gender` enum, `height`, `weight` real, `jersey_number` smallint |
| | `friendships` | `requester_id`, `addressee_id` uuid, `status` enum (pending, accepted, rejected, blocked) |
| `competition` | `tournaments` | `id` uuid, `name` varchar, `format` enum, `gender` enum, `status` enum, `start_date` timestamptz, `max_teams` smallint, `winner_team_id` uuid |
| | `tournament_teams` | `id` uuid, `tournament_id` uuid, `name` varchar, `leader_id` uuid, `status` enum, `seed` smallint |
| | `team_members` | `team_id`, `tournament_id`, `user_id` uuid. Unique per tournament and user |
| | `team_requests` | `team_id`, `user_id` uuid, `type` enum (invite, join), `status` enum |
| | `tournament_moderators` | `tournament_id`, `user_id` uuid (primary key together) |
| | `fixtures` | `id` uuid, `round`, `position` smallint, `home_team_id`, `away_team_id` uuid, `status` enum, `home_score`, `away_score` smallint, `next_fixture_id` uuid |
| `matches` | `matches` | `id` uuid (the fixture's id), `status` enum, `home_score`, `away_score` integer, `started_at`, `finished_at` timestamptz, `winner_team_id` uuid |
| | `lineups` | `match_id`, `user_id` uuid (primary key together), `team_id` uuid, `role` enum (starter, bench) |
| | `match_events` | `id`, `match_id`, `player_id` uuid, `type` enum (goal, card, substitution), `minute` integer |
| | `outbox` | `id` uuid, `routing_key` text, `payload` jsonb, `published_at` timestamptz: events waiting to be sent |
| `stats` | `player_tournament_stats` | `tournament_id`, `user_id` uuid (primary key together), `goals`, `assists`, `matches_played` int |
| | `team_tournament_stats` | `tournament_id`, `team_id` uuid (primary key together), `won`, `drawn`, `lost`, `goals_for` int |
| | `tournaments`, `teams` | Local copies of the names and states received by events |
| | `applied_match_events`, `match_appearances`, `match_results` | What was already counted, so that a correction can be undone exactly |
| `notifications` | `notifications` | `id`, `user_id`, `event_id` uuid, `type`, `title`, `link` text, `data` jsonb, `read_at` timestamptz |

Services that consume events also keep the ids they already handled, so an event delivered twice counts once.

## Features List

| Feature | What it does | Worked on by |
|---|---|---|
| Sign-up and login | Email and password (hashed with bcrypt), email verification, rate limiting, sessions that can be revoked | Salaheddine (API), Sofyane (UI) |
| Google login | OAuth 2.0 sign-in | Salaheddine (API), Sofyane (UI) |
| Two-factor authentication | 6-digit code sent by email | Salaheddine (API), Sofyane (UI) |
| Profiles and avatars | Edit a profile, upload a picture, default avatar | Mohammed (API), Sofyane (UI) |
| Public profile page | Anyone can open a user's page (`/users/...`) to see their player details, matches and statistics, and logged-in users can add them as a friend | Mohammed (API), Sofyane (UI) |
| Friends | Requests, blocking and online status | Mohammed (API), Sofyane (UI) |
| Roles and administration | Admins search, edit, delete and restore users, and change their roles | Mohammed (API), Sofyane (UI) |
| Tournaments | Creation, registration, seeding, brackets, league tables, moderators | Mohammed (API), Sofyane (UI) |
| Teams | Creation, invites, join requests, review by the organizer | Mohammed (API), Sofyane (UI) |
| Live matches | Lineups, goals, cards, substitutions and results, pushed to every viewer | Salaheddine (API), Sofyane (UI) |
| Match corrections | Fix a finished match: bracket, standings and statistics follow | Salaheddine (API), Sofyane (UI) |
| Statistics | Players, teams, tournaments and leaderboards | Mohammed (API), Sofyane (UI) |
| Notifications | Stored per user and pushed live | Salaheddine (API), Sofyane (UI) |
| Search | Tournaments and users, with filters, sorting and pages | Mohammed (API), Sofyane (UI) |
| HTTPS entrance | Caddy routes every request and hides the services | Youssef |
| Logs, monitoring, status page, backups | ELK for logs, Prometheus and Grafana for charts and alerts, a Gatus status page, and daily backups with a command that restores one | Youssef |

## Modules

| Module | Type | Points | Worked on by |
|---|---|---|---|
| Web: framework for the front end and the back end | Major | 2 | All |
| Web: real-time features with WebSockets | Major | 2 | Salaheddine, Sofyane |
| Web: ORM | Minor | 1 | Mohammed, Salaheddine |
| Web: notification system | Minor | 1 | Salaheddine, Sofyane |
| Web: custom design system | Minor | 1 | Sofyane |
| Web: advanced search | Minor | 1 | Mohammed, Sofyane |
| User Management: standard user management | Major | 2 | Mohammed, Salaheddine, Sofyane |
| User Management: OAuth 2.0 | Minor | 1 | Salaheddine, Sofyane |
| User Management: advanced permissions | Major | 2 | Mohammed, Salaheddine, Sofyane |
| User Management: 2FA | Minor | 1 | Salaheddine, Sofyane |
| DevOps: log management with ELK | Major | 2 | Youssef |
| DevOps: monitoring with Prometheus and Grafana | Major | 2 | Youssef |
| DevOps: back end as microservices | Major | 2 | Youssef, Salaheddine, Mohammed |
| DevOps: health checks, status page, backups, disaster recovery | Minor | 1 | Youssef |
| Module of choice: friends system with requests and blocking | Minor | 1 | Mohammed, Sofyane |
| **Total** | 7 major, 8 minor | **22** | 14 are required |

**Why we chose them, and how they are implemented**

- **Frameworks:** React for a large interactive interface. Express and NestJS for the services.
- **Real-time:** followers of a match must see a goal at once. Socket.IO runs in match-service, where browsers join the room of a match or a tournament and Redis relays the messages, and in notification-service.
- **ORM:** models and relations live in the code. TypeORM and Sequelize create and use the tables.
- **Notifications:** players must know about invites, reviews and matches. notification-service turns RabbitMQ events into stored notifications and pushes them.
- **Design system:** every page must look like the same product. One color palette, two fonts (Barlow Condensed for headings, Inter for text) and Lucide icons are shared by more than 10 reusable components, such as `Button`, `Badge`, `Panel`, `Notice`, `EmptyState`, `PageHeader`, `PageTabs`, `AccountField`, `SettingsCard`, `DetailList` and `ButtonLink`.
- **Advanced search:** tournaments and users can be searched, filtered, sorted and browsed by page.
- **User management:** profiles, avatars with a default one, friends and online status are the base of a team platform.
- **OAuth 2.0 and 2FA:** easier sign-in with Google, and a second step by email for those who want more security.
- **Advanced permissions:** a tournament needs people with different rights. Each service checks the roles again, and the interface shows different pages and actions.
- **ELK:** with this many containers, logs must be in one place. Filebeat collects them, Logstash structures them, Elasticsearch stores them and Kibana shows a dashboard. Logs are archived in daily snapshots kept 90 days, and deleted from the live index after 14 days. Every access needs a password.
- **Prometheus and Grafana:** metrics of the services, containers, host and database, two custom dashboards, and six alert rules. Grafana needs a login.
- **Microservices:** six services with their own data, talking through REST and RabbitMQ.
- **Health and backups:** Docker health checks, a status page, a backup every 24 hours, and a command that checks a backup before restoring it.
- **Friends system (module of choice):** players build teams with people they know, so they need a safe way to connect. It goes further than the friend list of standard user management: requests can be accepted, declined or cancelled, a declined person must wait 30 days before asking again, and a blocked person is never told. The main difficulty is two people acting at the same moment, so user-service locks the pair and handles one change at a time. New and accepted requests also arrive as live notifications.

## Individual Contributions

### Youssef El Hamrani (`yel-hamr`)

- Docker Compose setup, Makefile, setup scripts and the shared Node.js image
- HTTPS and routing with Caddy, one database login and schema per service
- ELK logging, Prometheus and Grafana monitoring, status page, backups and restore
- The first service templates
- **Challenges:** connecting everyone's work meant understanding parts I had not written, so I had to learn the basics of several technologies, from the front end to the databases, before I could make them run together.

### Salaheddine Amoussaoui (`saamouss`)

- auth-service: registration, email verification, login, sessions, Google login, 2FA and rate limiting
- match-service: match rules, lineups, live events and Socket.IO
- The outbox, which keeps match events until RabbitMQ has received them
- notification-service: turns the events of the other services into stored notifications, and pushes them live
- **Challenges:** Keeping microservices in sync. When a match finished, the result was saved, but the RabbitMQ message could be lost if RabbitMQ was down. We now save the message in an outbox table, and a job retries every 5 seconds until it is sent.

### Mohammed Alaoui Mrani (`mohalaou`)

- user-service: profiles, roles, players, avatars, friends and online status
- competition-service: tournaments, teams, brackets and standings
- stats-service: statistics computed from events
- Database migrations of these services
- **Challenges:** some rules looked simple until unusual cases appeared, so we learned to agree on them as a team before writing the code.

### Sofyane Essaki (`sessaki`)

- The design and every page of the front end: home page, account pages, dashboard, tournaments, teams, matches and administration
- Session handling, live match and notification updates in the browser
- **Challenges:** there was a lot of information to show without confusing the user, so the pages were simplified step by step with feedback from the team.

## Resources

- [Docker Compose](https://docs.docker.com/compose/) and [Caddy](https://caddyserver.com/docs/)
- [React](https://react.dev/), [Vite](https://vite.dev/) and [TanStack Query](https://tanstack.com/query/latest)
- [NestJS](https://docs.nestjs.com/), [Express](https://expressjs.com/), [TypeORM](https://typeorm.io/) and [Sequelize](https://sequelize.org/)
- [PostgreSQL](https://www.postgresql.org/docs/16/), [Redis](https://redis.io/docs/latest/) and [RabbitMQ tutorials](https://www.rabbitmq.com/tutorials)
- [Socket.IO](https://socket.io/docs/v4/)
- [Elastic Stack](https://www.elastic.co/guide/index.html), [Prometheus](https://prometheus.io/docs/) and [Grafana](https://grafana.com/docs/)
- [JSON Web Tokens](https://jwt.io/introduction) and the [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/)

### How AI was used

AI was mainly used for three tasks:

- **Debugging:** understanding error messages and container logs, and finding the cause of a problem before fixing it.
- **Testing:** checking that a feature works from start to end, and looking for the cases we had not thought of.
- **Review:** reading parts of the code and configuration again to find mistakes, security problems.
