#!/bin/bash
# One-time setup of the log stack. Safe to run again (every call is idempotent).
#   phase 1: users, roles, retention policy      -> then the container reports "healthy"
#   phase 2: waits for Kibana, creates the "ft-logs" data view
set -u
ES=http://elasticsearch:9200
KB=http://kibana:5601
AUTH="elastic:${ELASTIC_PASSWORD}"

api() {   # api METHOD PATH [JSON]
  if [ -n "${3:-}" ]; then
    curl -fsS -X "$1" -u "$AUTH" -H 'Content-Type: application/json' "$ES$2" -d "$3"
  else
    curl -fsS -X "$1" -u "$AUTH" "$ES$2"
  fi
}
must() {  # must "description" METHOD PATH [JSON]  -> retries, stops the container if it never works
  local what="$1"; shift
  for _ in $(seq 1 20); do
    if api "$@" >/dev/null 2>&1; then echo "[elk-setup] ok: $what"; return 0; fi
    sleep 3
  done
  echo "[elk-setup] FAILED: $what"; exit 1
}

must "password of the Kibana service account" POST /_security/user/kibana_system/_password \
  "{\"password\":\"${KIBANA_SYSTEM_PASSWORD}\"}"

must "role ft_log_writer (may only write ft-logs-*)" PUT /_security/role/ft_log_writer \
  '{"cluster":["manage_index_templates","monitor","manage_ilm"],"indices":[{"names":["ft-logs-*"],"privileges":["write","create","create_index","manage","manage_ilm"]}]}'

must "user logstash_writer" PUT /_security/user/logstash_writer \
  "{\"password\":\"${LOGSTASH_WRITER_PASSWORD}\",\"roles\":[\"ft_log_writer\"]}"

# Retention + archiving: day 0-2 normal, from day 2 read-only and compacted, deleted after 14 days
must "retention policy ft-logs-policy" PUT /_ilm/policy/ft-logs-policy \
  '{"policy":{"phases":{"hot":{"actions":{}},"warm":{"min_age":"2d","actions":{"readonly":{},"forcemerge":{"max_num_segments":1}}},"delete":{"min_age":"14d","actions":{"delete":{}}}}}}'

must "index template for ft-logs-*" PUT /_index_template/ft-logs \
  '{"index_patterns":["ft-logs-*"],"template":{"settings":{"number_of_replicas":0,"index.lifecycle.name":"ft-logs-policy"}}}'

touch /tmp/ready      # phase 1 done: Kibana and Logstash may start now
echo "[elk-setup] phase 1 done"

until curl -s "$KB/api/status" | grep -q '"level":"available"'; do sleep 5; done
curl -s -X POST "$KB/api/data_views/data_view" -u "$AUTH" \
  -H 'kbn-xsrf: true' -H 'Content-Type: application/json' \
  -d '{"data_view":{"title":"ft-logs-*","name":"ft-logs","timeFieldName":"@timestamp"}}' >/dev/null
echo "[elk-setup] phase 2 done: data view ft-logs created"
exec sleep infinity
