#!/bin/bash
# Proves the latest backup works: loads it into a scratch database, checks that the
# 6 service schemas and at least one account are there, then deletes the scratch database.
set -eo pipefail
cd "$(dirname "$0")/.."
source .env
PSQL="docker compose exec -T -e PGOPTIONS=--client-min-messages=warning postgres psql -q -v ON_ERROR_STOP=1 -U $POSTGRES_USER"

# Only normal backups: the "empty-..." ones don't match this name
latest=$(ls -t backups/"$POSTGRES_DB"-*.sql.gz 2>/dev/null | head -1 || true)
if [ -z "$latest" ]; then echo "[backup-test] FAILED: no backup with data in backups/"; exit 1; fi
echo "[backup-test] testing $latest"

$PSQL -d postgres -c "DROP DATABASE IF EXISTS restore_test" -c "CREATE DATABASE restore_test"
gunzip -c "$latest" | $PSQL -d restore_test > /dev/null
schemas=$($PSQL -d restore_test -tAc "SELECT count(*) FROM information_schema.schemata
          WHERE schema_name IN ('auth','users','competition','matches','stats','notifications')")
accounts=$($PSQL -d restore_test -tAc "SELECT count(*) FROM auth.users" || echo 0)
$PSQL -d postgres -c "DROP DATABASE restore_test"

echo "[backup-test] $schemas of 6 service schemas and $accounts accounts restored"
if [ "$schemas" != "6" ] || [ "$accounts" = "0" ]; then echo "[backup-test] FAILED"; exit 1; fi
echo "[backup-test] OK"