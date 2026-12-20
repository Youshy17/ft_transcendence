#!/bin/bash
# Creates .env from .env.example; every __GENERATE__ becomes a random password.
# If .env already exists, only the variables it is missing are added.
cd "$(dirname "$0")/.."
touch .env

while read -r line; do
  name="${line%%=*}"                                         # the text before "="
  if [[ -z "$line" || "$line" == \#* ]]; then continue; fi   # skip empty lines and comments
  if grep -q "^$name=" .env; then continue; fi               # already in .env: keep it
  echo "${line/__GENERATE__/$(openssl rand -hex 16)}" >> .env
  echo "[gen-env] added $name"
done < .env.example

chmod 600 .env   # only you can read your passwords
