#!/bin/sh
set -e
cd /app

if [ ! -f package.json ]; then
  echo "[service] no package.json in this service folder"
  exit 1
fi

# node_modules lives in a Docker volume. Install if empty, or if package.json changed.
if [ ! -f node_modules/.package-lock.json ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "[service] installing dependencies (npm install)..."
  npm install --no-audit --no-fund
  touch node_modules/.package-lock.json
fi

if [ -f nest-cli.json ]; then
  echo "[service] NestJS project detected -> npm run start:dev"
  export TSC_WATCHFILE=PriorityPollingInterval TSC_WATCHDIRECTORY=DynamicPriorityPolling
  exec npm run start:dev
else
  echo "[service] Express project detected -> npm run dev"
  exec npm run dev
fi