import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultGamificationConfig,
  createEmptyGamificationUserState,
} from '../data/gamificationSeedData';
import { createInitialCompetitionUserState } from '../data/competitionSeedData';
import type { GameSessionResult, Product, ProductKnowledgeRecord, UserProgressState } from '../types/domain';
import {
  addLocalDays,
  appendLedgerTransaction,
  calculateGamifiedLevelProgress,
  computeLearningStreak,
  computeMissionProgressList,
  computeTotalXpFromLedger,
  computeWalletSummary,
  evaluateAndApplyGamification,
  getLocalIsoDate,
  redeemCatalogReward,
} from './gamificationEngine';
import { createEmptyLearningProfile } from './learningEngine';

function makeProduct(id: string, category: Product['category'] = 'cheese'): Product {
  return {
    id,
    name: `محصول ${id}`,
    nameEn: `Product ${id}`,
    category,
    shortDescription: 'توضیح کوتاه',
    description: 'توضیح کامل',
    features: ['ویژگی ۱'],
    isNew: false,
    dateAdded: '2026-12-01',
    relatedProducts: [],
    contentStatus: 'Published',
    brandFa: 'کاله',
    brandEn: 'Kalleh',
    skuCode: `SKU-${id}`,
    accentTone: 'crimson',
    sellingPoints: ['نکته'],
    relatedLearningMaterials: [],
    estimatedReadMinutes: 2,
    rewardCoins: 30,
    rewardXp: 40,
    lastUpdated: '2026-12-01',
  };
}

function makeGameSession(overrides: Partial<GameSessionResult> = {}): GameSessionResult {
  return {
    id: overrides.id ?? 'sess-1',
    mode: overrides.mode ?? 'quick_quiz',
    modeLabelFa: overrides.modeLabelFa ?? 'آزمون سریع',
    completedAt: '۱۴۰۵/۱۰/۰۳',
    isoDate: overrides.isoDate ?? getLocalIsoDate(),
    totalQuestions: overrides.totalQuestions ?? 5,
    correctCount: overrides.correctCount ?? 5,
    incorrectCount: overrides.incorrectCount ?? 0,
    accuracyPercent: overrides.accuracyPercent ?? 100,
    totalTimeSpentSeconds: 45,
    totalPoints: 500,
    basePointsTotal: 500,
    speedBonusTotal: 0,
    rewardCoins: 25,
    rewardXp: 60,
    productsCoveredIds: ['p1'],
    incorrectQuestionIds: [],
    answers:
      overrides.answers ??
      [1, 2, 3, 4, 5].map((i) => ({
        questionId: `Q-${i}`,
        questionText: `سؤال ${i}`,
        questionType: 'multiple_choice' as const,
        productId: 'p1',
        categoryId: 'cheese' as const,
        difficulty: 'easy' as const,
        isCorrect: true,
        timedOut: false,
        earnedPoints: 100,
        basePoints: 100,
        speedBonus: 0,
        timeSpentSeconds: 9,
        selectedAnswerSummary: 'الف',
        correctAnswerSummary: 'الف',
        explanation: 'توضیح',
      })),
    configSnapshot: {
      mode: overrides.mode ?? 'quick_quiz',
      categoryId: 'all',
      productId: 'all',
      difficulty: 'all',
      questionCount: 5,
    },
    dailyChallengeKey: overrides.dailyChallengeKey,
  };
}

function makeBaseProgress(openingCoins = 1250): UserProgressState {
  return {
    reviewedProductIds: [],
    recentlyViewedProductIds: [],
    completedDailyChallengeIds: [],
    savedGameReminderIds: [],
    interestedCampaignIds: [],
    earnedBonusCoins: 0,
    earnedBonusXp: 0,
    numeralLocale: 'fa',
    gameHistory: [],
    learningProfile: createEmptyLearningProfile(),
    gamification: createEmptyGamificationUserState('emp-test', openingCoins, false),
    competitions: createInitialCompetitionUserState('emp-test', 'سارا رضایی'),
  };
}

