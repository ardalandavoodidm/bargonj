import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canRedeemRewardItem,
  computeLevelFromXp,
  computeServerStreak,
  computeSessionRewards,
  DEFAULT_SERVER_SCORING_RULES_V1,
  evaluateServerAnswer,
  isQuestionEligibleForGame,
  normalizeBlankAnswer,
  reconcileWalletLedger,
  sanitizeQuestionForClient,
  validateAnswerSubmissionContext,
  validateRedemptionTransition,
  type InternalQuestionSnapshot,
} from './game-engine.utils';

const baseMeta = {
  versionNumber: 2,
  productId: '00000000-0000-4000-8000-000000000099',
  difficulty: 'medium' as const,
  explanation: 'توضیح علمی و رسمی محصول کاله',
  contentSource: 'دفترچه رسمی کنترل کیفیت',
  sourceVerified: true,
  contentStatus: 'Published',
};

test('strictly strips answers, explanations, and matching targets before sending to client', () => {
  const matchingQ: InternalQuestionSnapshot = {
    ...baseMeta,
    id: 'q-match-1',
    questionType: 'matching',
    prompt: 'هر محصول را به دمای نگهداری مرتبط کنید',
    options: [],
    correctAnswer: 'SECRET',
    correctOptionIds: ['a', 'b'],
    matchingPairs: [
      { id: 'p1', prompt: 'ماست', match: '۲ تا ۴ درجه' },
      { id: 'p2', prompt: 'بستنی', match: 'منفی ۱۸ درجه' },
    ],
  };

  const sanitized = sanitizeQuestionForClient(matchingQ, 'seed-1');
  const json = JSON.stringify(sanitized);
  assert.equal('correctAnswer' in sanitized, false);
  assert.equal('correctOptionIds' in sanitized, false);
  assert.equal('explanation' in sanitized, false);
  assert.equal('matchingPairs' in sanitized, false);
  assert.equal(json.includes('SECRET'), false);
  assert.equal(json.includes('توضیح علمی'), false);
  assert.equal(sanitized.matchingPrompts?.length, 2);
  assert.equal(sanitized.matchingChoices?.length, 2);
  assert.equal(sanitized.matchingChoices?.includes('۲ تا ۴ درجه'), true);
  assert.equal(sanitized.matchingChoices?.includes('منفی ۱۸ درجه'), true);
});

