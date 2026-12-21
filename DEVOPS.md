# DevOps of ft_transcendence

What the infrastructure does, which file does it, and how to show it.
Everything runs with Docker Compose on one private network, `ft-net`.

## 1. Architecture in one paragraph

The browser only ever talks to **Caddy** (HTTPS). Caddy sends `/api/<service>/...` and `/ws/...`
to the right back-end service and everything else to the React front-end. The six services share
one **PostgreSQL** (one schema and one login per service), **Redis** and **RabbitMQ**.
Monitoring, logging and operations are extra Compose files added on top of the core.

| Compose file | Containers |
|---|---|
| `docker-compose.yml` (core, `make up`) | caddy, frontend, auth-service, user-service, competition-service, match-service, stats-service, notification-service, postgres, redis, rabbitmq |
| `docker-compose.monitoring.yml` | prometheus, grafana, node-exporter, cadvisor, postgres-exporter |
| `docker-compose.logging.yml` | elasticsearch, elk-setup, logstash, filebeat, kibana |
| `docker-compose.ops.yml` | status-page, backup |

`make up-all` starts all four files. Every Node container (6 services + front-end) uses the same
small image, `infra/node-service/Dockerfile`: the code folder is mounted on `/app`, the image runs
`npm install` then `npm run dev`, so a code change applies without rebuilding.

Secrets are never committed: `make init` runs `scripts/gen-env.sh` (`.env` with random passwords)
and `scripts/gen-keys.sh` (JWT key pair in `infra/keys/`). Admin ports (Grafana, Prometheus,
Kibana, Elasticsearch, RabbitMQ, PostgreSQL, status page) are bound to `127.0.0.1` only.

## 2. HTTPS with Caddy

File: `infra/caddy/Caddyfile`.

- **Certificates:** `tls internal`: Caddy creates its own local certificate authority (CA) on first
  start (kept in the `caddy_data` volume) and signs a certificate for every hostname asked for.
  `make ca-cert` exports the CA (`caddy-root-ca.crt`); importing it once removes the browser warning.
- **HTTP is never served:** port 80 only answers `/healthz`; everything else gets a 301 to HTTPS.
- TLS 1.2 and 1.3 only, HSTS header, `nosniff`, `Server` header hidden, 5 MB upload limit.
- **Routes:** `/api/auth/*` → auth-service, `/api/users/*` → user-service, ... The path is
  forwarded unchanged. `/ws/matches/*` carries WebSockets. Unknown `/api/...` → JSON 404.
- **Access logs** are JSON on stdout (so they reach ELK); Google login codes are removed from them.

## 3. Major module: Backend as microservices

Files: `docker-compose.yml`, `infra/postgres/init/01-schemas.sh`, `infra/postgres/init/02-notifications.sh`, `services/*`.

- Six independent services, each in its own container and folder: auth (Express, port 3001),
  user (Nest, 3002), competition (Nest, 3003), match (Express, 3004), stats (Nest, 3005),
  notification (Express, 3006: consumes every `ft.events` message that has a `notify` list, stores
  one notification per user, pushes it live over Socket.IO at `/ws/notifications`).
- A database created before notification-service existed gets its role and schema with
  `make db-update` (no data lost).
- **Each service owns its data:** `01-schemas.sh` creates one schema and one database role per service
  (`auth_svc` can only use schema `auth`, etc.). `auth_svc` gets "permission denied" if it tries to read `users`.
- **Communication:** synchronous REST through Caddy (`/api/<service>/...`); service-to-service calls
  use Docker names (`http://user-service:3002`); `/internal/...` routes are never exposed by Caddy.
  Asynchronous **events** go through RabbitMQ (exchange `ft.events`): a service publishes, others consume.
- **Authentication between services:** auth-service signs JWTs with the private key (RS256); the other
  services only get the public key and verify tokens themselves.
- Every service exposes `/health` (used by the Docker healthcheck) and `/metrics` (Prometheus).

## 4. Major module: Infrastructure setup with ELK (log management)

Files: `docker-compose.logging.yml`, `infra/elk/filebeat/filebeat.yml`,
`infra/elk/logstash/pipeline/logstash.conf`, `infra/elk/setup/elk-setup.sh`.

- **Pipeline:** every container writes to stdout → Docker stores it in a JSON log file (rotated:
  3 × 10 MB) → **Filebeat** reads those files and adds the container name → **Logstash** parses
  the JSON logs of the services into the `app` field and adds `service` → **Elasticsearch** stores
  them in a daily index `ft-logs-YYYY.MM.dd` → **Kibana** (data view `ft-logs`) to search them.
