#!/usr/bin/env bash
# Exit code 0 = everything fine, 1 = at least one check failed.
set -uo pipefail
cd "$(dirname "$0")/.."

PASS=0; FAIL=0
G=$'\033[32m'; R=$'\033[31m'; Y=$'\033[33m'; N=$'\033[0m'

ok()      { echo "  ${G}PASS${N} $1"; PASS=$((PASS+1)); }
ko()      { echo "  ${R}FAIL${N} $1"; FAIL=$((FAIL+1)); }
section() { echo; echo "${Y}== $1${N}"; }
env_get() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | tr -d '"'; }
dc()      { docker compose -f docker-compose.yml "$@"; }

check()     { local d="$1"; shift; if "$@" >/dev/null 2>&1; then ok "$d"; else ko "$d"; fi; }
check_not() { local d="$1"; shift; if "$@" >/dev/null 2>&1; then ko "$d"; else ok "$d"; fi; }
check_out() {                       # passes if the command's output matches the regex
  local d="$1" want="$2" out; shift 2
  out=$("$@" 2>&1 | tr -d '\r') || true
  if echo "$out" | grep -Eq -- "$want"; then ok "$d"; else ko "$d  (got: $(echo "$out" | head -c 150))"; fi
}
retry()       { local n="$1" i; shift; for i in $(seq 1 "$n"); do "$@" >/dev/null 2>&1 && return 0; sleep 2; done; return 1; }
check_retry() { local d="$1" n="$2"; shift 2; if retry "$n" "$@"; then ok "$d"; else ko "$d (after $((n*2))s)"; fi; }
http_code()   { curl -ksS -o /dev/null -w '%{http_code}' --max-time 10 "$@" 2>/dev/null || true; }
expect_code() { local d="$1" want="$2" got; shift 2; got=$(http_code "$@"); if [ "$got" = "$want" ]; then ok "$d"; else ko "$d (wanted $want, got ${got:-none})"; fi; }
container_state() {
  local id; id=$(dc ps -q "$1" 2>/dev/null | head -1)
  [ -z "$id" ] && { echo missing; return; }
  docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null
}
is_ready()   { local s; s=$(container_state "$1"); [ "$s" = "healthy" ] || [ "$s" = "running" ]; }
on_ft_net()  { local id; id=$(dc ps -q "$1" | head -1); docker inspect -f '{{json .NetworkSettings.Networks}}' "$id" | grep -q '"ft-net"'; }

[ -f .env ] || { echo "No .env found. Run: make init"; exit 1; }
HTTP_PORT=$(env_get HTTP_PORT);   HTTP_PORT=${HTTP_PORT:-80}
HTTPS_PORT=$(env_get HTTPS_PORT); HTTPS_PORT=${HTTPS_PORT:-443}
DB=$(env_get POSTGRES_DB); ADMIN=$(env_get POSTGRES_USER)
BASE="https://localhost:${HTTPS_PORT}"
SERVICES="auth-service user-service competition-service match-service stats-service chat-service"
ALL="caddy frontend postgres redis rabbitmq $SERVICES"

section "1. All 11 containers are healthy"
for c in $ALL; do check_retry "container $c is healthy" 60 is_ready "$c"; done

section "2. Everything is on the ft-net network"
for c in $ALL; do check "$c is connected to ft-net" on_ft_net "$c"; done

section "3. caddy: HTTP, HTTPS, front-end, test pages"
expect_code "http  /healthz -> 200" 200 "http://localhost:${HTTP_PORT}/healthz"
check_out   "http  / redirects to https" "^301 https://localhost:${HTTPS_PORT}/\$" curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "http://localhost:${HTTP_PORT}/"
expect_code "https /healthz -> 200" 200 "${BASE}/healthz"
expect_code "https /  (front-end or placeholder) -> 200" 200 "${BASE}/"
expect_code "https /test/ (HTML test pages) -> 200" 200 "${BASE}/test/"
for p in tester ws auth users competitions matches stats chat; do
  expect_code "test page ${p}.html -> 200" 200 "${BASE}/test/${p}.html"
done
expect_code "test script common.js -> 200" 200 "${BASE}/test/common.js"
expect_code "unknown /api/ route -> JSON 404" 404 "${BASE}/api/does-not-exist"

section "4. caddy routes each URL to the right service"
for r in auth:auth-service users:user-service competitions:competition-service matches:match-service stats:stats-service chat:chat-service; do
  prefix="${r%%:*}"; svc="${r##*:}"
  expect_code "GET /api/${prefix}/health -> 200" 200 "${BASE}/api/${prefix}/health"
  check_out   "GET /api/${prefix}/ping is answered by ${svc}" "\"service\":\"${svc}\"" curl -ks "${BASE}/api/${prefix}/ping"
done
check_out "auth-service reports postgres + redis as up" '"postgres":"up"' curl -ks "${BASE}/api/auth/health"
check_out "stats-service reports rabbitmq as up" '"rabbitmq":"up"' curl -ks "${BASE}/api/stats/health"

section "5. PostgreSQL: one schema per service, enforced"
psql_as() { local u="$1"; shift; dc exec -T postgres psql -U "$u" -d "$DB" -v ON_ERROR_STOP=1 -qAt "$@"; }
check_out "6 service schemas exist" "^6$" psql_as "$ADMIN" -c "SELECT count(*) FROM information_schema.schemata WHERE schema_name IN ('auth','users','competition','matches','stats','chat');"
check     "users_svc can create a table in its own schema" psql_as users_svc -c "CREATE TABLE users.smoke_test(id int);"
check_not "auth_svc can NOT read the 'users' schema" psql_as auth_svc -c "SELECT * FROM users.smoke_test;"
check_not "auth_svc can NOT create tables in 'matches'" psql_as auth_svc -c "CREATE TABLE matches.evil(id int);"
psql_as users_svc -c "DROP TABLE IF EXISTS users.smoke_test;" >/dev/null 2>&1

section "6. Redis and RabbitMQ"
check_out "redis answers PONG" "^PONG$" dc exec -T redis redis-cli ping
check_out "redis refuses clients without password" "NOAUTH" dc exec -T redis sh -c 'REDISCLI_AUTH= redis-cli ping'
RMQ="$(env_get RABBITMQ_DEFAULT_USER):$(env_get RABBITMQ_DEFAULT_PASS)"
check_out "rabbitmq admin API answers" "rabbitmq_version" curl -s -u "$RMQ" http://localhost:15672/api/overview
check_out "exchange 'ft.events' was created by the services" '"name":"ft.events"' curl -s -u "$RMQ" http://localhost:15672/api/exchanges/%2F/ft.events

echo
echo "=============================================="
echo "  ${G}${PASS} passed${N}   ${R}${FAIL} failed${N}"
echo "=============================================="
[ "$FAIL" -eq 0 ]