# BARGONJ | بارگُنج

**Enterprise product knowledge, gamified learning and employee engagement platform.**

بارگنج یک پلتفرم سازمانی فارسی و راست‌چین برای آموزش دانش محصول، یادگیری مستمر، بازی‌های آموزشی، رقابت کارکنان، مدیریت محتوا و تحلیل عملکرد است. معماری هدف، استقرار مستقل روی Linux VPS و استفاده از API و پایگاه داده سازمانی است.

**Status:** Source export after AI Studio development; staging validation required. Not yet certified for a public production rollout.

## Capabilities

- Product library, categories, questions, learning materials and content management.
- Employee registration, invitation, onboarding, authentication and role-based administration.
- Company, branch, department and user management.
- Five question/game formats, review scheduling, learning paths, scores, XP, badges and SoliCoin rewards.
- Competitions, duels, leagues, notifications, analytics and pilot readiness.
- Audit trails, access controls, readiness gates and operational scripts.

These are capabilities represented in the source; end-to-end operation against live infrastructure has not yet been independently verified.

## Architecture

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Persian RTL, local fonts |
| API | NestJS, REST API v1, Swagger |
| Database | PostgreSQL, Prisma and versioned SQL migrations |
| Cache / background jobs | Redis, BullMQ |
| Deployment | Docker Compose, Nginx, TLS/Certbot, shell scripts |
| Quality | TypeScript checks, unit and contract tests, Playwright, k6, GitHub Actions |

The production data source is the NestJS API backed by PostgreSQL. The isolated `demo_local` mode is for preview/development only. Firebase compatibility and migration code is retained for legacy use; see [legacy notes](docs/README_LEGACY_FIREBASE.md).

## Repository layout

- `src/`: frontend, user journeys, admin console, services and utilities.
- `backend/`: NestJS API modules, Prisma schema, migrations and bootstrap scripts.
- `deploy/`: Nginx configuration and TLS templates.
- `scripts/`: installation, updates, health checks, backup, restore and rollback.
- `tests/`: integration contracts, E2E and load test suites.
- `docs/`: architecture, deployment and operational runbooks.
- `.github/workflows/`: verification and deployment pipeline.

## Development

Prerequisites: Node.js 22 (see `.nvmrc`), npm 10+, and the dependencies in the committed lockfiles.

```bash
npm ci
npm run dev
npm run lint
npm run build
npx tsx --test src/utils/*.test.ts
bash scripts/ops.sh test
```

For isolated development, set `VITE_APP_ENV=development` and `VITE_DATA_SOURCE=demo_local` in a local environment file. Never use demo data as production data.

Backend verification (configure a disposable test database URL when Prisma requires one):

```bash
cd backend
npm ci
npm run prisma:generate
npm run prisma:validate
npm run typecheck
npm run build
npm test
```

## Staging and VPS handoff

The deployment guide is [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), with operations in [docs/RUNBOOK.md](docs/RUNBOOK.md) and [PHASE10_PILOT_RUNBOOK.md](PHASE10_PILOT_RUNBOOK.md).

**Phase 14:** missing backend Dockerfile and production environment template have been recreated. See [Phase 14 VPS validation](docs/PHASE14_VPS_VALIDATION.md) for shared VPS setup and actual verification requirements. Do not copy production secrets into a template.

On a dedicated staging environment:

1. Validate both lockfiles with `npm ci`, audit dependencies and build both applications.
2. Validate the restored backend deployment artifacts and configure environment values privately from templates. Use `VITE_APP_ENV=staging` or `production`, `VITE_DATA_SOURCE=api`, `VITE_API_BASE_URL=/api/v1` and `VITE_ALLOW_DEMO_FALLBACK=false` as appropriate.
3. Validate Compose, initialize PostgreSQL/Redis, execute migrations and build/run containers.
4. Configure HTTPS, secure bootstrap of the first super admin, email delivery, health checks, monitoring and encrypted backup/restore.
5. Exercise registration, invitations, login/logout/reset, tenant and role isolation, admin management, learning, games and reward ledger. Run live E2E, load and security testing.
6. Review readiness gates and pilot results. Enable public rollout and real rewards only after explicit sign-off.

Keep VPS secrets out of Git. Configure CI/CD secrets and deployment approvals before allowing any automated deployment; a push to main or staging triggers verification only; deployment requires explicit dispatch and configured approval.

## Known validation status

The user's AI Studio phase-12 report recorded successful frontend compilation, TypeScript checks and Vite build, 78/78 utility tests and 58/58 ops tests. These results describe that earlier test environment, not independently reproduced results for this exported archive.

Still required: live NestJS build/test, PostgreSQL and Redis integration, Prisma migrations, Docker execution, real SMTP/webhook delivery, access-isolation tests, E2E, load tests and backup recovery. The supplied [production readiness report](docs/PRODUCTION_READINESS_REPORT.md) is historical documentation; use the current code and fresh test results for release decisions.

## Documentation

- [Deployment](docs/DEPLOYMENT.md)
- [Operations runbook](docs/RUNBOOK.md)
- [Pilot execution](PHASE10_PILOT_RUNBOOK.md)
- [QA report](PHASE9_QA_REPORT.md)
- [Security scenarios](docs/PENTEST_SCENARIOS.md)
- [Architecture overview](docs/ARCHITECTURE_PHASE1.md)

Private project. No open-source license is granted by this repository.
