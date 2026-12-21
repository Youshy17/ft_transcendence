# ft_transcendence - every command the team needs. Run "make" to list them.
.DEFAULT_GOAL := help

# Where Docker keeps container logs, and its socket (filebeat and cadvisor mount them).
# Asked to Docker itself, so it works with normal Docker (/var/lib/docker) and with
# rootless Docker as on the 42 machines (e.g. ~/.local/share/docker or /goinfre/<login>/docker).
# Without this, Docker tries to create /var/lib/docker/containers and fails with "permission denied".
# A value in your shell or in .env wins over the detected one.
envfile = $(shell sed -n 's/^$(1)=//p' .env 2>/dev/null | tail -n 1)
ifeq ($(origin DOCKER_ROOT_DIR),undefined)
DOCKER_ROOT_DIR := $(or $(call envfile,DOCKER_ROOT_DIR),$(shell docker info -f '{{.DockerRootDir}}' 2>/dev/null))
endif
ifeq ($(origin DOCKER_SOCKET),undefined)
DOCKER_SOCKET := $(or $(call envfile,DOCKER_SOCKET),$(shell docker context inspect -f '{{.Endpoints.docker.Host}}' 2>/dev/null | sed -n 's|^unix://||p'))
endif
ifneq ($(DOCKER_ROOT_DIR),)
export DOCKER_ROOT_DIR
endif
ifneq ($(DOCKER_SOCKET),)
export DOCKER_SOCKET
endif

CORE := docker compose -f docker-compose.yml
ALL  := docker compose -f docker-compose.yml -f docker-compose.monitoring.yml \
                       -f docker-compose.logging.yml -f docker-compose.ops.yml

.PHONY: help init up up-all down ps logs restart build reset fclean \
        psql redis-cli db-update ca-cert backup-now backup-test restore urls docker-paths

help: ## Show this help
	@grep '##' Makefile | grep -v grep | sed 's/:.*##/  -/'

init: ## First-time setup: .env with random passwords, JWT keys
	@./scripts/gen-env.sh
	@./scripts/gen-keys.sh

up: db-update ## Start the 11 core containers (website, services, database...)
	$(CORE) up -d --build --wait --wait-timeout 600

up-all: db-update ## Start core + monitoring + logging + status page and backups
	$(ALL) up -d --build --wait --wait-timeout 600

down: ## Stop everything (data is kept)
	$(ALL) down --remove-orphans

ps: ## Show containers and their health
	$(ALL) ps

logs: ## Follow logs:  make logs s=auth-service   (without s= : all)
	$(ALL) logs -f --tail=100 $(s)

restart: ## Restart one container:  make restart s=auth-service
	$(ALL) restart $(s)

build: ## Rebuild an image:  make build s=auth-service
	$(ALL) build $(s)

reset: ## DELETE ALL DATA and start the core again
	$(ALL) down -v --remove-orphans
	$(MAKE) up

fclean: ## Stop everything and delete containers, data and built images
	$(ALL) down -v --remove-orphans --rmi local

psql: ## Open a SQL shell in the database (as superuser)
	$(CORE) exec postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

redis-cli: ## Open a Redis shell (already logged in)
	$(CORE) exec redis redis-cli

db-update: ## Add new passwords to .env and new roles/schemas to an existing database (keeps the data; "make up" runs it)
	@./scripts/gen-env.sh
	@$(CORE) up -d --wait postgres
	@$(CORE) exec -T postgres bash /docker-entrypoint-initdb.d/02-notifications.sh >/dev/null 2>&1 \
		&& echo "[db-update] database roles OK" || echo "[db-update] could not update the roles: make logs s=postgres"

docker-paths: ## Show the Docker folder and socket that filebeat and cadvisor will use
	@echo "DOCKER_ROOT_DIR=$(or $(DOCKER_ROOT_DIR),/var/lib/docker (default))"
	@echo "DOCKER_SOCKET=$(or $(DOCKER_SOCKET),/var/run/docker.sock (default))"

ca-cert: ## Export Caddy's CA to caddy-root-ca.crt (import it once: no more browser warning)
	$(CORE) cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root-ca.crt
	@echo "Saved caddy-root-ca.crt. Windows: double-click > Install > Local Machine > Trusted Root Certification Authorities."

backup-now: ## Make a database backup now (restarting the backup container dumps immediately)
	$(ALL) restart backup

backup-test: ## Restore the latest backup into a scratch database and check it
	./scripts/backup-test.sh

restore: ## DISASTER RECOVERY: make restore f=backups/<file>.sql.gz
	./scripts/restore-backup.sh $(f)

urls: ## Show the address of every web interface
	@echo "Website       https://localhost:8443"
	@echo "Status page   http://localhost:8081"
	@echo "Grafana       http://localhost:3000    (login: grep GRAFANA .env)"
	@echo "Prometheus    http://localhost:9090    (alerts: /alerts)"
	@echo "Kibana        http://localhost:5601    (user elastic, password: grep ELASTIC_PASSWORD .env)"
	@echo "RabbitMQ      http://localhost:15672"
