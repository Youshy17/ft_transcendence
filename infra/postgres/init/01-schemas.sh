#!/bin/bash
# Runs once, when the database is created (empty volume).
# Each service gets its own login and its own schema, and can't touch the others'.
# "exporter" (monitoring) and "backup" can only read.
# Passwords come from .env.
set -e
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<SQL
REVOKE ALL ON SCHEMA public FROM PUBLIC;

CREATE ROLE auth_svc LOGIN PASSWORD '$AUTH_DB_PASSWORD';
CREATE SCHEMA auth AUTHORIZATION auth_svc;
ALTER ROLE auth_svc SET search_path TO auth;

CREATE ROLE users_svc LOGIN PASSWORD '$USERS_DB_PASSWORD';
CREATE SCHEMA users AUTHORIZATION users_svc;
ALTER ROLE users_svc SET search_path TO users;

CREATE ROLE competition_svc LOGIN PASSWORD '$COMPETITION_DB_PASSWORD';
CREATE SCHEMA competition AUTHORIZATION competition_svc;
ALTER ROLE competition_svc SET search_path TO competition;

CREATE ROLE matches_svc LOGIN PASSWORD '$MATCHES_DB_PASSWORD';
CREATE SCHEMA matches AUTHORIZATION matches_svc;
ALTER ROLE matches_svc SET search_path TO matches;

CREATE ROLE stats_svc LOGIN PASSWORD '$STATS_DB_PASSWORD';
CREATE SCHEMA stats AUTHORIZATION stats_svc;
ALTER ROLE stats_svc SET search_path TO stats;

CREATE ROLE notifications_svc LOGIN PASSWORD '$NOTIFICATIONS_DB_PASSWORD';
CREATE SCHEMA notifications AUTHORIZATION notifications_svc;
ALTER ROLE notifications_svc SET search_path TO notifications;

CREATE ROLE exporter LOGIN PASSWORD '$EXPORTER_DB_PASSWORD';
GRANT pg_monitor TO exporter;

CREATE ROLE backup LOGIN PASSWORD '$BACKUP_DB_PASSWORD';
GRANT pg_read_all_data TO backup;
SQL
