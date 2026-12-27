# BARGONJ (بارگُنج) — Phase 9 QA, UAT & Pilot Readiness Report

> **Important honesty note:** This report strictly separates verified automated/browser test results from modeled capacity projections, demo/sample data, and external Firebase/organizational steps that have **not** been executed. No live load tests, live Firebase Emulator security unit tests, live Storage uploads, or real employee pilot invitations were executed.

## 1. Environment & Scope
- **Firebase Project ID:** `even-mantis-r3x0l`
- **Firestore Database ID:** `ai-studio-82f85183-b3aa-440a-8d31-6e21a74c5feb`
- **Storage Bucket:** `even-mantis-r3x0l.firebasestorage.app`
- **Bootstrap Admin Email:** `davoodi.samyar@gmail.com`
- **Target Organizational Scale:** ~24,000 registered employees (modeled across 100 / 500 / 1,000 / 2,500 concurrent active users).
- **Production Safety:** Automatic production deployment was **not** triggered; zero real employees were invited; zero real employee records were imported.

---

## 2. Complete Application Audit Inventory

| Area / Module | Current State | Evidence / Notes |
| --- | --- | --- |
| Employee Dashboard (`#home`) | **Working** | Persian RTL, responsive cards, daily challenge, mastery summary, recommendations, recent products. |
| Product Library & Detail (`#products`) | **Working** | 8 categories, search, category/new/status filters, detail view with ingredients/nutrition/storage/related items. Seed audit: 13 products (9 Published). |
| Admin Panel & Workflow (`#admin`) | **Working** | Products, Question Bank (5 types), Learning Materials, Review & Approval queue, Categories, Activity Log, RBAC demo role switcher strictly separated from Firebase Auth. |
| Educational Game Engine (`#games`) | **Working** | Quick Quiz, Correct Statements, Product Challenge, Daily Challenge, Smart Review. Seed audit: 23 questions (19 Published, 0 orphan questions, 0 missing explanations). DEF-001 fixed so archived/unpublished products exclude their questions from games. |
| Personalized Learning & Smart Review (`#learning`) | **Working** | Knowledge profile per product, spaced repetition intervals (`1 → 3 → 7 → 14 → 30` days), weak areas, learning paths, notifications. |
| Gamification, SoliCoins & Rewards (`#achievements`) | **Working (Client Demo) / Requires Server Functions for Live** | Append-only transaction ledger with `referenceId` idempotency, 7 XP levels, badges, daily/weekly missions, reward redemption. Production anti-tamper enforcement requires deploying `functions/`. |
| Competitions, Duels, Leagues & Campaigns (`#competitions`) | **Working (Demo Opponents)** | Active/upcoming/completed competitions, 1v1 duels (clearly labeled simulated opponents in Demo), weekly leagues, team creation/join, campaigns. |
| Firebase Auth, Firestore Rules & Migration (`#admin/firebase`) | **Partially Ready / Requires External Configuration** | Modular service layer, `firestore.rules` linted (0 errors) & deployed via `fax.DeployRules`, dry-run migration tool tested. Email/Password provider enablement in Firebase Console and live Emulator tests remain external. |
| Firebase Storage Uploads | **Wired / Requires External Configuration** | Both `AdminProductDrawer` and `AdminLearningDrawer` now call `uploadAssetToStorage` when in `production` mode while authenticated, with MIME/size checks. Deploying `storage.rules` and testing live uploads remain console tasks. |
| In-App Feedback & Issue Reporting | **Working (Demo localStorage + Production Firestore)** | Modal accessible from sidebar footer (desktop) and bottom content button (mobile/tablet). Triage workflow inside `#admin/qa`. |
| UAT Tracking & Pilot Management (`#admin/qa`) | **Working (Planning Mode)** | 8 structured UAT scenarios across Employee, Content Manager, Admin; pilot configuration (zero real employees invited); sample KPI & pre/post assessment cards clearly labeled as demo/sample. |
| Server-Side Cloud Functions (`functions/`) | **Scaffolded / Not Deployed** | Code present and isolated from root `tsconfig.json`. Requires Firebase Blaze plan and manual deployment. |
| Live Multi-User Load Testing | **Not Tested** | Only an analytical Firestore capacity model is provided below. |

