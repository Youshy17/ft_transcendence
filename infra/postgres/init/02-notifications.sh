#!/bin/bash
# notification-service: its own login and its own schema, like the other services.
# Runs by itself when the database is created (empty volume). On a database that
# already exists, run it once with:  make db-update   (safe to run again: it checks first)
set -e
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'notifications_svc') THEN
    CREATE ROLE notifications_svc LOGIN PASSWORD '$NOTIFICATIONS_DB_PASSWORD';
  ELSE
    ALTER ROLE notifications_svc PASSWORD '$NOTIFICATIONS_DB_PASSWORD';
  END IF;
END
\$\$;
CREATE SCHEMA IF NOT EXISTS notifications AUTHORIZATION notifications_svc;
ALTER ROLE notifications_svc SET search_path TO notifications;
SQL
