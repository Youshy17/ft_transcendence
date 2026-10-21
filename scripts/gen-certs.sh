#!/usr/bin/env bash
# Generates a self-signed certificate valid for localhost (365 days).
set -euo pipefail
cd "$(dirname "$0")/.."

DIR=infra/nginx/certs
if [ -f "$DIR/selfsigned.crt" ] && [ -f "$DIR/selfsigned.key" ]; then
  echo "[gen-certs] certificates already exist -> leaving them untouched."
  exit 0
fi

mkdir -p "$DIR"
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout "$DIR/selfsigned.key" \
  -out    "$DIR/selfsigned.crt" \
  -subj "/C=MA/O=ft_transcendence/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" 2>/dev/null

chmod 644 "$DIR/selfsigned.crt"
chmod 644 "$DIR/selfsigned.key"   # nginx container reads it; fine for a dev cert only
echo "[gen-certs] created $DIR/selfsigned.{crt,key}"