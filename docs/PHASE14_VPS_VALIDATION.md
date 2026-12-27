# Phase 14 — deployment validation and shared VPS isolation

## Changes
- Recreated missing backend Dockerfile (non-root runtime and migrator) and secret-free production environment template.
- Corrected Compose healthcheck variable expansion, API readiness (both PostgreSQL and Redis), Nginx template mount conflict, frontend Firebase compatibility import and certbot one-shot entrypoint.
- Fixed observed npm peer-version conflict: TypeScript 5.9.3, esbuild 0.28-compatible, Playwright test dependency. The AI Studio frontend lockfile needs regeneration using a real npm registry; CI now produces it for review.
- CI deploy jobs require explicit dispatch and pinned SSH known_hosts; no automatic SSH deployment from source pushes.
- Shared VPS mode adds a loopback-only configurable port, distinct Compose project, isolated volumes and network; no host 80/443, firewall or proxy modifications. Requires Compose >=2.24.4. No production secrets are committed.

## Shared VPS first installation
1. Inspect host OS, RAM/disk, Docker version, existing Compose projects, listeners, host proxy and domains. Do not stop or change other services.
2. Clone into a dedicated directory; copy .env.example and backend/.env.production.example to their corresponding private files with mode 600. Generate unique strong secrets, set actual HTTPS allowed origin, keep real rewards off, and set COMPOSE_PROJECT_NAME and an unused BARGONJ_HTTP_PORT (example 18080, not a reservation).
3. Verify npm ci, builds and GitHub Actions results before running bash scripts/install-shared.sh. The script binds only 127.0.0.1. Supply no real users or payment/reward data.
4. After readiness checks pass, configure an explicit host reverse-proxy vhost for the chosen domain, with TLS and sanitized forwarded headers. Do not replace the existing host proxy or take its ports. Correct client-IP forwarding/trust must be verified before public rollout. Existing dedicated-host ssl-init.sh, deploy.sh and rollback.sh are not shared-mode update procedures.
5. For initial CLI super admin bootstrap, run the migrator with temporary SUPER_ADMIN_EMAIL, SUPER_ADMIN_EMPLOYEE_CODE, SUPER_ADMIN_NAME and SUPER_ADMIN_PASSWORD securely passed via environment (not CLI arguments, source files, or logs); remove temporary values immediately and enroll 2FA. Do not set public bootstrap token unless consciously needed.
6. Verify registration/onboarding, invite, approval/rejection, organization scope, employee access, unauthorized role escalation rejection, reset email delivery, 2FA, games and ledger, backup/restore on separate database, monitoring, HTTPS and load security tests. Do not enable real rewards or broad rollout until readiness gate and owner sign-off.

## Evidence at start of Phase 14
- Previous GitHub Actions run 52094748039: failed during frontend dependency resolution (Vite/esbuild and TypeScript peer range conflicts). No later steps ran.
- Local environment: Node 24, no Docker/PostgreSQL/Redis tools or npm dependency cache; offline install failed. Shell syntax and YAML parse checks are not live container tests.
- New CI is intended to perform dependency installation, typecheck, unit/contract tests, builds, Prisma validation/migration and local HTTP smoke in an isolated CI stack. Only actual successful job logs establish a pass.
- VPS-specific validation, HTTPS, organizational email, real browser user/admin flows, restore and load test remain required.