test('wallet ledger calculates balance strictly from transactions and blocks duplicate referenceId', () => {
  const state = createEmptyGamificationUserState('emp-test', 1000, false);
  const first = appendLedgerTransaction(state, {
    userId: 'emp-test',
    type: 'earned',
    amount: 50,
    description: 'چالش روزانه',
    relatedActivity: 'چالش روزانه',
    referenceId: 'daily:2026-12-24',
  });
  assert.equal(first.added, true);

  const dup = appendLedgerTransaction(first.nextState, {
    userId: 'emp-test',
    type: 'earned',
    amount: 50,
    description: 'تلاش تکراری',
    relatedActivity: 'چالش روزانه',
    referenceId: 'daily:2026-12-24',
  });
  assert.equal(dup.added, false);

  const spent = appendLedgerTransaction(dup.nextState, {
    userId: 'emp-test',
    type: 'spent',
    amount: 200,
    description: 'خرید قاب پروفایل',
    relatedActivity: 'مرکز پاداش‌ها',
    referenceId: 'redeem:frame',
  });
  assert.equal(spent.added, true);

  const summary = computeWalletSummary(spent.nextState.transactions);
  assert.equal(summary.totalEarned, 50);
  assert.equal(summary.totalSpent, 200);
  assert.equal(summary.totalAdjustmentsNet, 1000);
  assert.equal(summary.currentBalance, 850);
});

test('progressive 7-level XP system resolves names and progress accurately', () => {
  const config = createDefaultGamificationConfig();
  assert.equal(config.levels.length, 7);

  const lv1 = calculateGamifiedLevelProgress(0, config.levels);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.levelTitle, 'تازه‌وارد');
  assert.equal(lv1.remainingXp, 300);

  const lv4 = calculateGamifiedLevelProgress(1620, config.levels);
  assert.equal(lv4.level, 4);
  assert.equal(lv4.levelTitle, 'کارشناس محصول');
  assert.equal(lv4.remainingXp, 880);

  const lv7 = calculateGamifiedLevelProgress(7500, config.levels);
  assert.equal(lv7.level, 7);
  assert.equal(lv7.levelTitle, 'سفیر دانش');
  assert.equal(lv7.isMaxLevel, true);
  assert.equal(lv7.percent, 100);
});

test('learning streak tracks consecutive local dates and resets when a day is missed', () => {
  const today = '2026-12-24';
  const consecutive = [addLocalDays(today, -2), addLocalDays(today, -1), today];
  const s1 = computeLearningStreak(consecutive, today);
  assert.equal(s1.currentStreak, 3);
  assert.equal(s1.longestStreak, 3);
  assert.equal(s1.isActiveToday, true);

  const withGap = [addLocalDays(today, -5), addLocalDays(today, -4), addLocalDays(today, -3), today];
  const s2 = computeLearningStreak(withGap, today);
  assert.equal(s2.currentStreak, 1);
  assert.equal(s2.longestStreak, 3);
});

test('reward redemption enforces balance, availability, single-claim, and records ledger tx', () => {
  const config = createDefaultGamificationConfig();
  const state = createEmptyGamificationUserState('emp-test', 250, false);
  const goldFrame = config.rewardCatalog.find((r) => r.id === 'rew-frame-gold')!;
  const expensiveCert = config.rewardCatalog.find((r) => r.id === 'rew-cert-ambassador')!;
  const unavailable = config.rewardCatalog.find((r) => !r.available)!;

  // Unavailable reward blocked
  const unavailRes = redeemCatalogReward({ userId: 'emp-test', state, reward: unavailable });
  assert.equal(unavailRes.success, false);

  // Insufficient balance blocked
  const poorRes = redeemCatalogReward({ userId: 'emp-test', state, reward: expensiveCert });
  assert.equal(poorRes.success, false);

  // Valid redemption succeeds and deducts 200
  const okRes = redeemCatalogReward({ userId: 'emp-test', state, reward: goldFrame });
  assert.equal(okRes.success, true);
  assert.equal(computeWalletSummary(okRes.nextState.transactions).currentBalance, 50);
  assert.equal(okRes.nextState.redemptions.length, 1);

  // Single-claim duplicate blocked
  const dupRes = redeemCatalogReward({ userId: 'emp-test', state: okRes.nextState, reward: goldFrame });
  assert.equal(dupRes.success, false);
});

