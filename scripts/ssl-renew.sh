#!/usr/bin/env bash
set -euo pipefail

# BARGONJ Automated SSL Certificate Renewal + Graceful Nginx Reload
# Recommended host cron (twice daily):
#   17 3,15 * * * cd /opt/bargonj && bash scripts/ssl-renew.sh >> /var/log/bargonj-ssl.log 2>&1

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.prod.yml"

echo "[1/3] Running Certbot webroot renewal..."
docker compose ${COMPOSE_FILES} --profile ssl run --rm --entrypoint certbot certbot \
  renew --webroot -w /var/www/certbot --quiet

echo "[2/3] Validating Nginx configuration before reload..."
docker compose ${COMPOSE_FILES} exec -T nginx nginx -t

echo "[3/3] Reloading Nginx gracefully to pick up renewed certificates..."
docker compose ${COMPOSE_FILES} exec -T nginx nginx -s reload

echo "[OK] SSL renewal check & Nginx reload completed at $(date -u +%Y-%m-%dT%H:%M:%SZ)"
