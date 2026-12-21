#!/bin/bash
# DISASTER RECOVERY: replaces the whole database with a backup file.
#   make restore f=backups/transcendence-20261219-030000.sql.gz
set -e
cd "$(dirname "$0")/.."
source .env
SERVICES="auth-service user-service competition-service match-service stats-service notification-service"
PSQL="docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U $POSTGRES_USER"

if [ ! -f "$1" ]; then echo "Usage: make restore f=backups/<file>.sql.gz"; ls backups; exit 1; fi
read -p "This DELETES the database '$POSTGRES_DB' and loads $1. Type yes: " answer
if [ "$answer" != "yes" ]; then echo "Cancelled."; exit 1; fi

docker compose stop $SERVICES                       # nobody writes while we restore
$PSQL -d postgres -c "DROP DATABASE \"$POSTGRES_DB\" WITH (FORCE)"
$PSQL -d postgres -c "CREATE DATABASE \"$POSTGRES_DB\""
gunzip -c "$1" | $PSQL -d "$POSTGRES_DB" > /dev/null
docker compose start $SERVICES
echo "[restore] done: $POSTGRES_DB now contains $1"
