#!/usr/bin/env bash
set -euo pipefail

# BARGONJ Encrypted Backup Script (PostgreSQL + File Storage + Metadata + SHA-256)
# Fails loudly on ANY error — zero silent false successes.

COMPOSE_FILES="-f docker-compose.yml -f docker-compose.prod.yml"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-/var/backups/bargonj}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORKDIR="$(mktemp -d)"
ARCHIVE_NAME="bargonj-backup-${TIMESTAMP}.tar.gz"
ENCRYPTED_NAME="${ARCHIVE_NAME}.enc"

cleanup() {
  rm -rf "${WORKDIR}"
}
trap cleanup EXIT

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" || "${BACKUP_ENCRYPTION_KEY}" == REPLACE_WITH_* ]]; then
  echo "[ERROR] Set a strong BACKUP_ENCRYPTION_KEY in .env before running backups." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[1/6] Dumping PostgreSQL database..."
docker compose ${COMPOSE_FILES} exec -T postgres pg_dump \
  -U "${POSTGRES_USER:-bargonj}" \
  -d "${POSTGRES_DB:-bargonj_prod}" \
  --format=custom --no-owner --no-acl > "${WORKDIR}/database.dump"
test -s "${WORKDIR}/database.dump"

echo "[2/6] Archiving persistent storage volume..."
docker compose ${COMPOSE_FILES} exec -T api tar -czf - -C /var/lib/bargonj storage > "${WORKDIR}/storage.tar.gz"
test -s "${WORKDIR}/storage.tar.gz"

echo "[3/6] Writing backup metadata..."
RELEASE_TAG="$(cat .current_release_tag 2>/dev/null || echo unknown)"
cat > "${WORKDIR}/metadata.json" <<EOF
{
  "timestamp": "${TIMESTAMP}",
  "releaseTag": "${RELEASE_TAG}",
  "database": "${POSTGRES_DB:-bargonj_prod}",
  "nodeEnv": "${NODE_ENV:-production}"
}
EOF

echo "[4/6] Encrypting archive with AES-256-CBC (PBKDF2)..."
tar -czf "${WORKDIR}/${ARCHIVE_NAME}" -C "${WORKDIR}" database.dump storage.tar.gz metadata.json
openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 \
  -pass env:BACKUP_ENCRYPTION_KEY \
  -in "${WORKDIR}/${ARCHIVE_NAME}" \
  -out "${BACKUP_DIR}/${ENCRYPTED_NAME}"
test -s "${BACKUP_DIR}/${ENCRYPTED_NAME}"
sha256sum "${BACKUP_DIR}/${ENCRYPTED_NAME}" > "${BACKUP_DIR}/${ENCRYPTED_NAME}.sha256"
chmod 600 "${BACKUP_DIR}/${ENCRYPTED_NAME}" "${BACKUP_DIR}/${ENCRYPTED_NAME}.sha256"

echo "[5/6] Verifying backup checksum and decryptability..."
sha256sum -c "${BACKUP_DIR}/${ENCRYPTED_NAME}.sha256" >/dev/null
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 \
  -pass env:BACKUP_ENCRYPTION_KEY \
  -in "${BACKUP_DIR}/${ENCRYPTED_NAME}" \
  -out "${WORKDIR}/verify.tar.gz"
tar -tzf "${WORKDIR}/verify.tar.gz" >/dev/null

echo "[6/6] Applying retention policy (${BACKUP_RETENTION_DAYS} days)..."
find "${BACKUP_DIR}" -type f -name 'bargonj-backup-*.enc*' -mtime +"${BACKUP_RETENTION_DAYS}" -delete

if [[ -n "${OFFSITE_BACKUP_TARGET:-}" ]]; then
  if ! command -v rclone >/dev/null 2>&1; then
    echo "[ERROR] OFFSITE_BACKUP_TARGET is configured but rclone is not installed!" >&2
    exit 1
  fi
  echo "Syncing encrypted backup to off-VPS target: ${OFFSITE_BACKUP_TARGET}"
  rclone copy "${BACKUP_DIR}/${ENCRYPTED_NAME}" "${OFFSITE_BACKUP_TARGET}"
  rclone copy "${BACKUP_DIR}/${ENCRYPTED_NAME}.sha256" "${OFFSITE_BACKUP_TARGET}"
fi

echo "[OK] Verified encrypted backup saved: ${BACKUP_DIR}/${ENCRYPTED_NAME}"
