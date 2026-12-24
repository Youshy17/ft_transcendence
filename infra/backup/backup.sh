#!/bin/sh
# Backs up the database and the avatars now, then every 24 hours.
# Connection settings come from PGHOST, PGUSER, PGPASSWORD and PGDATABASE
# (set in docker-compose.ops.yml).
#   <database>-<date>.sql.gz   a normal backup
#   empty-<date>.sql.gz        the database had no account yet: never restore this one
#   avatars-<date>.tar.gz      the uploaded pictures
set -o pipefail   # make "pg_dump | gzip" fail if pg_dump fails

while true; do
  date=$(date +%Y%m%d-%H%M%S)

  # No account = a new or lost database. Name it "empty" so nobody takes it for a good backup.
  accounts=$(psql -tAc "SELECT count(*) FROM auth.users" 2>/dev/null || echo 0)
  if [ "$accounts" -gt 0 ]; then name="$PGDATABASE-$date"; else name="empty-$date"; fi

  # Write to temporary names first, so a failed dump never looks like a good backup
  if pg_dump | gzip > /backups/db.tmp && tar -czf /backups/avatars.tmp -C /avatars .; then
    mv /backups/db.tmp "/backups/$name.sql.gz"
    mv /backups/avatars.tmp "/backups/avatars-$date.tar.gz"
    rm -f /tmp/failed
    echo "[backup] saved $name.sql.gz ($accounts accounts) and avatars-$date.tar.gz"

    # Delete old files only after a good backup: an empty database must not push out the good ones
    if [ "$accounts" -gt 0 ]; then
      find /backups -name '*.gz' -mtime +"$KEEP_DAYS" -delete
    fi
    sleep 86400
  else
    rm -f /backups/db.tmp /backups/avatars.tmp
    touch /tmp/failed   # the healthcheck sees this file: "make ps" shows the container unhealthy
    echo "[backup] FAILED, next try in 10 minutes"
    sleep 600
  fi
done