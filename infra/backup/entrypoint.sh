#!/bin/sh
set -eu

# cron does not inherit the container's environment: write what the job needs into a private file
cat > /etc/backup.env <<EOT
export PGHOST=postgres
export PGUSER=backup
export PGPASSWORD='${BACKUP_DB_PASSWORD}'
export PGDATABASE='${POSTGRES_DB}'
export RETENTION_DAYS='${BACKUP_RETENTION_DAYS:-7}'
EOT
chmod 600 /etc/backup.env

SCHEDULE="${BACKUP_CRON_SCHEDULE:-0 3 * * *}"
echo "${SCHEDULE} /usr/local/bin/backup.sh >> /proc/1/fd/1 2>&1" > /etc/crontabs/root
echo "[backup-cron] schedule: ${SCHEDULE} (keeping ${BACKUP_RETENTION_DAYS:-7} days)"

exec crond -f -l 8