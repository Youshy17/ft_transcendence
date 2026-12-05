#!/usr/bin/env bash
# Generates the RS256 key pair for JWT (once). Never overwrites existing keys.
set -euo pipefail
cd "$(dirname "$0")/.."

DIR=infra/keys
if [ -f "$DIR/jwt_private.pem" ] && [ -f "$DIR/jwt_public.pem" ]; then
  echo "[gen-keys] keys already exist -> leaving them untouched."
  exit 0
fi

mkdir -p "$DIR"
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$DIR/jwt_private.pem" 2>/dev/null
openssl rsa -pubout -in "$DIR/jwt_private.pem" -out "$DIR/jwt_public.pem" 2>/dev/null
chmod 600 "$DIR/jwt_private.pem"
chmod 644 "$DIR/jwt_public.pem"
echo "[gen-keys] created $DIR/jwt_private.pem and $DIR/jwt_public.pem"