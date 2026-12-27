#!/usr/bin/env bash
set -euo pipefail

# Unified BARGONJ Operations CLI
# Usage: ./scripts/ops.sh <install|ssl-init|ssl-renew|build|lint|test|deploy|rollback|backup|restore|health>

CMD="${1:-}"
shift || true

case "${CMD}" in
  install)
    bash scripts/install.sh "$@"
    ;;
  ssl-init)
    bash scripts/ssl-init.sh "$@"
    ;;
  ssl-renew)
    bash scripts/ssl-renew.sh "$@"
    ;;
  build)
    npm run build
    (cd backend && npx prisma generate && npm run build)
    ;;
  lint)
    npm run lint
    (cd backend && npm run typecheck)
    ;;
  test)
    npx tsx --test \
      backend/src/common/qa/qa-pilot.test.ts \
      backend/src/common/phase5/learning-social.test.ts \
      backend/src/common/games/game-engine.test.ts \
      backend/src/common/cms/content-workflow.test.ts \
      backend/src/common/storage/file-security.test.ts \
      backend/src/common/transfer/csv-transfer.test.ts \
      backend/src/common/crypto/security.utils.test.ts \
      backend/src/common/rbac/rbac.test.ts \
      src/config/rbac.test.ts \
      src/services/api/authSession.test.ts \
      src/services/api/apiClient.test.ts \
      src/contracts/validators.test.ts \
      src/utils/appRoute.test.ts \
      src/utils/weeklySummary.test.ts \
      tests/integration/api-contract.integration.test.ts
    ;;
  deploy)
    bash scripts/deploy.sh "$@"
    ;;
  rollback)
    bash scripts/rollback.sh "$@"
    ;;
  backup)
    bash scripts/backup.sh "$@"
    ;;
  restore)
    bash scripts/restore.sh "$@"
    ;;
  health)
    bash scripts/healthcheck.sh "$@"
    ;;
  *)
    echo "Usage: ./scripts/ops.sh <install|ssl-init|ssl-renew|build|lint|test|deploy|rollback|backup|restore|health>" >&2
    exit 1
    ;;
esac
