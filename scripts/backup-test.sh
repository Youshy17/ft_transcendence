#!/bin/bash
# Proves the latest backup works: loads it into a scratch database, checks that
# the 6 service schemas are there, then deletes the scratch database.
set -e
cd "$(dirname "$0")/.."
source .env
PSQL="docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U $POSTGRES_USER"

latest=$(ls -t backups/*.sql.gz | head -1)
echo "[backup-test] testing $latest"

$PSQL -d postgres -c "DROP DATABASE IF EXISTS restore_test" -c "CREATE DATABASE restore_test"
gunzip -c "$latest" | $PSQL -d restore_test > /dev/null
count=$($PSQL -d restore_test -tAc "SELECT count(*) FROM information_schema.schemata
          WHERE schema_name IN ('auth','users','competition','matches','stats','notifications')")
$PSQL -d postgres -c "DROP DATABASE restore_test"

echo "[backup-test] $count of 6 service schemas restored"
[ "$count" = "6" ]   # the script fails if one is missing
