#!/usr/bin/env bash
set -euo pipefail

# BARGONJ Initial Let's Encrypt SSL Issuance Script
# Safe bootstrap: starts HTTP-only Nginx template first so Nginx never crash-loops
# waiting for missing fullchain.pem files, issues certs, then switches to HTTPS.

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.prod.yml"

if [[ ! -f .env ]]; then
  echo "[ERROR] Missing .env file." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

if [[ -z "${APP_DOMAIN:-}" || -z "${CERTBOT_EMAIL:-}" ]]; then
  echo "[ERROR] APP_DOMAIN and CERTBOT_EMAIL must be set in .env" >&2
  exit 1
fi

echo "[1/4] Starting Nginx in HTTP-only ACME bootstrap mode for ${APP_DOMAIN}..."
NGINX_TEMPLATE_FILE="./deploy/nginx.bootstrap.conf.template" \
  docker compose ${COMPOSE_FILES} up -d --force-recreate nginx

echo "[2/4] Requesting Let's Encrypt certificate via webroot challenge..."
docker compose ${COMPOSE_FILES} --profile ssl run --rm --entrypoint certbot certbot \
  certonly --webroot -w /var/www/certbot \
  -d "${APP_DOMAIN}" \
  --email "${CERTBOT_EMAIL}" \
  --agree-tos --no-eff-email --non-interactive \
  --rsa-key-size 4096

echo "[3/4] Verifying certificate files exist in certbot volume..."
docker compose ${COMPOSE_FILES} --profile ssl run --rm --entrypoint /bin/sh certbot \
  -c "test -s /etc/letsencrypt/live/${APP_DOMAIN}/fullchain.pem && test -s /etc/letsencrypt/live/${APP_DOMAIN}/privkey.pem"

echo "[4/4] Switching Nginx to HTTPS production template and enabling Certbot sidecar..."
NGINX_TEMPLATE_FILE="./deploy/nginx.prod.conf.template" \
  docker compose ${COMPOSE_FILES} --profile ssl up -d --force-recreate nginx certbot

docker compose ${COMPOSE_FILES} exec -T nginx nginx -t
echo "[OK] HTTPS certificate issued and active for https://${APP_DOMAIN}"
