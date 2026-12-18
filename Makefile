.RECIPEPREFIX := >
.DEFAULT_GOAL := help

BASE_FILE  := -f docker-compose.yml
EXTRA      := $(foreach f,$(sort $(wildcard docker-compose.*.yml)),-f $(f))
DC         := docker compose $(BASE_FILE)
DC_ALL     := docker compose $(BASE_FILE) $(EXTRA)

.PHONY: help init up up-all down restart build ps logs test ca-cert psql redis-cli reset fclean

help: ## Show this help
> @echo "ft_transcendence - available commands:"
> @grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-14s %s\n", $$1, $$2}'

init: ## First-time setup: .env, JWT keys, service folders
> @./scripts/gen-env.sh
> @./scripts/gen-keys.sh
> @./scripts/detect-docker.sh || echo "(Docker not reachable now: run  bash scripts/detect-docker.sh  later)"
> @./scripts/init-services.sh

up: ## Build and start the 11 core containers
> $(DC) up -d --build --wait --wait-timeout 600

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

ca-cert: ## Copy Caddy's root certificate to ./caddy-root-ca.crt (import it in your browser to remove the warning)
> $(DC) cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root-ca.crt
> @echo "Saved caddy-root-ca.crt. Windows: double-click it > Install Certificate > Local Machine > Trusted Root Certification Authorities."
> @echo "Firefox: Settings > Certificates > View Certificates > Authorities > Import."

psql: ## Open a SQL shell in the database (as superuser)
> $(DC) exec postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

redis-cli: ## Open a Redis shell (already logged in)
> $(DC) exec redis redis-cli

reset: ## DELETE ALL DATA and start again
> $(DC_ALL) down -v --remove-orphans
> $(MAKE) up

fclean: ## Stop everything and delete containers, data and built images
> $(DC_ALL) down -v --remove-orphans --rmi local

# ---------- monitoring, logging, operations ----------
.PHONY: up-monitoring up-logging up-ops test-infra backup-now backup-test restore urls

up-monitoring: ## Core + monitoring (Prometheus, Grafana, Alertmanager, exporters)
> $(DC) -f docker-compose.monitoring.yml up -d --build --wait --wait-timeout 300

up-logging: ## Core + logging (Filebeat, Logstash, Elasticsearch, Kibana)
> $(DC) -f docker-compose.logging.yml up -d --build --wait --wait-timeout 600

up-ops: ## Core + operations (status page, backup cron)
> $(DC) -f docker-compose.ops.yml up -d --build --wait --wait-timeout 300

test-infra: ## Check monitoring, logging and ops (needs: make up-all)
> bash ./scripts/smoke-test-infra.sh

backup-now: ## Run a database backup right now
> $(DC_ALL) exec backup-cron /usr/local/bin/backup.sh

backup-test: ## Restore the latest backup into a scratch database and verify it
> bash ./scripts/backup-test.sh

restore: ## DISASTER RECOVERY: make restore f=backups/<file>.sql.gz
> bash ./scripts/restore-backup.sh $(f)

urls: ## Show the address of every web interface
> @echo "Website         https://localhost:8443"
> @echo "Status page     http://localhost:8081"
> @echo "Grafana         http://localhost:3000        (user/password: grep GRAFANA .env)"
> @echo "Prometheus      http://localhost:9090"
> @echo "Alertmanager    http://localhost:9093"
> @echo "Kibana          http://localhost:5601        (user elastic, password: grep ELASTIC_PASSWORD .env)"
> @echo "RabbitMQ        http://localhost:15672"
