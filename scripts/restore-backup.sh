#!/bin/bash
# DISASTER RECOVERY: replaces the whole database (and the avatars) with a backup.
#   make restore f=backups/transcendence-20261219-030000.sql.gz
# The backup is loaded into a second database and checked first. The real database
# is only replaced when that worked, so a damaged file changes nothing.
set -eo pipefail
cd "$(dirname "$0")/.."
source .env
SERVICES="auth-service user-service competition-service match-service stats-service notification-service"
PSQL="docker compose exec -T -e PGOPTIONS=--client-min-messages=warning postgres psql -q -v ON_ERROR_STOP=1 -U $POSTGRES_USER"
NEW=restore_new                                     # the second database

refuse() {
  echo "[restore] REFUSED: $1. Your database was not changed."
  $PSQL -d postgres -c "DROP DATABASE IF EXISTS $NEW"
  exit 1
}

if [ ! -f "$1" ]; then echo "Usage: make restore f=backups/<file>.sql.gz"; ls backups; exit 1; fi
read -p "This REPLACES the database '$POSTGRES_DB' with $1. Type yes: " answer
if [ "$answer" != "yes" ]; then echo "Cancelled."; exit 1; fi

# 1. Load the backup next to the real database, and check it
gunzip -t "$1" || refuse "the file is damaged"
$PSQL -d postgres -c "DROP DATABASE IF EXISTS $NEW" -c "CREATE DATABASE $NEW"
gunzip -c "$1" | $PSQL -d $NEW > /dev/null || refuse "the backup does not load"
accounts=$($PSQL -d $NEW -tAc "SELECT count(*) FROM auth.users" || echo 0)
if [ "$accounts" = "0" ]; then refuse "this backup contains no account"; fi

# 2. Swap the two databases
docker compose stop $SERVICES                       # nobody writes while we swap
$PSQL -d postgres -c "DROP DATABASE IF EXISTS \"$POSTGRES_DB\" WITH (FORCE)" \
                  -c "ALTER DATABASE $NEW RENAME TO \"$POSTGRES_DB\""
docker compose start $SERVICES

# 3. Put back the avatars saved at the same moment (same date in the file name)
file="${1%.sql.gz}"
avatars="$(dirname "$1")/avatars-${file: -15}.tar.gz"
if [ -f "$avatars" ]; then
  docker compose exec -T user-service tar -xzf - -C /data/avatars < "$avatars"
  echo "[restore] avatars restored from $avatars"
else
  echo "[restore] no avatars file for this backup"
fi
echo "[restore] done: $POSTGRES_DB now contains $1 ($accounts accounts)"