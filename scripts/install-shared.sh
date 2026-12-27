#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Explicitly isolated installation, never touches the host proxy or existing 80/443.
[[ -f .env && -f backend/.env.production ]] || { echo "Create .env and backend/.env.production from their templates first."; exit 1; }
for f in .env backend/.env.production; do
  if grep -qE 'REPLACE_WITH_|YOUR_FIREBASE_|MY_GEMINI_API_KEY|MY_APP_URL' "$f"; then
    echo "Unresolved placeholder: $f" >&2; exit 1
  fi
done
set -a
source .env
set +a
: "${BARGONJ_HTTP_PORT:?Choose a free loopback host port}"
: "${COMPOSE_PROJECT_NAME:?Choose a unique Compose project name}"
: "${APP_DOMAIN:?Set APP_DOMAIN}"
: "${POSTGRES_PASSWORD:?Set PostgreSQL password}"
: "${REDIS_PASSWORD:?Set Redis password}"
: "${BACKUP_ENCRYPTION_KEY:?Set backup key}"
[[ "$BARGONJ_HTTP_PORT" =~ ^[0-9]+$ ]] && (( BARGONJ_HTTP_PORT >= 1024 && BARGONJ_HTTP_PORT <= 65535 )) || { echo "Invalid host port"; exit 1; }
[[ "$POSTGRES_PASSWORD" =~ ^[a-zA-Z0-9_-]{32,}$ && "$REDIS_PASSWORD" =~ ^[a-zA-Z0-9_-]{32,}$ ]] || { echo "Use URL-safe random DB/Redis passwords of >=32 chars"; exit 1; }
command -v ss >/dev/null || { echo "ss is required to check port use"; exit 1; }
if ss -H -ltn "sport = :$BARGONJ_HTTP_PORT" | grep -q .; then
  echo "Port $BARGONJ_HTTP_PORT is already in use; choose another port." >&2; exit 1
fi
compose=(docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.shared-vps.yml)
"${compose[@]}" config -q
if [[ -n "$("${compose[@]}" ps -aq)" ]]; then
  echo "Project already has containers; use an approved update procedure instead." >&2; exit 1
fi
"${compose[@]}" --profile ops build migrator api frontend
"${compose[@]}" up -d --wait postgres redis
"${compose[@]}" --profile ops run --rm migrator npm run prisma:migrate:deploy
"${compose[@]}" up -d --wait api frontend nginx
curl --fail --silent --show-error --max-time 10 "http://127.0.0.1:$BARGONJ_HTTP_PORT/api/v1/health/ready" >/dev/null
echo "Loopback readiness succeeded. External TLS and end-to-end testing remain required."
