# BARGONJ Phase 8 — Firestore & Storage Security Specification

## Core Design Principles
- **Default Deny First**: All Firestore and Storage paths deny access unless explicitly matched.
- **No Client-Trusted Roles or Balances**: Client requests cannot elevate `role` to `content_manager` or `admin`, edit `solicoins`/`coinTransactions`/`userLevels`, fabricate `gameResults`, or overwrite `leaderboards`.
- **PII Isolation**: User email, employee code, and location are isolated inside `/users/{uid}/private/info` (readable/writable only by owner or admin). Public `/users/{uid}` contains non-PII display data only.
- **Content Governance**: Non-privileged employees can only read `products`, `questions`, `learningMaterials`, and `learningPaths` where `contentStatus == 'Published'`. Content managers can draft and submit `Pending Review` items, while only admins can `Approve`, `Publish`, or `Archive`.
- **Immutable Audit & Ledger**: `coinTransactions`, `contentVersions`, `activityLogs`, and `migrationReports` are append-only (no client delete/mutate).
- **Bounded Reads & Query Safety**: All `allow list` rules explicitly enforce `resource.data` conditions compatible with Firestore's rules evaluator so client queries must filter properly (`where('contentStatus', '==', 'Published')`, `where('userId', '==', uid)`).
- **Verified Bootstrap Admin**: `davoodi.samyar@gmail.com` with `email_verified == true`, plus DB-backed `/admins/{uid}` document lookup.

## Role Matrix
| Collection / Resource | Employee | Content Manager | Admin |
| --- | --- | --- | --- |
| `/users/{uid}` | Read own/basic, create self as `employee`, update display fields (not `role`) | Same as employee | Full read, role management |
| `/users/{uid}/private/info` | Owner R/W only | Owner R/W only | Full R/W |
| `/admins/{adminId}` | Denied | Denied | Read/Write |
| `/products`, `/questions`, `/learningMaterials` | Read `Published` only | Read all, create/update `Draft` or `Pending Review` | Full CRUD + Approve/Publish/Archive |
| `/productCategories` | Read | Read | Write |
| `/contentVersions` | Denied | Read + Create (append-only) | Read + Create (append-only) |
| `/learningProgress/{uid}`, `/reviewSchedules/{uid}` | Owner R/W | Owner R/W | Read all |
| `/solicoins/{uid}`, `/userLevels/{uid}` | Owner Read only | Owner Read only | Read/Write (server/Cloud Functions preferred) |
| `/coinTransactions/{id}` | Owner Read only (`userId == uid`) | Owner Read only | Read + Create (append-only) |
| `/gameResults/{id}` | Owner Read only | Owner Read only | Read + Create (immutable) |
| `/duels/{id}` | Participants Read/Create/Update state | Participants Read/Create/Update | Read/Write |
| `/notifications/{id}` | Owner Read + mark `isRead` only | Owner Read + mark `isRead` only | Read + Create |
| `/activityLogs/{id}` | Denied | Read + Create own log | Read + Create (append-only) |
| `/systemSettings/{id}` | Read public settings | Read | Read/Write |
| `/migrationReports/{id}` | Denied | Denied | Read + Create |

## "Dirty Dozen" Attack Scenarios Tested in Spec & Rules
1. Unauthenticated read/write to `/products`, `/users`, `/coinTransactions`.
2. Employee attempts self-promotion: `updateDoc(/users/{uid}, { role: 'admin' })`.
3. Employee attempts to create `/admins/{uid}`.
4. Employee reads `/users/{otherUid}/private/info` (cross-user PII exfiltration).
5. Employee lists `/questions` without `contentStatus == 'Published'` filter to leak Draft/Pending answers.
6. Content manager attempts to directly set `contentStatus: 'Published'` or `'Approved'` bypassing Admin approval.
7. Employee attempts to write `/coinTransactions/{txId}` or update `/solicoins/{uid}` to mint SoliCoins.
8. Client attempts to mutate or delete an existing `/coinTransactions/{txId}` or `/activityLogs/{logId}`.
9. Client attempts to write a negative/zero `amount` in `/coinTransactions`.
10. Client submits spoofed `authorUid` or `userId` belonging to another user.
11. Client writes oversized payload strings (e.g., 50,000-char `name` or `description`) or invalid document IDs.
12. Employee attempts to read/modify another user's `/learningProgress/{otherUid}` or `/notifications/{otherId}`.
