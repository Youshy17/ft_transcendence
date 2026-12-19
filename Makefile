# ft_transcendence - every command the team needs. Run "make" to list them.
.DEFAULT_GOAL := help

CORE := docker compose -f docker-compose.yml
ALL  := docker compose -f docker-compose.yml -f docker-compose.monitoring.yml \
                       -f docker-compose.logging.yml -f docker-compose.ops.yml

.PHONY: help init up up-all down ps logs restart build test reset fclean \
        psql redis-cli ca-cert backup-now backup-test restore urls

help: ## Show this help
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-12s %s\n", $$1, $$2}'

init: ## First-time setup: .env with random passwords, JWT keys, Docker paths
	@./scripts/gen-env.sh
	@./scripts/gen-keys.sh
	@./scripts/detect-docker.sh || echo "(Docker not reachable now: run  bash scripts/detect-docker.sh  later)"

up: ## Start the 11 core containers (website, services, database...)
	$(CORE) up -d --build --wait --wait-timeout 600

up-all: ## Start core + monitoring + logging + status page and backups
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

test: ## Run the automatic checks (stack must be running)
	./scripts/smoke-test.sh

reset: ## DELETE ALL DATA and start the core again
	$(ALL) down -v --remove-orphans
	$(MAKE) up

fclean: ## Stop everything and delete containers, data and built images
	$(ALL) down -v --remove-orphans --rmi local

psql: ## Open a SQL shell in the database (as superuser)
	$(CORE) exec postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

redis-cli: ## Open a Redis shell (already logged in)
	$(CORE) exec redis redis-cli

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
