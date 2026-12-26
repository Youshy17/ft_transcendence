#!/bin/bash

cd "$(dirname "$0")/../infra" && mkdir -p keys && cd keys
if [ -f jwt_private.pem ]; then exit 0; fi   # never replace existing keys (it would log everyone out)

openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jwt_private.pem 2>/dev/null \
  && openssl rsa -in jwt_private.pem -pubout -out jwt_public.pem 2>/dev/null \
  || { echo "[gen-keys] openssl failed"; rm -f jwt_private.pem jwt_public.pem; exit 1; }
chmod 600 jwt_private.pem
echo "[gen-keys] created infra/keys/jwt_private.pem and jwt_public.pem"
