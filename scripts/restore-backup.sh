#!/usr/bin/env bash
# DISASTER RECOVERY: replaces the current database with the content of a backup file.
#   make restore f=backups/transcendence-20261207-030000.sql.gz
set -euo pipefail
cd "$(dirname "$0")/.."

FILE="${1:-}"
[ -f "$FILE" ] || { echo "Usage: make restore f=backups/<file>.sql.gz"; ls -1 backups/*.sql.gz 2>/dev/null | tail -5; exit 1; }
gzip -t "$FILE"

DB=$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2-)
ADMIN=$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2-)
DC="docker compose -f docker-compose.yml"
PSQL="$DC exec -T postgres psql -U $ADMIN"
SERVICES="auth-service user-service competition-service match-service stats-service chat-service"

echo "This DELETES the current database '$DB' and replaces it with: $FILE"
read -r -p "Type 'yes' to continue: " answer
[ "$answer" = "yes" ] || { echo "Cancelled."; exit 1; }

echo "[restore] stopping the services..."
$DC stop $SERVICES
echo "[restore] recreating the database..."
$PSQL -d postgres -qc "DROP DATABASE IF EXISTS \"$DB\" WITH (FORCE);"
$PSQL -d postgres -qc "CREATE DATABASE \"$DB\";"
echo "[restore] loading the backup..."
gunzip -c "$FILE" | $PSQL -d "$DB" -q >/dev/null
echo "[restore] starting the services..."
$DC start $SERVICES
echo "[restore] done."