test('grades all 5 question types accurately on the server', () => {
  const servedAt = new Date('2026-12-27T10:00:00.000Z');
  const submittedAt = new Date('2026-12-27T10:00:05.000Z');

  // 1. Multiple Choice
  const mc: InternalQuestionSnapshot = {
    ...baseMeta,
    id: 'q-mc',
    questionType: 'multiple_choice',
    prompt: 'ویژگی اصلی ماست یونانی چیست؟',
    options: [
      { id: 'o1', text: 'پروتئین بالا' },
      { id: 'o2', text: 'قند افزوده بالا' },
    ],
    correctAnswer: 'o1',
  };
  const mcOk = evaluateServerAnswer({
    snapshot: mc,
    answer: { selectedOptionId: 'o1' },
    servedAt,
    submittedAt,
    timeLimitSeconds: 25,
  });
  assert.equal(mcOk.isCorrect, true);
  assert.equal(mcOk.basePoints, 100);
  assert.equal(mcOk.speedBonus > 0, true);

  const mcWrong = evaluateServerAnswer({
    snapshot: mc,
    answer: { selectedOptionId: 'o2' },
    servedAt,
    submittedAt,
    timeLimitSeconds: 25,
  });
  assert.equal(mcWrong.isCorrect, false);
  assert.equal(mcWrong.earnedPoints, 0);
  assert.equal(mcWrong.speedBonus, 0);

  // 2. True / False
  const tf: InternalQuestionSnapshot = {
    ...baseMeta,
    id: 'q-tf',
    questionType: 'true_false',
    prompt: 'شیر پاستوریزه نیاز به نگهداری در یخچال دارد.',
    options: [],
    correctAnswer: 'true',
  };
  assert.equal(
    evaluateServerAnswer({ snapshot: tf, answer: { selectedOptionId: 'true' }, servedAt, submittedAt, timeLimitSeconds: 25 }).isCorrect,
    true,
  );
  assert.equal(
    evaluateServerAnswer({ snapshot: tf, answer: { selectedOptionId: 'false' }, servedAt, submittedAt, timeLimitSeconds: 25 }).isCorrect,
    false,
  );

  // 3. Select All (exact match only)
  const sa: InternalQuestionSnapshot = {
    ...baseMeta,
    id: 'q-sa',
    questionType: 'select_all',
    prompt: 'کدام موارد درباره پنیر لاکتیکی صحیح است؟',
    options: [
      { id: 'a', text: 'گزینه ۱' },
      { id: 'b', text: 'گزینه ۲' },
      { id: 'c', text: 'گزینه ۳' },
    ],
    correctOptionIds: ['a', 'c'],
  };
  assert.equal(
    evaluateServerAnswer({ snapshot: sa, answer: { selectedOptionIds: ['c', 'a'] }, servedAt, submittedAt, timeLimitSeconds: 35 }).isCorrect,
    true,
  );
  assert.equal(
    evaluateServerAnswer({ snapshot: sa, answer: { selectedOptionIds: ['a'] }, servedAt, submittedAt, timeLimitSeconds: 35 }).isCorrect,
    false,
  );
  assert.equal(
    evaluateServerAnswer({ snapshot: sa, answer: { selectedOptionIds: ['a', 'b', 'c'] }, servedAt, submittedAt, timeLimitSeconds: 35 }).isCorrect,
    false,
  );

  // 4. Matching
  const mt: InternalQuestionSnapshot = {
    ...baseMeta,
    id: 'q-mt',
    questionType: 'matching',
    prompt: 'تطبیق دمای نگهداری',
    options: [],
    matchingPairs: [
      { id: 'p1', prompt: 'ماست', match: 'یخچال' },
      { id: 'p2', prompt: 'بستنی', match: 'فریزر' },
    ],
  };
  assert.equal(
    evaluateServerAnswer({
      snapshot: mt,
      answer: { matchingSelections: { p1: 'یخچال', p2: 'فریزر' } },
      servedAt,
      submittedAt,
      timeLimitSeconds: 35,
    }).isCorrect,
    true,
  );
  assert.equal(
    evaluateServerAnswer({
      snapshot: mt,
      answer: { matchingSelections: { p1: 'فریزر', p2: 'یخچال' } },
      servedAt,
      submittedAt,
      timeLimitSeconds: 35,
    }).isCorrect,
    false,
  );

  // 5. Fill in the Blank (with Persian/Arabic normalization & multi-alias support)
  const fb: InternalQuestionSnapshot = {
    ...baseMeta,
    id: 'q-fb',
    questionType: 'fill_blank',
    prompt: 'نام نوشیدنی تخمیری لبنی چیست؟',
    options: [],
    correctAnswer: 'کفیر/دوغ کفیر',
  };
  assert.equal(normalizeBlankAnswer('  كفير  '), normalizeBlankAnswer('کفیر'));
  assert.equal(
    evaluateServerAnswer({ snapshot: fb, answer: { blankText: '  كفير ' }, servedAt, submittedAt, timeLimitSeconds: 35 }).isCorrect,
    true,
  );
  assert.equal(
    evaluateServerAnswer({ snapshot: fb, answer: { blankText: 'دوغ\u200cکفیر' }, servedAt, submittedAt, timeLimitSeconds: 35 }).isCorrect,
    true,
  );
  assert.equal(
    evaluateServerAnswer({ snapshot: fb, answer: { blankText: 'آبمیوه' }, servedAt, submittedAt, timeLimitSeconds: 35 }).isCorrect,
    false,
  );
});

