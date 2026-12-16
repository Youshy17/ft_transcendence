#!/bin/sh
# Dumps the whole database to /backups/<db>-<date>.sql.gz and deletes dumps older than N days.
set -eu
. /etc/backup.env

ts=$(date +%Y%m%d-%H%M%S)
base="/backups/${PGDATABASE}-${ts}.sql"

echo "[backup] start -> ${base}.gz"
pg_dump > "${base}"            # connection settings come from the PG* variables in /etc/backup.env
gzip -f "${base}"
find /backups -name '*.sql.gz' -mtime +"${RETENTION_DAYS}" -delete
echo "[backup] done ($(du -h "${base}.gz" | cut -f1)); dumps older than ${RETENTION_DAYS} days are deleted"