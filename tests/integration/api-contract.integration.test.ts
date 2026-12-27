import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SERVER_SCORING_RULES_V1,
  buildQuestionSnapshotFromRecord,
  canRedeemRewardItem,
  evaluateServerAnswer,
  reconcileWalletLedger,
  sanitizeQuestionForClient,
  validateAnswerSubmissionContext,
} from '../../backend/src/common/games/game-engine.utils.js';
import {
  determineMasteryLevel,
  determineDuelWinner,
  rankParticipantsWithTieBreak,
  shouldDeliverNotificationChannel,
  validateDuelCreation,
  validateInternalWebhookUrl,
} from '../../backend/src/common/phase5/learning-social.utils.js';
import {
  computeServerPilotAssessmentScore,
  evaluatePilotReadinessGate,
  sanitizeAnonymousSurveyPayload,
  validatePilotRolloutDecision,
} from '../../backend/src/common/qa/qa-pilot.utils.js';
import { canAssignTargetRole, isWithinOrgScope } from '../../backend/src/common/rbac/rbac.constants.js';
import { detectFileSignature, isValidStorageKey } from '../../backend/src/common/storage/file-security.utils.js';
import { buildSafeCsvBuffer } from '../../backend/src/common/transfer/csv-transfer.utils.js';

test('integration: end-to-end game answer sanitization, grading, idempotency, and ledger reconciliation', () => {
  const snapshot = buildQuestionSnapshotFromRecord({
    id: 'q-100',
    versionNumber: 2,
    productId: 'p-1',
    questionType: 'multiple_choice',
    difficulty: 'medium',
    prompt: 'کدام ویژگی صحیح است؟',
    explanation: 'توضیح علمی محصول',
    contentSource: 'سند رسمی محصول',
    sourceVerified: true,
    contentStatus: 'Published',
    payload: {
      options: [
        { id: 'a', text: 'گزینه الف' },
        { id: 'b', text: 'گزینه ب' },
      ],
      correctAnswer: 'b',
    },
  });

  // Client never receives answer key or explanation before submitting
  const sanitized = sanitizeQuestionForClient(snapshot);
  assert.equal('correctAnswer' in sanitized, false);
  assert.equal('explanation' in sanitized, false);

  const now = new Date('2026-12-27T10:00:10Z');
  const firstCtx = validateAnswerSubmissionContext({
    sessionOwnerId: 'u1',
    actorUserId: 'u1',
    sessionStatus: 'IN_PROGRESS',
    sessionExpiresAt: new Date('2026-12-27T10:30:00Z'),
    now,
    questionBelongsToSession: true,
    expectedQuestionVersion: 2,
    actualQuestionVersion: 2,
    alreadyAnswered: false,
    matchingIdempotencyKey: true,
  });
  assert.equal(firstCtx.ok, true);

  // Duplicate retry with identical idempotency key replays safely without double credit
  const retryCtx = validateAnswerSubmissionContext({
    sessionOwnerId: 'u1',
    actorUserId: 'u1',
    sessionStatus: 'IN_PROGRESS',
    sessionExpiresAt: new Date('2026-12-27T10:30:00Z'),
    now,
    questionBelongsToSession: true,
    expectedQuestionVersion: 2,
    actualQuestionVersion: 2,
    alreadyAnswered: true,
    matchingIdempotencyKey: true,
  });
  assert.equal(retryCtx.ok, true);
  assert.equal(retryCtx.replayExisting, true);

  // Cross-user IDOR attempt blocked
  const idorCtx = validateAnswerSubmissionContext({
    sessionOwnerId: 'u1',
    actorUserId: 'u2',
    sessionStatus: 'IN_PROGRESS',
    sessionExpiresAt: new Date('2026-12-27T10:30:00Z'),
    now,
    questionBelongsToSession: true,
    expectedQuestionVersion: 2,
    actualQuestionVersion: 2,
    alreadyAnswered: false,
    matchingIdempotencyKey: false,
  });
  assert.equal(idorCtx.ok, false);

  const graded = evaluateServerAnswer({
    snapshot,
    answer: { selectedOptionId: 'b' },
    servedAt: new Date('2026-12-27T10:00:00Z'),
    submittedAt: now,
    timeLimitSeconds: 25,
    rules: DEFAULT_SERVER_SCORING_RULES_V1,
  });
  assert.equal(graded.isCorrect, true);

  // Ledger reconciliation rejects double-spend or duplicate ref
  const rec = reconcileWalletLedger({
    storedCoinBalance: 50,
    storedXpTotal: 60,
    coinTransactions: [
      { amount: 80, referenceId: 'game:s1:reward' },
      { amount: -30, referenceId: 'redeem:r1' },
    ],
    xpEvents: [{ amount: 60, referenceId: 'game:s1:xp' }],
  });
  assert.equal(rec.balanced, true);

  // Real reward redemption blocked while disabled
  const blockedReal = canRedeemRewardItem({
    isActive: true,
    isRealReward: true,
    envRealRewardsEnabled: false,
    ruleVersionRealRewardsEnabled: false,
    stockRemaining: 10,
    singleClaim: true,
    alreadyClaimedCount: 0,
    userBalance: 500,
    coinCost: 100,
  });
  assert.equal(blockedReal.allowed, false);
});

