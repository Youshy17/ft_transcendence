#!/bin/bash
# Prepares the log stack (safe to run again):
#   1. passwords and users: Kibana's account, and a Logstash user that may only write ft-logs-*
#   2. retention: logs become read-only after 2 days and are deleted after 14 days
#   3. the "ft-logs" data view in Kibana, so logs are visible right away
set -e

# Every call logs in as the "elastic" admin; --fail stops the script on an error
ES="curl -sS --fail -w \n -u elastic:$ELASTIC_PASSWORD -H Content-Type:application/json http://elasticsearch:9200"

$ES/_security/user/kibana_system/_password -X POST -d "{\"password\": \"$KIBANA_SYSTEM_PASSWORD\"}"

$ES/_security/role/ft_log_writer -X PUT -d '{
  "cluster": ["manage_index_templates", "monitor", "manage_ilm"],
  "indices": [{ "names": ["ft-logs-*"], "privileges": ["write", "create", "create_index", "manage", "manage_ilm"] }]
}'

$ES/_security/user/logstash_writer -X PUT -d "{\"password\": \"$LOGSTASH_WRITER_PASSWORD\", \"roles\": [\"ft_log_writer\"]}"

$ES/_ilm/policy/ft-logs-policy -X PUT -d '{ "policy": { "phases": {
  "hot":    { "actions": {} },
  "warm":   { "min_age": "2d",  "actions": { "readonly": {}, "forcemerge": { "max_num_segments": 1 } } },
  "delete": { "min_age": "14d", "actions": { "delete": {} } }
}}}'

$ES/_index_template/ft-logs -X PUT -d '{
  "index_patterns": ["ft-logs-*"],
  "template": { "settings": { "number_of_replicas": 0, "index.lifecycle.name": "ft-logs-policy" } }
}'

echo "[elk-setup] users, roles and retention are ready"
touch /tmp/ready   # healthcheck: Logstash and Kibana may start now

# Kibana starts after us: retry until it answers (an error just means the data view already exists)
curl -s --retry 60 --retry-delay 5 --retry-connrefused -u "elastic:$ELASTIC_PASSWORD" \
  -X POST http://kibana:5601/api/data_views/data_view -H kbn-xsrf:true -H Content-Type:application/json \
  -d '{"data_view": {"title": "ft-logs-*", "name": "ft-logs", "timeFieldName": "@timestamp"}}' || true
echo
echo "[elk-setup] done"
sleep infinity