test('centralized reward engine awards eligible activities, unlocks badges, updates missions, and prevents duplicates', () => {
  const config = createDefaultGamificationConfig();
  const today = '2026-12-24';
  const product = makeProduct('p1', 'cheese');
  const session = makeGameSession({ id: 'sess-100', isoDate: today, accuracyPercent: 100 });
  const baseProgress = makeBaseProgress(0);
  baseProgress.gameHistory = [session];

  const knowledge: Record<string, ProductKnowledgeRecord> = {
    p1: {
      productId: 'p1',
      studied: true,
      questionsAnswered: 5,
      correctAnswers: 5,
      accuracyPercent: 100,
      attempts: 2,
      masteryLevel: 'mastered',
    },
  };

  const out1 = evaluateAndApplyGamification({
    userId: 'emp-test',
    progress: baseProgress,
    config,
    products: [product],
    productKnowledge: knowledge,
    pathProgressList: [],
    trigger: { kind: 'game_session', result: session },
    todayIso: today,
  });

  // Base (5*5=25) + 90% accuracy (20) + master p1 (30) + completed daily game mission (15) + weekly accuracy 80 (45)
  assert.ok(out1.coinsAwarded >= 75);
  assert.ok(out1.newlyUnlockedBadges.some((b) => b.id === 'badge-perfect-game'));
  assert.ok(out1.newlyUnlockedBadges.some((b) => b.id === 'badge-accuracy-90'));
  assert.ok(out1.newlyUnlockedBadges.some((b) => b.id === 'badge-streak-5-correct'));
  assert.ok(out1.newlyUnlockedBadges.some((b) => b.id === 'badge-first-mastered'));
  assert.ok(computeTotalXpFromLedger(0, out1.nextGamification) > 0);

  // Re-running with same session grants 0 duplicate rewards
  const out2 = evaluateAndApplyGamification({
    userId: 'emp-test',
    progress: { ...baseProgress, gamification: out1.nextGamification },
    config,
    products: [product],
    productKnowledge: knowledge,
    pathProgressList: [],
    trigger: { kind: 'game_session', result: session },
    todayIso: today,
  });
  assert.equal(out2.coinsAwarded, 0);
  assert.equal(out2.newTransactions.length, 0);
});

test('incorrect-only game session grants zero achievement coins and zero accuracy rewards', () => {
  const config = createDefaultGamificationConfig();
  const today = '2026-12-24';
  const session = makeGameSession({
    id: 'sess-zero',
    isoDate: today,
    correctCount: 0,
    incorrectCount: 5,
    accuracyPercent: 0,
    answers: [1, 2, 3, 4, 5].map((i) => ({
      questionId: `Q-${i}`,
      questionText: `سؤال ${i}`,
      questionType: 'multiple_choice' as const,
      productId: 'p1',
      categoryId: 'cheese' as const,
      difficulty: 'easy' as const,
      isCorrect: false,
      timedOut: false,
      earnedPoints: 0,
      basePoints: 0,
      speedBonus: 0,
      timeSpentSeconds: 9,
      selectedAnswerSummary: 'ب',
      correctAnswerSummary: 'الف',
      explanation: 'توضیح',
    })),
  });
  const baseProgress = makeBaseProgress(0);
  baseProgress.gameHistory = [session];

  const out = evaluateAndApplyGamification({
    userId: 'emp-test',
    progress: baseProgress,
    config,
    products: [makeProduct('p1')],
    productKnowledge: {},
    pathProgressList: [],
    trigger: { kind: 'game_session', result: session },
    todayIso: today,
  });

  // No base coins for wrong answers, no 90% accuracy bonus
  const hasAccuracyReward = out.newTransactions.some((t) => t.referenceId.startsWith('accuracy90:'));
  const hasBaseReward = out.newTransactions.some((t) => t.referenceId.startsWith('game-base:'));
  assert.equal(hasAccuracyReward, false);
  assert.equal(hasBaseReward, false);
});

test('daily and weekly missions calculate progress from real activities only', () => {
  const config = createDefaultGamificationConfig();
  const today = '2026-12-24';
  const progress = makeBaseProgress(0);
  progress.learningProfile.productStudyDates = { p1: today };
  progress.gameHistory = [makeGameSession({ id: 'sr-1', mode: 'smart_review', isoDate: today, totalQuestions: 2 })];

  const list = computeMissionProgressList({
    missions: config.missions,
    progress,
    productKnowledge: {},
    todayIso: today,
  });

  const studyDaily = list.find((m) => m.mission.id === 'daily-study-1')!;
  const reviewDaily = list.find((m) => m.mission.id === 'daily-review-incorrect-2')!;
  const scheduledDaily = list.find((m) => m.mission.id === 'daily-scheduled-review-1')!;
  const gameDaily = list.find((m) => m.mission.id === 'daily-game-1')!;

  assert.equal(studyDaily.completed, true);
  assert.equal(reviewDaily.completed, true);
  assert.equal(scheduledDaily.completed, true);
  assert.equal(gameDaily.completed, false);
});
