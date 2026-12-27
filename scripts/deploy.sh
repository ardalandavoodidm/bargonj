#!/usr/bin/env bash
set -euo pipefail

# BARGONJ Production Update Deploy Script (for existing installations)
# For initial fresh VPS setup, use: bash scripts/install.sh
# Usage: bash scripts/deploy.sh [--skip-backup] [--tag=<release-tag>]

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.prod.yml"
SKIP_BACKUP="false"
RELEASE_TAG="$(git rev-parse --short HEAD 2>/dev/null || date -u +%Y%m%d%H%M%S)"

for arg in "$@"; do
  case "${arg}" in
    --skip-backup) SKIP_BACKUP="true" ;;
    --tag=*) RELEASE_TAG="${arg#--tag=}" ;;
    *) echo "[ERROR] Unknown flag: ${arg}" >&2; exit 1 ;;
  esac
done

for env_file in ".env" "backend/.env.production"; do
  if [[ ! -f "${env_file}" ]]; then
    echo "[ERROR] Missing ${env_file}. Use scripts/install.sh for first-time setup." >&2
    exit 1
  fi
  if grep -qE 'REPLACE_WITH_|YOUR_FIREBASE_|MY_GEMINI_API_KEY|MY_APP_URL' "${env_file}"; then
    echo "[ERROR] Placeholder value detected in ${env_file}. Refusing to deploy." >&2
    exit 1
  fi
done

set -a
# shellcheck disable=SC1091
source .env
set +a

required_vars=(APP_DOMAIN POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD REDIS_PASSWORD)
for var in "${required_vars[@]}"; do
  if [[ -z "${!var:-}" ]]; then
    echo "[ERROR] Required environment variable ${var} is empty in .env" >&2
    exit 1
  fi
done

for secret_var in POSTGRES_PASSWORD REDIS_PASSWORD; do
  if [[ "${!secret_var}" =~ [@:/?#%\[\]] ]]; then
    echo "[ERROR] ${secret_var} contains URL-reserved characters (@ : / ? # % [ ])." >&2
    exit 1
  fi
done

echo "[1/7] Validating Docker Compose configuration..."
IMAGE_TAG="${RELEASE_TAG}" docker compose ${COMPOSE_FILES} config -q

if [[ "${SKIP_BACKUP}" != "true" ]]; then
  echo "[2/7] Running verified pre-deploy encrypted backup..."
  bash scripts/backup.sh
else
  echo "[2/7] Skipping pre-deploy backup (--skip-backup passed)."
fi

echo "[3/7] Tagging currently running images as ':prev' for rollback..."
for img in bargonj-api bargonj-frontend bargonj-migrator; do
  if docker image inspect "${img}:latest" >/dev/null 2>&1; then
    docker tag "${img}:latest" "${img}:prev"
  fi
done
if [[ -f .current_release_tag ]]; then
  cp .current_release_tag .previous_release_tag
fi

echo "[4/7] Building versioned production images (tag: ${RELEASE_TAG})..."
IMAGE_TAG="${RELEASE_TAG}" docker compose ${COMPOSE_FILES} --profile ops build --pull migrator api frontend
for img in bargonj-api bargonj-frontend bargonj-migrator; do
  docker tag "${img}:${RELEASE_TAG}" "${img}:latest"
done

echo "[5/7] Ensuring PostgreSQL and Redis are healthy..."
docker compose ${COMPOSE_FILES} up -d --wait postgres redis

echo "[6/7] Applying pending Prisma migrations via offline migrator..."
IMAGE_TAG="${RELEASE_TAG}" docker compose ${COMPOSE_FILES} --profile ops run --rm migrator npx prisma migrate deploy

echo "[7/7] Rolling out API, Frontend, and Nginx..."
IMAGE_TAG="${RELEASE_TAG}" docker compose ${COMPOSE_FILES} up -d --wait --remove-orphans api frontend nginx

echo "Running strict readiness & TLS health verification..."
for i in $(seq 1 20); do
  if bash scripts/healthcheck.sh --quiet; then
    echo "${RELEASE_TAG}" > .current_release_tag
    echo "[OK] BARGONJ release '${RELEASE_TAG}' deployed and verified at https://${APP_DOMAIN}"
    exit 0
  fi
  sleep 3
done

echo "[ERROR] Post-deploy healthcheck failed! Consider rolling back immediately with: bash scripts/rollback.sh" >&2
exit 1
