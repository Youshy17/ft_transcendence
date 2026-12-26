#!/bin/sh
# Starts a back-end service: installs its libraries (fast when nothing changed), then runs the code.
set -e

# --include=dev: with NODE_ENV=production npm would skip the tools that build the NestJS services
npm install --include=dev --no-audit --no-fund

if [ -f nest-cli.json ]; then   # NestJS (user, competition, stats): TypeScript, compiled first
  npm run build
  exec npm run start:prod
fi
exec npm start                  # Express (auth, match, notification)
