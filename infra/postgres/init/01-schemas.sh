#!/bin/bash
set -euo pipefail

psql_admin() {
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" "$@"
}

# create_service <schema> <role> <password>
create_service() {
  local schema="$1" role="$2" password="$3"
  echo ">> schema '${schema}' owned by role '${role}'"
  psql_admin <<EOSQL
CREATE ROLE ${role} LOGIN PASSWORD '${password}';
CREATE SCHEMA ${schema} AUTHORIZATION ${role};
ALTER ROLE ${role} SET search_path TO ${schema};
EOSQL
}

# Nobody gets implicit rights on the default 'public' schema.
psql_admin -c "REVOKE ALL ON SCHEMA public FROM PUBLIC;"

create_service auth        auth_svc        "$AUTH_DB_PASSWORD"
create_service users       users_svc       "$USERS_DB_PASSWORD"
create_service competition competition_svc "$COMPETITION_DB_PASSWORD"
create_service matches     matches_svc     "$MATCHES_DB_PASSWORD"
create_service stats       stats_svc       "$STATS_DB_PASSWORD"
create_service chat        chat_svc        "$CHAT_DB_PASSWORD"

echo ">> tooling roles"
psql_admin <<EOSQL
CREATE ROLE exporter LOGIN PASSWORD '${EXPORTER_DB_PASSWORD}';
GRANT pg_monitor TO exporter;
CREATE ROLE backup LOGIN PASSWORD '${BACKUP_DB_PASSWORD}';
GRANT pg_read_all_data TO backup;
EOSQL

echo ">> init done"