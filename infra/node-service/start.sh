#!/bin/sh

set -e

npm install --include=dev --no-audit --no-fund

if [ -f nest-cli.json ]; then   # NestJS
  npm run build
  exec npm run start:prod
fi
exec npm start                  # Express
