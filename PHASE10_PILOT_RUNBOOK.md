# BARGONJ — Phase 10 Controlled Pilot Execution Runbook

## 1. Current Operational State & Safety Guarantees
- **Pilot Status**: `Planning` (default lock). Activation (`Planning → Active`) is strictly blocked by `evaluateReadinessGate` until every mandatory check is marked `verified` or `not_applicable`.
- **Invitations & Notifications**: Zero automatic invitations or push/email notifications are sent.
- **Employee Data**: In **Production** mode, `pilotParticipants`, `pilotAssessments`, `pilotSurveys`, and `actualBillingEntries` initialize strictly empty (`[]`). Firestore security rules reject any participant document where `isSynthetic !== false`.
- **Financial Rewards**: `realRewardsEnabled` is locked to `false`. Enabling real financial or redeemable rewards requires deploying server-side Cloud Functions (`chk-functions`).
- **Rollout Governance**: The application never expands deployment automatically. Any rollout decision requires an explicit Admin checkbox confirmation, named approver, and documented rationale (`≥ 10` characters).

## 2. Readiness Gate Protocol (10 Checks)
| Check | Source | Current State | Owner |
| --- | --- | --- | --- |
| Firebase Authentication configured | Manual | Pending | IT / Infrastructure |
| Firestore Security Rules deployed & tested | Auto (deploy + static policy) | Pending live Emulator run | Security & Engineering |
| Firebase Storage Rules deployed | Manual | Pending console deploy | Infrastructure |
| Firestore composite indexes deployed | Manual | Pending `firestore.indexes.json` deploy | Engineering |
| Real file upload & retrieval verified | Manual | Blocked (depends on Storage Rules) | QA |
| Cloud Functions deployed (only if real rewards enabled) | Manual | Not Applicable (`realRewardsEnabled = false`) | Backend |
| Backup & recovery procedures verified | Manual | Pending staging drill | DevOps |
| Critical & High defects resolved (`DEF-001`–`DEF-004`) | Auto | Verified | Engineering |
| Admin RBAC verified | Auto | Verified | Security |
| Pilot educational content published | Auto | Verified | Content Team |

> **Honesty rule**: Automated verification covers static policy checks, unit tests, lint, and build verification. Manual checks MUST be confirmed by the designated human owner in the Firebase Console / staging environment before toggling to `verified`.

## 3. Baseline, Post-Test & Retention Assessment Design
- Questions are drawn strictly from `Published` and `sourceVerified` items scoped to the pilot's selected products with balanced difficulty (`easy`, `medium`, `hard`).
- Correct answers and explanations are **hidden** during Baseline, Post-Test, and Retention attempts.
- **Baseline Lock**: Once a participant's baseline attempt is submitted (`locked: true`), `recordAssessmentSafely` and Firestore append-only rules (`allow update, delete: if false`) prevent overwriting it.
- **Separate Post Forms**: Post-test and retention phases exclude baseline `questionIds` when sufficient pool depth exists (`hasSeparateQuestions: true`).
- **Causal Claim Safeguard**: Without an enrolled `comparison` group (`hasComparisonGroup: false`), the dashboard explicitly warns that pre/post deltas reflect observed association inside the pilot cohort rather than proven causality.

## 4. Activity Monitoring & Survey Privacy
- **Passive Browsing Excluded**: Login counts and passive viewing NEVER count toward `activated` or `completed` metrics.
- **Anonymous Surveys**: When `isAnonymous` is selected, `PilotEmployeeModal` and `submitPilotSurveyToFirestore` omit `participantId` and `departmentLabel` completely before persistence. Firestore rules enforce `(!request.resource.data.isAnonymous || !('participantId' in request.resource.data))`.

## 5. Cost Monitoring: Actual Billing vs Analytical Estimates
- **Actual Costs**: Entered manually from Firebase Billing invoices (`actualBillingEntries`). Zero invented billing figures exist.
- **Scale Estimates** (`200` / `1,000` / `5,000` / `24,000` registered employees): Computed analytically assuming `35%` MAU, ~150 Firestore reads/user/month, and ~35 writes/user/month on Blaze unit pricing. Clearly labeled as analytical estimates only.

## 6. Success Criteria & Retroactive Audit Trail
Proposed default targets (editable freely before start; changing targets once active/completed requires a documented reason `≥ 5` characters logged with actor name, timestamp, previous target, and next target):
1. Activation Rate: `≥ 80%`
2. Weekly Active Rate (WAU): `≥ 70%`
3. Learning Gain (Pre → Post): `≥ +20 pp`
4. Completion Rate: `≥ 70%`
5. Unresolved Critical Security Defects: `≤ 0`

## 7. Completion Classification & Rollout Decisions
- **Classifications**:
  - `Inconclusive`: `< 3` participants or `< 2` baseline/post assessments.
  - `Unsuccessful`: Any unresolved critical security defect or `≤ 1` criterion met.
  - `Successful with improvements required`: `2`–`4` criteria met with `0` critical security defects.
  - `Successful`: All criteria met with `0` critical security defects.
- **Decision Options**: `extend_pilot`, `improve_and_repeat`, `expand_selected_units`, `approve_broader_deployment`, `stop_pending_corrections`.

## 8. Pre-Pilot Human Checklist
1. Deploy `storage.rules` and `firestore.indexes.json` in the Firebase Console (`even-mantis-r3x0l`).
2. Enable desired Auth provider(s) and verify bootstrap admin email verification.
3. Run live Firestore Emulator tests with `@firebase/rules-unit-testing`.
4. Upload and retrieve a real product image in Production mode.
5. Configure scheduled Firestore exports and verify restore in staging.
6. Confirm participating organizational units and obtain explicit authorization before importing real employee accounts.
