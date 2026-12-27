#!/usr/bin/env bash
set -euo pipefail

# BARGONJ Safe Restore & DR Drill Script
# Default mode restores into an isolated database (`bargonj_restore_verify`) and checks storage archive.
# Production overwrite requires explicit `--confirm-production-restore`.

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.prod.yml"
BACKUP_FILE="${1:-}"
MODE="${2:-}"

if [[ -z "${BACKUP_FILE}" || ! -f "${BACKUP_FILE}" ]]; then
  echo "Usage: bash scripts/restore.sh <path/to/bargonj-backup-*.tar.gz.enc> [--confirm-production-restore]" >&2
  exit 1
fi

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "[ERROR] BACKUP_ENCRYPTION_KEY must be set in .env" >&2
  exit 1
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  echo "[1/5] Verifying SHA-256 integrity checksum..."
  sha256sum -c "${BACKUP_FILE}.sha256"
else
  echo "[ERROR] Missing SHA-256 sidecar '${BACKUP_FILE}.sha256'. Refusing unverified restore." >&2
  exit 1
fi

WORKDIR="$(mktemp -d)"
cleanup() { rm -rf "${WORKDIR}"; }
trap cleanup EXIT

echo "[2/5] Decrypting backup archive..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 \
  -pass env:BACKUP_ENCRYPTION_KEY \
  -in "${BACKUP_FILE}" \
  -out "${WORKDIR}/backup.tar.gz"
tar -xzf "${WORKDIR}/backup.tar.gz" -C "${WORKDIR}"
test -s "${WORKDIR}/database.dump"
test -s "${WORKDIR}/storage.tar.gz"
tar -tzf "${WORKDIR}/storage.tar.gz" >/dev/null

TARGET_DB="bargonj_restore_verify"
if [[ "${MODE}" == "--confirm-production-restore" ]]; then
  TARGET_DB="${POSTGRES_DB:-bargonj_prod}"
  echo "[WARN] Restoring database AND file storage directly into PRODUCTION: ${TARGET_DB}"
else
  echo "[3/5] Safe DR drill mode: creating isolated DB '${TARGET_DB}'..."
  docker compose ${COMPOSE_FILES} exec -T postgres psql -U "${POSTGRES_USER:-bargonj}" -d postgres \
    -c "DROP DATABASE IF EXISTS ${TARGET_DB}; CREATE DATABASE ${TARGET_DB};"
fi

echo "[4/5] Restoring database dump into ${TARGET_DB}..."
docker compose ${COMPOSE_FILES} exec -T postgres pg_restore \
  -U "${POSTGRES_USER:-bargonj}" \
  -d "${TARGET_DB}" \
  --clean --if-exists --no-owner --no-acl < "${WORKDIR}/database.dump"

ROW_CHECK="$(docker compose ${COMPOSE_FILES} exec -T postgres psql -U "${POSTGRES_USER:-bargonj}" -d "${TARGET_DB}" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")"
ROW_CHECK="$(echo "${ROW_CHECK}" | tr -d '[:space:]')"
if [[ -z "${ROW_CHECK}" || "${ROW_CHECK}" -eq 0 ]]; then
  echo "[ERROR] Restored database '${TARGET_DB}' contains 0 public tables!" >&2
  exit 1
fi

if [[ "${MODE}" == "--confirm-production-restore" ]]; then
  echo "[5/5] Restoring persistent file storage archive..."
  docker compose ${COMPOSE_FILES} exec -T api tar -xzf - -C /var/lib/bargonj < "${WORKDIR}/storage.tar.gz"
else
  echo "[5/5] Verified storage.tar.gz archive integrity (skipped overwrite in DR drill mode)."
fi

echo "[OK] Restore verified into '${TARGET_DB}' (public tables count: ${ROW_CHECK})."
