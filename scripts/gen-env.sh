#!/bin/bash
# Creates .env from .env.example;
cd "$(dirname "$0")/.."
touch .env

while read -r line; do
  name="${line%%=*}"
  if [[ -z "$line" || "$line" == \#* ]]; then continue; fi
  if grep -q "^$name=" .env; then continue; fi
  echo "${line/__GENERATE__/$(openssl rand -hex 16)}" >> .env
  echo "[gen-env] added $name"
done < .env.example

chmod 600 .env
