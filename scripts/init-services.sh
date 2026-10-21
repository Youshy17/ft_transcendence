#!/usr/bin/env bash
# Copies services/_template -> services/<name> for the 6 services (skips existing ones).
set -euo pipefail
cd "$(dirname "$0")/.."

SERVICES="auth-service user-service competition-service match-service stats-service chat-service"

for s in $SERVICES; do
  if [ -d "services/$s" ]; then
    echo "[init-services] services/$s exists -> skipped"
    continue
  fi
  cp -r services/_template "services/$s"
  sed -i.bak "s/\"service-template\"/\"$s\"/" "services/$s/package.json" && rm -f "services/$s/package.json.bak"
  echo "[init-services] created services/$s"
done