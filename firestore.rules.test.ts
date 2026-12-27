import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

/**
 * Static Security Rules Policy Suite (runs offline with node:test).
 * Verifies that firestore.rules and storage.rules uphold all Phase 8 invariants
 * and "Dirty Dozen" protections.
 *
 * For live Firestore Emulator testing with @firebase/rules-unit-testing, see README.md.
 */

const firestoreRules = readFileSync(resolve('firestore.rules'), 'utf8');
const storageRules = readFileSync(resolve('storage.rules'), 'utf8');

test('firestore.rules starts with explicit global default-deny', () => {
  assert.match(firestoreRules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('firestore.rules never contains permissive open-write rules', () => {
  assert.doesNotMatch(firestoreRules, /allow\s+(read,\s*)?write\s*:\s*if\s*true/);
  assert.doesNotMatch(firestoreRules, /allow\s+create\s*:\s*if\s*true/);
  assert.doesNotMatch(firestoreRules, /allow\s+update\s*:\s*if\s*true/);
  assert.doesNotMatch(firestoreRules, /allow\s+delete\s*:\s*if\s*true/);
});

test('firestore.rules isolates user PII and blocks self-escalation to admin', () => {
  assert.match(firestoreRules, /match \/private\/\{docId\}/);
  assert.match(firestoreRules, /request\.resource\.data\.role == 'employee'/);
  assert.match(firestoreRules, /request\.resource\.data\.role == resource\.data\.role/);
  assert.match(firestoreRules, /match \/admins\/\{adminId\}/);
  assert.match(firestoreRules, /email_verified == true/);
});

test('firestore.rules protects content drafts and enforces admin approval/publish', () => {
  assert.match(firestoreRules, /resource\.data\.contentStatus == 'Published' \|\| isContentManager\(\)/);
  assert.match(firestoreRules, /isContentManagerEditableStatus\(request\.resource\.data\.contentStatus\)/);
  assert.match(firestoreRules, /return val in \['Draft', 'Pending Review'\];/);
});

test('firestore.rules keeps financial ledger, audit logs, and version history append-only', () => {
  const txBlock = firestoreRules.slice(firestoreRules.indexOf('match /coinTransactions/'));
  assert.match(txBlock, /allow update, delete: if false;/);
  assert.match(txBlock, /request\.resource\.data\.amount > 0/);

  const versionBlock = firestoreRules.slice(firestoreRules.indexOf('match /contentVersions/'));
  assert.match(versionBlock, /allow update, delete: if false;/);

  const logBlock = firestoreRules.slice(firestoreRules.indexOf('match /activityLogs/'));
  assert.match(logBlock, /allow update, delete: if false;/);
});

test('storage.rules enforces default-deny, MIME types, and size limits', () => {
  assert.match(storageRules, /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(storageRules, /image\/\(jpeg\|png\|webp\|gif\)/);
  assert.match(storageRules, /video\/\(mp4\|webm\)/);
  assert.match(storageRules, /maxSizeMb\(5\)/);
  assert.match(storageRules, /maxSizeMb\(2\)/);
  assert.match(storageRules, /maxSizeMb\(50\)/);
});

test('firestore.rules secures Phase 9 feedbackReports, pilotConfigs, and uatScenarios', () => {
  const feedbackBlock = firestoreRules.slice(firestoreRules.indexOf('match /feedbackReports/'));
  assert.match(feedbackBlock, /resource\.data\.reporterUid == request\.auth\.uid \|\| isAdmin\(\)/);
  assert.match(feedbackBlock, /request\.resource\.data\.status == 'open'/);
  assert.match(feedbackBlock, /allow delete: if false;/);

  const pilotBlock = firestoreRules.slice(firestoreRules.indexOf('match /pilotConfigs/'));
  assert.match(pilotBlock, /allow get, list: if isAdmin\(\);/);
  assert.match(pilotBlock, /allow delete: if false;/);

  const uatBlock = firestoreRules.slice(firestoreRules.indexOf('match /uatScenarios/'));
  assert.match(uatBlock, /allow get, list: if isContentManager\(\);/);
  assert.match(uatBlock, /allow delete: if false;/);
});

test('firestore.rules secures Phase 10 pilotParticipants, pilotAssessments, pilotSurveys, and pilotDecisions', () => {
  const partBlock = firestoreRules.slice(
    firestoreRules.indexOf('match /pilotParticipants/'),
    firestoreRules.indexOf('match /pilotAssessments/')
  );
  assert.match(partBlock, /allow get, list: if isAdmin\(\);/);
  assert.match(partBlock, /request\.resource\.data\.isSynthetic == false/);
  assert.match(partBlock, /allow delete: if false;/);

  const asmtBlock = firestoreRules.slice(
    firestoreRules.indexOf('match /pilotAssessments/'),
    firestoreRules.indexOf('match /pilotSurveys/')
  );
  assert.match(asmtBlock, /request\.resource\.data\.participantId == request\.auth\.uid/);
  assert.match(asmtBlock, /request\.resource\.data\.phase in \['baseline', 'post', 'retention'\]/);
  assert.match(asmtBlock, /allow update, delete: if false;/);

  const surveyBlock = firestoreRules.slice(
    firestoreRules.indexOf('match /pilotSurveys/'),
    firestoreRules.indexOf('match /pilotDecisions/')
  );
  assert.match(surveyBlock, /allow get, list: if isAdmin\(\);/);
  assert.match(surveyBlock, /\(!request\.resource\.data\.isAnonymous \|\| !\('participantId' in request\.resource\.data\)\)/);
  assert.match(surveyBlock, /allow update, delete: if false;/);

  const decisionBlock = firestoreRules.slice(firestoreRules.indexOf('match /pilotDecisions/'));
  assert.match(decisionBlock, /allow get, list: if isAdmin\(\);/);
  assert.match(decisionBlock, /request\.resource\.data\.explicitlyConfirmed == true/);
  assert.match(decisionBlock, /allow update, delete: if false;/);
});