---

## 3. Prioritized Defect Log

| ID | Severity | Area | Summary | Status |
| --- | --- | --- | --- | --- |
| **DEF-001** | High | Games & Content Governance | `getGameEligibleQuestions()` did not verify that `relatedProductId` belonged to a `Published` product, allowing questions of archived/draft products to enter games. | **Fixed** (optional `publishedProductIds` added in `src/utils/adminLogic.ts`, wired across all 5 call sites in `src/App.tsx`, regression test added in `src/utils/adminLogic.test.ts`). |
| **DEF-002** | High | Demo vs Production Isolation | In `production` mode, `src/App.tsx` only updated content state when Firestore snapshots returned `length > 0`, risking stale Demo data appearing in an empty Production database. | **Fixed** (clears stale Demo arrays on entering Production, removes `length > 0` guards, restores Demo store only when explicitly switching back to Demo). |
| **DEF-003** | High | Media Uploads (Storage) | `AdminProductDrawer` and `AdminLearningDrawer` encoded uploads as base64 Data URLs instead of Firebase Storage. | **Fixed** (both drawers upload via `uploadAssetToStorage` in `production` mode when authenticated; Demo mode keeps local preview under 1.2 MB). Live upload verification requires external `storage.rules` deployment. |
| **DEF-004** | Medium | Demo Data Integrity | `repository.ts` `resetUserProgress()` performed a shallow clone. | **Fixed** (switched to deep clone via JSON serialization). |
| **DEF-005** | Medium | Scalability (~24,000 employees) | Lists and logs lack cursor pagination (`startAfter`); leaderboards require precomputed snapshot docs; Cloud Functions require Blaze plan. | **Requires External Setup** |
| **DEF-006** | Low | Auth & Emulator Testing | Email/Password provider enablement in Firebase Console and live `@firebase/rules-unit-testing` Emulator execution are not yet performed. | **Requires External Setup** |

---

## 4. Verification Results

### 4.1 Automated Unit & Static Policy Tests
- Command: `npx tsx --test src/utils/*.test.ts firestore.rules.test.ts`
- Result: **60 / 60 passed (0 failed, 0 skipped)**
  - Covers: RBAC matrix, workflow status transitions, all 5 question types, **DEF-001** archived-product question exclusion, game grading & idempotency, SoliCoin append-only ledger & duplicate `referenceId` blocking, spaced repetition intervals, Firebase ID/upload validators, **Phase 9** feedback validation, UAT summaries, pilot KPIs, learning gain bounds, analytical scale model, and static security rules invariants (including `feedbackReports`, `pilotConfigs`, `uatScenarios`).

### 4.2 Security Rules Lint & Static Source Check
- Rules ESLint: `npx eslint -c eslint.rules.config.mjs firestore.rules storage.rules` → **Exit 0 (0 errors, 0 warnings)**.
- Rules Deployment: `fax.DeployRules` succeeded after appending hardened rules for `/feedbackReports/{reportId}`, `/pilotConfigs/{pilotId}`, and `/uatScenarios/{scenarioId}` (global default-deny, owner create with `status == 'open'`, no client delete, admin-only pilot configs, cross-user PII isolation).
- Static Security Grep (`dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `firebase-admin`, `AIzaSy`, `BEGIN PRIVATE KEY`, `serviceAccount` in `src/`): **CLEAN**.
- **Note:** This is **not** a formal security certification. Live Firebase Emulator rule tests (`@firebase/rules-unit-testing`) and `storage.rules` console deployment are still required before inviting real employees.

### 4.3 Build & Type Check
- Verified via `compile_applet` and `lint_applet` (`tsc --noEmit`) — results recorded in turn verification.

### 4.4 Multi-Viewport Browser Verification
- Executed via Playwright CLI across desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`) inspecting `#home`, `#admin/qa` (all sub-tabs), Feedback modal submission → Admin triage reflection, RTL layout, horizontal overflow, and console errors.

