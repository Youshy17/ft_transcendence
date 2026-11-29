#!/bin/sh
set -e
cd /app

if [ ! -f package.json ]; then
  echo "[frontend] no package.json in ./frontend yet -> serving the placeholder page"
  exec node /placeholder.js
fi

if [ ! -f node_modules/.package-lock.json ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "[frontend] installing dependencies (npm install)..."
  npm install
fi

echo "[frontend] starting the Vite dev server"
exec npm run dev -- --host 0.0.0.0 --port 4200 --strictPort