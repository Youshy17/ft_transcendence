#!/bin/sh
# Makes a database backup now, then one every 24 hours, and deletes backups
# older than KEEP_DAYS days. Connection settings come from PGHOST, PGUSER,
# PGPASSWORD and PGDATABASE (set in docker-compose.ops.yml).
set -o pipefail   # make "pg_dump | gzip" fail if pg_dump fails

while true; do
  file="/backups/$PGDATABASE-$(date +%Y%m%d-%H%M%S).sql.gz"

  # write to a temporary name first, so a failed dump never looks like a good backup
  if pg_dump | gzip > "$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "[backup] saved $file"
  else
    rm -f "$file.tmp"
    echo "[backup] FAILED"
  fi

  find /backups -name '*.sql.gz' -mtime +"$KEEP_DAYS" -delete
  sleep 86400
done
