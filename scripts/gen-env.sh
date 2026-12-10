#!/usr/bin/env bash
# Creates .env from .env.example. If .env already exists, it only ADDS the variables it is missing
# (existing values are never changed). Every __GENERATE__ becomes a random secret.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v openssl >/dev/null || { echo "openssl is required"; exit 1; }

[ -f .env ] || : > .env
# make sure the file ends with a newline before appending
if [ -s .env ] && [ -n "$(tail -c1 .env)" ]; then echo >> .env; fi

added=0
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in ''|'#'*) continue ;; esac
  key="${line%%=*}"
  grep -q "^${key}=" .env && continue
  echo "${line/__GENERATE__/$(openssl rand -hex 16)}" >> .env
  echo "[gen-env] added $key"
  added=$((added + 1))
done < .env.example

chmod 600 .env
echo "[gen-env] .env is up to date ($added variable(s) added)."