---

## 5. Analytical Capacity & Scalability Model (NOT a Live Load Test)

Assumptions for **24,000 registered employees** during a 2-hour daily peak window: ~4 Firestore reads/min and ~0.8 writes/min per concurrent active user (assuming cached catalogs and precomputed leaderboard snapshots).

| Concurrent Active Users | Est. Reads / Min | Est. Writes / Min | Daily Peak Reads (2h) | Daily Peak Writes (2h) | Risk Tier | Mitigation Needed |
| ---: | ---: | ---: | ---: | ---: | --- | --- |
| 100 | 400 | 80 | 48,000 | 9,600 | Low | Standard Firestore with `limit()` |
| 500 | 2,000 | 400 | 240,000 | 48,000 | Low | Standard Firestore with `limit()` |
| 1,000 | 4,000 | 800 | 480,000 | 96,000 | Moderate | Deploy composite indexes (`firestore.indexes.json`), avoid unfiltered listeners |
| 2,500 | 10,000 | 2,000 | 1,200,000 | 240,000 | High | Add cursor pagination (`startAfter`), precomputed leaderboard snapshots, CDN-cached static catalog, auto-scaling Cloud Functions |

---

## 6. UAT Scenarios & Sample Learning Assessment Summary
- **Structured UAT Scenarios (8 total in `#admin/qa`):**
  - Employee (`UAT-EMP-01..03`): Product browsing, game/idempotency, RBAC privacy check → `pass` (demo/static checks).
  - Content Manager (`UAT-CM-01`): Draft & review workflow → `pass`.
  - Content Manager (`UAT-CM-02`): Live Firebase Storage upload → `blocked` (awaits `storage.rules` console deployment & live auth test).
  - Admin (`UAT-ADM-01`): Approve, publish, archive product excludes questions (`DEF-001`) → `pass`.
  - Admin (`UAT-ADM-02`): Migration dry run → `pass`.
  - Admin (`UAT-ADM-03`): Live load test (500–2,500 concurrent users) → `not_tested`.
- **Sample Pre/Post Learning Assessment Rows (DEMO/SAMPLE DATA ONLY — NOT real employee results):**
  - 3 sample rows showing modeled average gain from `52%` → `85%` (`+33` percentage points). Real learning effectiveness can only be measured during an approved pilot with real employees.

---

## 7. Backup & Recovery Runbook

> **Safety reminder:** Never run destructive restore or wipe commands against Production. Test restores strictly in a separate staging project.

### 7.1 Backup Scope & Schedule
- **Cloud Firestore (`ai-studio-82f85183-b3aa-440a-8d31-6e21a74c5feb`):**
  - Enable scheduled managed exports (daily incremental/full export to a dedicated GCS backup bucket with regional redundancy and 30-day retention policy).
  - Example command (operator-run from authorized CI/Admin shell):
    `gcloud firestore export gs://<BACKUP_BUCKET>/bargonj-firestore/$(date +%F) --database=ai-studio-82f85183-b3aa-440a-8d31-6e21a74c5feb --project=even-mantis-r3x0l`
  - Enable Point-in-Time Recovery (PITR) in Firebase/GCP Console if billing/edition allows.
- **Firebase Storage (`even-mantis-r3x0l.firebasestorage.app`):**
  - Enable Object Versioning on the bucket to guard against accidental overwrite/deletion.
  - Configure scheduled bucket sync (`gcloud storage rsync`) to a separate coldline backup bucket.
