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

init: ## First-time setup: .env, HTTPS certificate, JWT keys, service folders
> @./scripts/gen-env.sh
> @./scripts/gen-certs.sh
> @./scripts/gen-keys.sh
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

psql: ## Open a SQL shell in the database (as superuser)
> $(DC) exec postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

redis-cli: ## Open a Redis shell (already logged in)
> $(DC) exec redis redis-cli

reset: ## DELETE ALL DATA and start again
> $(DC_ALL) down -v --remove-orphans
> $(MAKE) up

fclean: ## Stop everything and delete containers, data and built images
> $(DC_ALL) down -v --remove-orphans --rmi local