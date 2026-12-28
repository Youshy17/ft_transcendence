#!/bin/bash
# Creates .env from .env.example;
cd "$(dirname "$0")/.."
touch .env

while read -r line; do
  name="${line%%=*}"
  if [[ -z "$line" || "$line" == \#* ]]; then continue; fi
  if grep -q "^$name=" .env; then continue; fi
  echo "${line/__GENERATE__/$(openssl rand -hex 16)}" >> .env
  echo "[gen-env] added $name"
done < .env.example

chmod 600 .env

# Where Docker keeps its files on this PC (rootless Docker keeps them elsewhere): filebeat and cadvisor mount them
add() { grep -q "^$1=" .env || echo "$1=$2" >> .env; }
socket="$(docker context inspect -f '{{.Endpoints.docker.Host}}' | sed 's|^unix://||')"
containerd="$(dirname "$socket")/docker/containerd/containerd.sock"
[ -S "$containerd" ] || containerd=/run/containerd/containerd.sock
add DOCKER_ROOT_DIR "$(docker info -f '{{.DockerRootDir}}')"
add DOCKER_SOCKET "$socket"
add CONTAINERD_SOCKET "$containerd"