test('prevents client timing tampering and marks late answers as timedOut with zero points', () => {
  const mc: InternalQuestionSnapshot = {
    ...baseMeta,
    id: 'q-time',
    questionType: 'multiple_choice',
    prompt: 'تست زمان سرور',
    options: [{ id: 'a', text: 'صحیح' }],
    correctAnswer: 'a',
  };
  const servedAt = new Date('2026-12-27T10:00:00.000Z');
  // Late by 30s (limit 25s + 3s grace = 28s)
  const late = evaluateServerAnswer({
    snapshot: mc,
    answer: { selectedOptionId: 'a' },
    servedAt,
    submittedAt: new Date('2026-12-27T10:00:30.000Z'),
    timeLimitSeconds: 25,
  });
  assert.equal(late.timedOut, true);
  assert.equal(late.isCorrect, false);
  assert.equal(late.earnedPoints, 0);
  assert.equal(late.speedBonus, 0);

  // Clock skew guard: submittedAt before servedAt clamps elapsed time to 0 safely
  const skewed = evaluateServerAnswer({
    snapshot: mc,
    answer: { selectedOptionId: 'a' },
    servedAt,
    submittedAt: new Date('2026-12-27T09:59:50.000Z'),
    timeLimitSeconds: 25,
  });
  assert.equal(skewed.serverElapsedMs, 0);
  assert.equal(skewed.speedBonus, DEFAULT_SERVER_SCORING_RULES_V1.maxSpeedBonus);
});

test('enforces ownership, expiry, question membership, version match, and duplicate idempotency', () => {
  const now = new Date('2026-12-27T10:05:00.000Z');
  const future = new Date('2026-12-27T10:40:00.000Z');
  const past = new Date('2026-12-27T10:00:00.000Z');

  // Wrong owner
  assert.equal(
    validateAnswerSubmissionContext({
      sessionOwnerId: 'u1',
      actorUserId: 'u2',
      sessionStatus: 'IN_PROGRESS',
      sessionExpiresAt: future,
      now,
      questionBelongsToSession: true,
      actualQuestionVersion: 2,
      alreadyAnswered: false,
      matchingIdempotencyKey: false,
    }).ok,
    false,
  );

  // Expired session
  assert.equal(
    validateAnswerSubmissionContext({
      sessionOwnerId: 'u1',
      actorUserId: 'u1',
      sessionStatus: 'IN_PROGRESS',
      sessionExpiresAt: past,
      now,
      questionBelongsToSession: true,
      actualQuestionVersion: 2,
      alreadyAnswered: false,
      matchingIdempotencyKey: false,
    }).ok,
    false,
  );

  // Question not belonging to session
  assert.equal(
    validateAnswerSubmissionContext({
      sessionOwnerId: 'u1',
      actorUserId: 'u1',
      sessionStatus: 'IN_PROGRESS',
      sessionExpiresAt: future,
      now,
      questionBelongsToSession: false,
      actualQuestionVersion: 2,
      alreadyAnswered: false,
      matchingIdempotencyKey: false,
    }).ok,
    false,
  );

  // Version mismatch
  assert.equal(
    validateAnswerSubmissionContext({
      sessionOwnerId: 'u1',
      actorUserId: 'u1',
      sessionStatus: 'IN_PROGRESS',
      sessionExpiresAt: future,
      now,
      questionBelongsToSession: true,
      expectedQuestionVersion: 1,
      actualQuestionVersion: 2,
      alreadyAnswered: false,
      matchingIdempotencyKey: false,
    }).ok,
    false,
  );

  // Duplicate with matching idempotency key replays safely
  const replay = validateAnswerSubmissionContext({
    sessionOwnerId: 'u1',
    actorUserId: 'u1',
    sessionStatus: 'IN_PROGRESS',
    sessionExpiresAt: future,
    now,
    questionBelongsToSession: true,
    actualQuestionVersion: 2,
    alreadyAnswered: true,
    matchingIdempotencyKey: true,
  });
  assert.equal(replay.ok, true);
  if (replay.ok) assert.equal(replay.replayExisting, true);

  // Duplicate without matching idempotency key rejects with conflict
  const dup = validateAnswerSubmissionContext({
    sessionOwnerId: 'u1',
    actorUserId: 'u1',
    sessionStatus: 'IN_PROGRESS',
    sessionExpiresAt: future,
    now,
    questionBelongsToSession: true,
    actualQuestionVersion: 2,
    alreadyAnswered: true,
    matchingIdempotencyKey: false,
  });
  assert.equal(dup.ok, false);
});