- **Rootless Docker (42 machines):** Docker's log folder and socket are not in `/var/lib/docker` and
  `/var/run/docker.sock`. The Makefile asks Docker (`docker info`, `docker context inspect`) and passes
  `DOCKER_ROOT_DIR` / `DOCKER_SOCKET` to Compose, so filebeat and cadvisor mount the right paths.
  `make docker-paths` shows what was found; a value in `.env` overrides it.
- **Retention policy** (`elk-setup.sh`, ILM policy `ft-logs-policy`): days 0-2 normal; after 2 days
  the index becomes read-only and is compacted; after 14 days it is deleted.
- **Security:** login required everywhere (`xpack.security.enabled`). Logstash writes with its own
  user `logstash_writer` whose role may only write `ft-logs-*`; Kibana uses `kibana_system`.
  Passwords come from `.env`. Ports 9200 and 5601 are bound to `127.0.0.1`.
- Sensitive data: Caddy, auth-service and match-service hide `Authorization` and cookies in their logs.

## 5. Minor module: Monitoring with Prometheus and Grafana

Files: `docker-compose.monitoring.yml`, `infra/prometheus/prometheus.yml`,
`infra/prometheus/rules/alerts.yml`, `infra/grafana/`.

- **Prometheus** scrapes every 15 s: the 6 services (`/metrics`), **node-exporter** (host CPU,
  RAM, disk), **cAdvisor** (CPU/RAM/network per container), **postgres-exporter** (database,
  read-only `exporter` role). Data kept 15 days or 2 GB.
- **Alert rules** (`alerts.yml`): ServiceDown, PostgresDown, HighErrorRate (> 5 % of 5xx),
  ServiceHighMemory (> 500 MB), HostHighCpu (> 90 %), HostLowDisk (< 10 % free).
  Their state is visible at http://localhost:9090/alerts.
- **Grafana:** datasource and two dashboards are provisioned from files (nothing to click):
  *ft_transcendence overview* (services up, requests/s, p95 latency, 5xx, memory, CPU) and
  *ft_transcendence infrastructure* (containers, Postgres, host disk and load).
- **Security:** Grafana admin password from `.env`, sign-up and anonymous access disabled,
  ports 3000 and 9090 bound to `127.0.0.1`.

## 6. Health checks, status page, backups and disaster recovery

Files: `docker-compose*.yml` (healthcheck blocks), `docker-compose.ops.yml`, `infra/status-page/config.yaml`,
`infra/backup/backup.sh`, `scripts/backup-test.sh`, `scripts/restore-backup.sh`.

- **Health checks:** every container has a Docker healthcheck; `make up` waits until all are healthy
  and each service starts only after the databases it uses (Postgres, Redis, RabbitMQ) are healthy (`depends_on`).
- **Status page** (http://localhost:8081): Gatus, configured in `infra/status-page/config.yaml`. It probes Caddy, the front-end, the six services, Postgres, Redis and RabbitMQ every 30 seconds and shows up/down with latency.
- **Backups:** the `backup` container (image `postgres:16-alpine`, read-only role `backup`) runs
  `infra/backup/backup.sh`: `pg_dump` at start and then every 24 h into `./backups/<db>-<date>.sql.gz`, and deletes dumps
  older than `BACKUP_RETENTION_DAYS` (7). It is healthy only if a backup younger than 25 h exists.
- **Restore test:** `make backup-test` loads the latest backup into a scratch database and checks the
  6 schemas are there (the real database is not touched).
- **Disaster recovery:** `make restore f=backups/<file>.sql.gz` stops the services, recreates the
  database from the file and starts them again (asks for confirmation).

## 7. How to demo

```bash
make init && make up-all       # first start takes several minutes (npm install, Elasticsearch)
make ps                        # every container "healthy"
make urls                      # every address below
```

1. **HTTPS:** open https://localhost:8443 → certificate issued by "Caddy Local Authority".
   `curl -I http://localhost:8080/` → `301` to HTTPS.
2. **Microservices:** https://localhost:8443/test/ → call `/api/<service>/ping` on each service;
   `make psql` → `\dn` shows one schema per service.
3. **Monitoring:** Grafana http://localhost:3000 → folder *ft_transcendence* → both dashboards.
   Stop a service (`docker compose stop stats-service`): it turns red in Grafana, and after 1 minute
   *ServiceDown* fires at http://localhost:9090/alerts. Start it again with `make up`.
4. **Logs:** Kibana http://localhost:5601 (user `elastic`) → Discover → data view `ft-logs`,
   filter `service : "auth-service"`. Retention: Stack Management → Index Lifecycle Policies → `ft-logs-policy`.
5. **Status page:** http://localhost:8081 shows the stopped service as down.
6. **Backups:** `ls backups/`, `make backup-now` (a new file appears), `make backup-test`.
