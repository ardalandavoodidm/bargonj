#!/usr/bin/env bash
set -euo pipefail

# BARGONJ Application Rollback Script
# Rolls back api and frontend containers to the previously tagged ':prev' images.
# Note: Irreversible database schema migrations require restoring from encrypted backup.

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.prod.yml"

if ! docker image inspect bargonj-api:prev >/dev/null 2>&1 || ! docker image inspect bargonj-frontend:prev >/dev/null 2>&1; then
  echo "[ERROR] Previous images ('bargonj-api:prev' / 'bargonj-frontend:prev') not found. Cannot roll back automatically." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

echo "[1/3] Restoring ':prev' tags as ':latest'..."
docker tag bargonj-api:prev bargonj-api:latest
docker tag bargonj-frontend:prev bargonj-frontend:latest
if docker image inspect bargonj-migrator:prev >/dev/null 2>&1; then
  docker tag bargonj-migrator:prev bargonj-migrator:latest
fi

echo "[2/3] Restarting api, frontend, and nginx with previous images..."
IMAGE_TAG="prev" docker compose ${COMPOSE_FILES} up -d --wait --force-recreate api frontend nginx

echo "[3/3] Verifying post-rollback health..."
for i in $(seq 1 15); do
  if bash scripts/healthcheck.sh --quiet; then
    if [[ -f .previous_release_tag ]]; then
      cp .previous_release_tag .current_release_tag
    fi
    echo "[OK] Rollback completed and healthcheck passed."
    exit 0
  fi
  sleep 3
done

echo "[ERROR] Rollback containers started but healthcheck failed! Inspect logs immediately." >&2
exit 1