- **Configuration & Rules (Git-backed):**
  - `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase-blueprint.json`, and `functions/` are version-controlled in source control.

### 7.2 Restore Procedure (Staging First)
1. Confirm incident scope, timestamp of last known-good backup, and freeze non-emergency writes if needed.
2. Restore the selected export into a **non-production staging database** first using `gcloud firestore import` with an explicit `--database=<STAGING_DB_ID>`.
3. Verify document counts for `products`, `questions`, `learningMaterials`, `users`, `coinTransactions`, and `feedbackReports`.
4. Spot-check sample user wallet balances against append-only `coinTransactions` and verify `Published` status filtering.
5. Only after sign-off from Technical Owner + Content Owner, perform controlled recovery in production and re-deploy verified security rules.

### 7.3 Responsibilities
- **Platform / DevOps Owner:** Scheduled exports, bucket versioning, IAM least-privilege backup access, PITR, alerting.
- **Application / Technical Lead:** Staging restore validation, index/rules parity, Cloud Functions deployment.
- **Content / QA Lead:** Content integrity spot-checks post-restore (published products, questions, explanations).
- **Security / Compliance Owner:** Access review, retention compliance, audit log verification.

### 7.4 Quarterly Recovery Testing Checklist
- [ ] Export completed within last 24 hours without errors.
- [ ] Restored export into isolated staging DB and verified record counts.
- [ ] Reconciled 5 sample user balances from `coinTransactions`.
- [ ] Confirmed Storage Object Versioning recovers a deleted test object in staging.
- [ ] Confirmed `feedbackReports` and `activityLogs` remain readable only by authorized roles.
- [ ] Logged actual RTO (Recovery Time Objective) and RPO (Recovery Point Objective).

---

## 8. Final Readiness Classification & Pilot Recommendation

| Evaluation Area | Classification | Rationale |
| --- | --- | --- |
| Core Employee Flows (Catalog, Games, Learning, Profile) | **Passed** | All 60 unit/policy tests pass; responsive UI verified on desktop, tablet, and mobile. |
| Content Governance & Archive Exclusion (`DEF-001`) | **Passed** | Fix verified with regression test across all 5 game/duel question pool sites. |
| Demo vs Production Data Isolation (`DEF-002`) | **Passed** | Stale Demo data is cleared on Production mode switch; empty Firestore collections are reflected truthfully. |
| Firestore Security Rules (Static Policy & Deploy) | **Passed with limitations** | ESLint clean, static policy tests pass, deployed via `fax.DeployRules`; live Emulator unit tests pending. |
| Firebase Storage Rules & Live Uploads (`DEF-003`) | **Requires External Configuration** | Both product and learning drawers are wired; `storage.rules` must be deployed and verified with a real authenticated session. |
| Auth Providers & Server-Side Cloud Functions | **Requires External Configuration** | Enable Email/Password provider in Firebase Console; deploy `functions/` on Blaze plan before enabling real rewards/coins. |
| Feedback, UAT & Pilot Dashboard | **Passed** | In-app reporting, triage workflow, UAT tracking, and planning-mode pilot controls work cleanly with Demo/Production separation. |
| Load & Concurrency Testing (100–2,500 concurrent) | **Not Tested** | Only analytical estimates exist; run staging load test before scaling past a small pilot. |

### Recommendation
**Ready for a limited, controlled internal pilot *after* external configuration prerequisites are completed:**
1. Enable Email/Password (or organizational SSO) in Firebase Console.
2. Deploy `storage.rules` and `firestore.indexes.json` and test one live authenticated image upload.
3. Run `@firebase/rules-unit-testing` against the local Firestore Emulator.
4. Upgrade to Blaze plan and deploy `functions/` before awarding real-world redeemable SoliCoins.
5. Configure daily Firestore exports and Storage Object Versioning per Section 7.
6. Begin with a small cohort (e.g., 20–50 employees) before considering wider rollout toward 24,000 employees.
