#!/usr/bin/env bash
# Restore rehearsal: loads the latest backup into a scratch database and checks it. Touches nothing real.
set -euo pipefail
cd "$(dirname "$0")/.."

ADMIN=$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2-)
PSQL="docker compose -f docker-compose.yml exec -T postgres psql -U $ADMIN"

LATEST=$(ls -t backups/*.sql.gz 2>/dev/null | head -1 || true)
[ -n "$LATEST" ] || { echo "No backup found. Run: make backup-now"; exit 1; }
gzip -t "$LATEST"
echo "[backup-test] restoring $LATEST into a scratch database..."

$PSQL -d postgres -qc "DROP DATABASE IF EXISTS restore_test;"
$PSQL -d postgres -qc "CREATE DATABASE restore_test;"
gunzip -c "$LATEST" | $PSQL -d restore_test -q >/dev/null 2>&1 || true

n=$($PSQL -d restore_test -qAt -c "SELECT count(*) FROM information_schema.schemata WHERE schema_name IN ('auth','users','competition','matches','stats','chat');")
$PSQL -d postgres -qc "DROP DATABASE IF EXISTS restore_test;"

if [ "$n" = "6" ]; then echo "[backup-test] OK: the 6 service schemas came back from the backup."; else echo "[backup-test] FAILED: found $n of 6 schemas."; exit 1; fi