test('integration: multi-tenant RBAC, upload safety, CSV export, competition/duel & pilot gates', () => {
  // Prevent privilege escalation & cross-company access
  assert.equal(canAssignTargetRole('org_admin', 'super_admin'), false);
  assert.equal(
    isWithinOrgScope(
      'org_admin',
      { companyId: 'c1' },
      { companyId: 'c2' },
    ),
    false,
  );

  // Reject SVG XSS disguised upload & path traversal
  assert.equal(
    detectFileSignature(Buffer.from('<svg onload=alert(1)></svg>'), 'photo.png').ok,
    false,
  );
  assert.equal(isValidStorageKey('../../etc/passwd'), false);

  // Neutralize formula injection in analytics CSV
  const csv = buildSafeCsvBuffer(['name', 'note'], [{ name: 'Ali', note: '=SUM(A1:A9)' }]).toString('utf8');
  assert.ok(csv.includes("'=SUM(A1:A9)"));

  // Cross-company duel blocked & exact tie resolved fairly
  assert.equal(
    validateDuelCreation({
      challengerId: 'u1',
      opponentId: 'u2',
      challengerCompanyId: 'c1',
      opponentCompanyId: 'c2',
    }).ok,
    false,
  );
  const ranked = rankParticipantsWithTieBreak([
    { userId: 'u1', score: 100, accuracyPercent: 80, totalTimeSeconds: 40, joinedAt: '2026-12-01T00:00:00Z' },
    { userId: 'u2', score: 100, accuracyPercent: 90, totalTimeSeconds: 50, joinedAt: '2026-12-01T00:00:00Z' },
  ]);
  assert.equal(ranked[0].userId, 'u2');
  assert.equal(
    determineDuelWinner({
      challengerId: 'u1',
      opponentId: 'u2',
      challengerScore: 80,
      opponentScore: 80,
      challengerTimeSeconds: 30,
      opponentTimeSeconds: 30,
    }).winnerId,
    null,
  );

  // Mastery strictly separates view vs quiz mastery
  assert.equal(
    determineMasteryLevel({ studied: false, viewCount: 20, questionsAnswered: 0, correctAnswers: 0, attempts: 0 }).isMastered,
    false,
  );

  // SSRF webhook guard & notification quiet hours
  assert.equal(validateInternalWebhookUrl('http://169.254.169.254/latest').ok, false);
  assert.equal(
    shouldDeliverNotificationChannel({
      pref: {
        inAppEnabled: true,
        smsEnabled: true,
        emailEnabled: false,
        disabledCategories: [],
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
      },
      category: 'duel',
      channel: 'sms',
      nowHHMM: '23:15',
    }).deliver,
    false,
  );

  // Pilot Readiness Gate + server-only scoring + anonymous survey PII strip
  const gate = evaluatePilotReadinessGate([
    { checkKey: 'pentest_staging', title: 'تست نفوذ Staging', passed: false },
  ]);
  assert.equal(gate.allowed, false);
  assert.equal(
    validatePilotRolloutDecision({
      decision: 'approve_public_launch',
      rationale: 'تلاش برای انتشار بدون تکمیل تست نفوذ',
      actorRole: 'super_admin',
      readinessPassed: gate.allowed,
      pilotStatus: 'active',
    }).allowed,
    false,
  );
  assert.equal(
    computeServerPilotAssessmentScore({ submittedAnswers: { q1: 'x' }, answerKey: { q1: 'x', q2: 'y' } }).scorePercent,
    50,
  );
  assert.equal('email' in sanitizeAnonymousSurveyPayload({ email: 'a@b.com', nps: 9 }).responses, false);
});
