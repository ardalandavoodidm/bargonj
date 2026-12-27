# BARGONJ (بارگُنج) — Employee Product Knowledge Platform (Phases 1–8)

BARGONJ is a Persian RTL educational platform for **SOLICO Group** combining a product library, content management admin panel, educational games, personalized spaced-repetition learning, SoliCoin gamification, social competitions/duels/leagues/campaigns, and enterprise production readiness.

> **Enterprise VPS Architecture (Phase 1 of 8)**: Standalone **NestJS + PostgreSQL (Prisma ORM) + Redis (BullMQ) + Swagger + Docker Compose** backend scaffolding, non-destructive Firebase→PostgreSQL migration script, shared API contracts, and `App.tsx` refactoring are documented in [`docs/ARCHITECTURE_PHASE1.md`](./docs/ARCHITECTURE_PHASE1.md). Preview mode in AI Studio stays compatible on `demo_local` because PostgreSQL/Redis daemons cannot run inside the preview container.

## What Is Implemented vs. Requires Manual Console Setup

### Implemented & Verified in This Repository
- **Phases 1–7 Preserved**: All dashboard, product library, CMS/admin panel, 5-type game engine, smart review, SoliCoin wallet/XP/badges/missions/rewards, and competitions/duels/leagues/campaigns flows remain fully functional in isolated **Demo Mode** (`localStorage`).
- **Modular Firebase Service Layer (`src/services/firebase/`)**:
  - `firebaseClient.ts` (reads `firebase-applet-config.json` automatically; supports `VITE_FIREBASE_*` overrides for external hosting; explicitly targets `firestoreDatabaseId`)
  - `authService.ts` (Google Sign-In via popup, Email/Password & password reset handlers, strict RBAC profile sync)
  - `firestoreService.ts` (bounded `limit()` real-time subscriptions, content governance queries, immutable version history, live admin reports, role management)
  - `storageService.ts` (MIME type & file size validation for `products/`, `learning-materials/`, `videos/`, `avatars/`, `campaigns/`, `achievements/`)
  - `migrationService.ts` (dry-run validation, explicit confirmation gate, duplicate skip by default, `isDemoContent: true` tagging, immutable `migrationReports`)
  - `firestoreErrors.ts` (structured error taxonomy and Persian error messages)
- **Explicit Demo vs. Production Mode Isolation (`src/context/FirebaseContext.tsx`)**:
  - Production mode never silently falls back to Demo Mode on connection or permission errors.
  - React `FirebaseErrorBoundary` wraps the root app.
- **Hardened Security Rules & Schema**:
  - `firebase-blueprint.json` (all 26+ collections documented)
  - `firestore.rules` (default-deny first, PII split under `/users/{uid}/private/info`, role self-escalation blocked, drafts hidden from employees, append-only ledger/versions/audit logs — linted with `@firebase/eslint-plugin-security-rules` and deployed via AI Studio)
  - `storage.rules` (MIME + size + RBAC enforced for all 6 asset folders)
  - `firestore.indexes.json` (composite indexes for published content, ledgers, notifications, logs, duels, competitions)
  - `security_spec.md` (role matrix and "Dirty Dozen" threat scenarios)
- **Standalone Cloud Functions Scaffold (`functions/`)**:
  - Server-authoritative game grading, idempotent SoliCoin/XP awards, reward redemption transaction, and admin role assignment — kept isolated from the Starter Tier web app so no privileged Admin SDK credentials enter client code.
- **Automated Tests**:
  - Pure unit tests (`src/utils/*.test.ts`) + offline rules policy tests (`firestore.rules.test.ts`).

### Requires Manual Setup / External Upgrade
1. **Email/Password Authentication**: Google Sign-In is configured by default. To enable Email/Password login and password reset emails, open **Firebase Console → Authentication → Sign-in method → Email/Password** and enable it.
2. **Firebase Storage Rules Deployment**: Deploy `storage.rules` via Firebase CLI after enabling Storage in the console:
   ```bash
   firebase deploy --only storage
   ```
3. **Firestore Composite Indexes**: Deploy `firestore.indexes.json` so filtered queries execute smoothly:
   ```bash
   firebase deploy --only firestore:indexes
   ```
4. **Cloud Functions (Blaze Plan Required)**: To move game grading, SoliCoin minting, reward redemptions, and competition payouts 100% server-side, upgrade the project to Blaze and deploy `functions/`:
   ```bash
   cd functions && npm install && npm run build && firebase deploy --only functions
   ```
5. **Live Firestore Rules Emulator Tests**: Run `@firebase/rules-unit-testing` locally with Java + Firebase CLI:
   ```bash
   firebase emulators:exec --only firestore "npx tsx --test firestore.rules.test.ts"
   ```

## Environment Variables (External Deployments)
Copy `.env.example` to `.env.local` and fill in your Firebase Web App values (**never** commit secrets, service account keys, or private tokens):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_FIRESTORE_DATABASE_ID`
- `VITE_FIREBASE_MEASUREMENT_ID` (optional)

## Initial Admin Setup
1. Sign in once using Google Sign-In with the verified bootstrap administrator email configured in `firestore.rules`.
2. In **Admin Panel → فایربیس و مهاجرت (`#admin/firebase`)**, switch to **Live (Production)** mode to inspect live Firestore counts and manage organizational user roles.
3. For additional administrators, assign `admin` role in `/users/{uid}` and create `/admins/{uid}` via the Admin panel or the `setOrganizationalUserRole` Cloud Function.

## Safe Demo → Firestore Migration
1. Open **Admin Panel → فایربیس و مهاجرت**.
2. Click **Dry Run (پیش‌بررسی)** to validate every demo product, question, and learning material without writing to Firestore.
3. Check the explicit confirmation box and click **اجرای انتقال به Firestore**.
4. Existing documents are skipped unless overwrite is explicitly checked; all imported records are tagged with `isDemoContent: true`.
5. An immutable audit record is saved under `/migrationReports/{id}`.

## Local Commands
- Development: `npm run dev`
- Type-check / Lint: `npm run lint`
- Production build: `npm run build`
- Lint Firestore & Storage rules: `npx eslint -c eslint.rules.config.mjs firestore.rules storage.rules`
- Run unit + rules policy tests:
  ```bash
  npx tsx --test src/utils/*.test.ts firestore.rules.test.ts
  ```

## Backup, Recovery & Troubleshooting
- **Backups**: Enable scheduled Firestore managed exports to a dedicated Cloud Storage bucket from Google Cloud Console once in production.
- **Permission Denied (`permission-denied`)**: Ensure the signed-in account has the expected role doc in `/users/{uid}` (or `/admins/{uid}` for admins) and that employee queries include `where('contentStatus', '==', 'Published')`.
- **Missing Index (`failed-precondition`)**: Deploy `firestore.indexes.json` or follow the direct index-creation link printed in the browser console.
- **Auth Popup Blocked**: Allow popups for the hosting domain in browser settings.
- **Before Broad Rollout**: Review and harden `firestore.rules` and `storage.rules` for your organization's specific domain restrictions (e.g., corporate Google Workspace `hd` claim) and enable Firebase App Check.
