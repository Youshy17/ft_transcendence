#!/bin/bash
# Prepares the log stack. Runs in the background of the elasticsearch container at every start
# (see docker-compose.logging.yml), so it is safe to run again:
#   1. passwords and users: Kibana's account, and a Logstash user that may only write ft-logs-*
#   2. retention: logs become read-only after 2 days and are deleted after 14 days
#   3. the "ft-logs" data view in Kibana, so logs are visible right away
set -e

# Every call logs in as the "elastic" admin; --fail stops the script on an error
ES="curl -sS --fail -w \n -u elastic:$ELASTIC_PASSWORD -H Content-Type:application/json http://localhost:9200"

# Elasticsearch starts at the same time as us: wait until it answers
until $ES/_cluster/health > /dev/null 2>&1; do sleep 2; done

$ES/_security/user/kibana_system/_password -X POST -d "{\"password\": \"$KIBANA_SYSTEM_PASSWORD\"}"

$ES/_security/role/ft_log_writer -X PUT -d '{
  "cluster": ["monitor"],
  "indices": [{ "names": ["ft-logs-*"], "privileges": ["create_index", "index"] }]
}'

$ES/_security/user/logstash_writer -X PUT -d "{\"password\": \"$LOGSTASH_WRITER_PASSWORD\", \"roles\": [\"ft_log_writer\"]}"

# Archive: a copy of the logs every day in /archive (the es_archive volume), kept 90 days
$ES/_snapshot/ft-archive -X PUT -d '{ "type": "fs", "settings": { "location": "/archive" } }'
$ES/_slm/policy/ft-logs-archive -X PUT -d '{
  "schedule": "0 0 12 * * ?", "name": "<ft-logs-{now/d}>", "repository": "ft-archive",
  "config": { "indices": ["ft-logs-*"], "include_global_state": false },
  "retention": { "expire_after": "90d" }
}'

$ES/_ilm/policy/ft-logs-policy -X PUT -d '{ "policy": { "phases": {
  "hot":    { "actions": {} },
  "warm":   { "min_age": "2d",  "actions": { "readonly": {}, "forcemerge": { "max_num_segments": 1 } } },
    "delete": { "min_age": "14d", "actions": { "wait_for_snapshot": { "policy": "ft-logs-archive" }, "delete": {} } }
}}}'

$ES/_index_template/ft-logs -X PUT -d '{
  "index_patterns": ["ft-logs-*"],
  "template": { "settings": { "number_of_replicas": 0, "index.lifecycle.name": "ft-logs-policy" } }
}'

echo "[elk-setup] users, roles and retention are ready"
touch /tmp/ready   # healthcheck: Logstash and Kibana may start now

# Kibana starts after us: wait for it, then load the data view and the dashboard
until curl -s http://kibana:5601/api/status | grep -q '"level":"available"'; do sleep 5; done
curl -sS -u "elastic:$ELASTIC_PASSWORD" -H kbn-xsrf:true \
  -X POST "http://kibana:5601/api/saved_objects/_import?overwrite=true" \
  -F file=@/scripts/dashboard.ndjson
echo
echo "[elk-setup] done"
