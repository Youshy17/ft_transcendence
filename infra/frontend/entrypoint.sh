#!/bin/sh
set -e
cd /app

if [ ! -f package.json ]; then
  echo "[frontend] no package.json in ./frontend yet -> serving the placeholder page"
  exec node /placeholder.js
fi

# node_modules lives in a Docker volume. Install if empty, or if package.json changed.
if [ ! -f node_modules/.package-lock.json ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "[frontend] installing dependencies (npm install)..."
  npm install
fi

echo "[frontend] starting the Angular dev server"
exec npx ng serve --host 0.0.0.0 --port 4200 --poll 2000