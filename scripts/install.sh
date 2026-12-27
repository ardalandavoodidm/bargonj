#!/usr/bin/env bash
set -euo pipefail

# BARGONJ First-Time VPS Installation Script
# Separated from update deployments (scripts/deploy.sh).
# Usage: bash scripts/install.sh [--skip-ssl] [--seed]

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.prod.yml"
SKIP_SSL="false"
RUN_SEED="false"

for arg in "$@"; do
  case "${arg}" in
    --skip-ssl) SKIP_SSL="true" ;;
    --seed) RUN_SEED="true" ;;
    *) echo "[ERROR] Unknown flag: ${arg}" >&2; exit 1 ;;
  esac
done

validate_env_file() {
  local file="$1"
  if [[ ! -f "${file}" ]]; then
    echo "[ERROR] Missing ${file}. Copy the matching .example template and fill real values." >&2
    exit 1
  fi
  if grep -qE 'REPLACE_WITH_|YOUR_FIREBASE_|MY_GEMINI_API_KEY|MY_APP_URL' "${file}"; then
    echo "[ERROR] Placeholder secret found in ${file}. Replace every placeholder before install." >&2
    exit 1
  fi
}

validate_env_file ".env"
validate_env_file "backend/.env.production"

set -a
# shellcheck disable=SC1091
source .env
set +a

required_vars=(APP_DOMAIN CERTBOT_EMAIL POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD REDIS_PASSWORD BACKUP_ENCRYPTION_KEY)
for var in "${required_vars[@]}"; do
  if [[ -z "${!var:-}" ]]; then
    echo "[ERROR] Required variable ${var} is empty in .env" >&2
    exit 1
  fi
done

# Guard against unescaped URL-reserved characters breaking DATABASE_URL / REDIS_URL interpolation
for secret_var in POSTGRES_PASSWORD REDIS_PASSWORD; do
  val="${!secret_var}"
  if [[ "${val}" =~ [@:/?#%\[\]] ]]; then
    echo "[ERROR] ${secret_var} contains URL-reserved characters (@ : / ? # % [ ]). Use alphanumeric/safe CSPRNG characters." >&2
    exit 1
  fi
done

echo "[1/7] Validating Docker Compose configuration..."
docker compose ${COMPOSE_FILES} config -q

echo "[2/7] Building production images (frontend, backend runtime, offline migrator)..."
docker compose ${COMPOSE_FILES} --profile ops build --pull migrator api frontend

echo "[3/7] Starting PostgreSQL and Redis and waiting for healthchecks..."
docker compose ${COMPOSE_FILES} up -d --wait postgres redis

echo "[4/7] Applying Prisma production migrations via offline migrator..."
docker compose ${COMPOSE_FILES} --profile ops run --rm migrator npx prisma migrate deploy

if [[ "${RUN_SEED}" == "true" ]]; then
  echo "[5/7] Running idempotent database seed..."
  docker compose ${COMPOSE_FILES} --profile ops run --rm migrator npm run db:seed
else
  echo "[5/7] Skipping seed (pass --seed only if base catalog/settings should be seeded)."
fi

echo "[6/7] Starting API and Frontend containers..."
docker compose ${COMPOSE_FILES} up -d --wait api frontend

if [[ "${SKIP_SSL}" == "true" ]]; then
  echo "[7/7] Starting Nginx without SSL bootstrap (--skip-ssl passed)..."
  docker compose ${COMPOSE_FILES} up -d nginx
  echo "[WARN] SSL was skipped. Run 'bash scripts/ssl-init.sh' before exposing publicly."
else
  echo "[7/7] Issuing initial Let's Encrypt SSL certificate and starting HTTPS Nginx..."
  bash scripts/ssl-init.sh
fi

echo ""
echo "[OK] First-time install completed."
echo "Next mandatory step — create the initial Super Admin securely:"
echo "  docker compose ${COMPOSE_FILES} --profile ops run --rm migrator npm run bootstrap:super-admin"
echo "Then verify system health:"
echo "  bash scripts/healthcheck.sh"