test('computes server rewards, levels, streaks, and eligibility accurately', () => {
  assert.equal(
    isQuestionEligibleForGame({
      contentStatus: 'Draft',
      sourceVerified: true,
      contentSource: 'src',
      explanation: 'exp',
    }),
    false,
  );
  assert.equal(
    isQuestionEligibleForGame({
      contentStatus: 'Published',
      sourceVerified: true,
      contentSource: 'src',
      explanation: 'exp',
    }),
    true,
  );

  const rewards = computeSessionRewards('quick_quiz', [
    { isCorrect: true, basePoints: 100, speedBonus: 12 },
    { isCorrect: true, basePoints: 100, speedBonus: 8 },
    { isCorrect: true, basePoints: 100, speedBonus: 15 },
    { isCorrect: true, basePoints: 100, speedBonus: 10 },
    { isCorrect: true, basePoints: 100, speedBonus: 5 },
  ]);
  assert.equal(rewards.accuracyPercent, 100);
  assert.equal(rewards.baseCoins, 40);
  assert.equal(rewards.bonusCoins, 15); // 90%+ bonus
  assert.equal(rewards.totalCoins, 55);
  assert.equal(rewards.totalXp, 100); // 5*15 + 25

  assert.equal(computeLevelFromXp(0), 1);
  assert.equal(computeLevelFromXp(350), 2);
  assert.equal(computeLevelFromXp(5500), 7);

  const streak = computeServerStreak(['2026-12-25', '2026-12-26', '2026-12-27'], '2026-12-27');
  assert.equal(streak.currentStreak, 3);
  assert.equal(streak.longestStreak, 3);
});

test('keeps real rewards disabled and blocks double-spend, negative balance, and invalid transitions', () => {
  const realBlocked = canRedeemRewardItem({
    isActive: true,
    isRealReward: true,
    envRealRewardsEnabled: false,
    ruleVersionRealRewardsEnabled: false,
    stockRemaining: 10,
    singleClaim: false,
    alreadyClaimedCount: 0,
    userBalance: 5000,
    coinCost: 100,
  });
  assert.equal(realBlocked.allowed, false);
  if (!realBlocked.allowed) assert.equal(realBlocked.code, 'FORBIDDEN');

  const insufficient = canRedeemRewardItem({
    isActive: true,
    isRealReward: false,
    envRealRewardsEnabled: false,
    ruleVersionRealRewardsEnabled: false,
    stockRemaining: 5,
    singleClaim: false,
    alreadyClaimedCount: 0,
    userBalance: 40,
    coinCost: 100,
  });
  assert.equal(insufficient.allowed, false);
  if (!insufficient.allowed) assert.equal(insufficient.code, 'CONFLICT');

  const singleClaimBlocked = canRedeemRewardItem({
    isActive: true,
    isRealReward: false,
    envRealRewardsEnabled: false,
    ruleVersionRealRewardsEnabled: false,
    stockRemaining: null,
    singleClaim: true,
    alreadyClaimedCount: 1,
    userBalance: 500,
    coinCost: 100,
  });
  assert.equal(singleClaimBlocked.allowed, false);

  assert.equal(validateRedemptionTransition('PENDING_FULFILLMENT', 'REJECTED').allowed, false);
  assert.equal(
    validateRedemptionTransition('PENDING_FULFILLMENT', 'REJECTED', 'عدم موجودی').shouldRefund,
    true,
  );
  assert.equal(validateRedemptionTransition('FULFILLED', 'CANCELLED', 'تست').allowed, false);
});

test('reconciles wallet & XP ledgers and flags drift, negative balance, or duplicate refs', () => {
  const balanced = reconcileWalletLedger({
    storedCoinBalance: 65,
    storedXpTotal: 115,
    coinTransactions: [
      { amount: 40, referenceId: 'game-base:1' },
      { amount: 50, referenceId: 'streak:7:u1' },
      { amount: -25, referenceId: 'redeem:u1:k1' },
    ],
    xpEvents: [
      { amount: 75, referenceId: 'game-base:1' },
      { amount: 40, referenceId: 'accuracy90:1' },
    ],
  });
  assert.equal(balanced.balanced, true);
  assert.equal(balanced.coinDiff, 0);
  assert.equal(balanced.xpDiff, 0);

  const tampered = reconcileWalletLedger({
    storedCoinBalance: 500,
    storedXpTotal: 115,
    coinTransactions: [
      { amount: 40, referenceId: 'dup-ref' },
      { amount: 40, referenceId: 'dup-ref' },
    ],
    xpEvents: [{ amount: 115, referenceId: 'game-base:1' }],
  });
  assert.equal(tampered.balanced, false);
  assert.equal(tampered.duplicateReferences.length, 1);
  assert.equal(tampered.coinDiff, 420);
});
