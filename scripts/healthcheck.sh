#!/usr/bin/env bash
set -euo pipefail

# BARGONJ Health, Readiness, Container State, TLS Expiry & Disk Check

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.prod.yml"
QUIET="${1:-}"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

SSL_WARN_DAYS="${SSL_WARN_DAYS:-14}"
DISK_WARN_THRESHOLD_PERCENT="${DISK_WARN_THRESHOLD_PERCENT:-85}"
FAILURES=()
WARNINGS=()

send_alert() {
  local message="$1"
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -m 5 -X POST -H 'Content-Type: application/json' \
      -d "{\"service\":\"bargonj\",\"status\":\"alert\",\"message\":\"${message}\"}" \
      "${ALERT_WEBHOOK_URL}" >/dev/null || true
  fi
}

# 1. Verify container health statuses
for svc in postgres redis api frontend nginx; do
  cid="$(docker compose ${COMPOSE_FILES} ps -q "${svc}" 2>/dev/null || true)"
  if [[ -z "${cid}" ]]; then
    FAILURES+=("${svc}_not_running")
    continue
  fi
  status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "${cid}" 2>/dev/null || echo unknown)"
  if [[ "${status}" != "healthy" && "${status}" != "running" ]]; then
    FAILURES+=("${svc}_${status}")
  fi
done

# 2. Verify API readiness directly inside api container & public HTTPS endpoint when APP_DOMAIN is configured
if ! docker compose ${COMPOSE_FILES} exec -T api wget -qO- http://127.0.0.1:4000/api/v1/health/live >/dev/null 2>&1; then
  FAILURES+=("api_liveness_failed")
fi
if ! docker compose ${COMPOSE_FILES} exec -T api wget -qO- http://127.0.0.1:4000/api/v1/health/ready >/dev/null 2>&1; then
  FAILURES+=("api_readiness_failed")
fi

if [[ -n "${APP_DOMAIN:-}" && "${APP_DOMAIN}" != "bargonj.example.com" ]]; then
  if ! curl -fsS -m 8 "https://${APP_DOMAIN}/api/v1/health/ready" >/dev/null 2>&1; then
    FAILURES+=("https_public_ready_failed")
  fi
  expiry_date="$(echo | openssl s_client -servername "${APP_DOMAIN}" -connect "${APP_DOMAIN}:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2 || true)"
  if [[ -n "${expiry_date}" ]]; then
    expiry_epoch="$(date -d "${expiry_date}" +%s 2>/dev/null || echo 0)"
    now_epoch="$(date +%s)"
    days_left=$(( (expiry_epoch - now_epoch) / 86400 ))
    if [[ "${days_left}" -lt 3 ]]; then
      FAILURES+=("ssl_expiring_${days_left}d")
    elif [[ "${days_left}" -lt "${SSL_WARN_DAYS}" ]]; then
      WARNINGS+=("ssl_warn_${days_left}d")
    fi
  fi
fi

# 3. Check root disk space
DISK_USED="$(df -P / | awk 'NR==2 {gsub("%",""); print $5}')"
if [[ "${DISK_USED:-0}" -ge "${DISK_WARN_THRESHOLD_PERCENT}" ]]; then
  FAILURES+=("disk_usage_high_${DISK_USED}pct")
fi

if [[ ${#FAILURES[@]} -gt 0 ]]; then
  MSG="BARGONJ healthcheck failed: ${FAILURES[*]}"
  [[ "${QUIET}" != "--quiet" ]] && echo "[ERROR] ${MSG}" >&2
  send_alert "${MSG}"
  exit 1
fi

if [[ "${QUIET}" != "--quiet" ]]; then
  if [[ ${#WARNINGS[@]} -gt 0 ]]; then
    echo "[WARN] Healthy with warnings: ${WARNINGS[*]} (disk ${DISK_USED}%)"
  else
    echo "[OK] All containers, API live/ready probes, and Disk (${DISK_USED}%) healthy."
  fi
fi
exit 0
