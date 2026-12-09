#!/usr/bin/env bash
# Finds where YOUR Docker keeps container logs and its socket (they differ with rootless Docker)
# and stores both in .env. Filebeat and cAdvisor need them. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "No .env yet: run 'make init' first"; exit 1; }

root=$(docker info -f '{{.DockerRootDir}}')
sock="${DOCKER_HOST:-$(docker context inspect -f '{{.Endpoints.docker.Host}}' 2>/dev/null || true)}"
sock="${sock#unix://}"
case "$sock" in /*) ;; *) echo "[detect-docker] your Docker is not on a local socket (${sock:-unknown})."; echo "Set DOCKER_SOCKET in .env by hand."; exit 1 ;; esac

set_env() {  # set_env KEY VALUE  -> replaces the line or appends it
  if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else
    if [ -s .env ] && [ -n "$(tail -c1 .env)" ]; then echo >> .env; fi
    echo "$1=$2" >> .env
  fi
}
set_env DOCKER_ROOT_DIR "$root"
set_env DOCKER_SOCKET "$sock"
echo "[detect-docker] DOCKER_ROOT_DIR=$root"
echo "[detect-docker] DOCKER_SOCKET=$sock"
[ -d "$root/containers" ] || echo "[detect-docker] WARNING: $root/containers is not readable from here; Filebeat may not find any logs."