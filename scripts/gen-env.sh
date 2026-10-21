#!/usr/bin/env bash
# Creates .env from .env.example, replacing every __GENERATE__ with a random value.
# Never overwrites an existing .env (so you can't lose your passwords by accident).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  echo "[gen-env] .env already exists -> leaving it untouched."
  exit 0
fi

command -v openssl >/dev/null || { echo "openssl is required"; exit 1; }

while IFS= read -r line || [ -n "$line" ]; do
  if [[ "$line" == *"__GENERATE__"* ]]; then
    echo "${line/__GENERATE__/$(openssl rand -hex 16)}"
  else
    echo "$line"
  fi
done < .env.example > .env

chmod 600 .env
echo "[gen-env] .env created with random secrets (permissions 600)."