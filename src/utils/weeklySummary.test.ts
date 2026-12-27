import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialCompetitionUserState } from '../data/competitionSeedData';
import { createEmptyGamificationUserState } from '../data/gamificationSeedData';
import type { GameSessionResult, UserProgressState } from '../types/domain';
import { createEmptyLearningProfile } from './learningEngine';
import {
  computeNextStreakMilestone,
  computeWeeklyLearningSummary,
  formatDaySummaryLine,
} from './weeklySummary';

function makeProgress(): UserProgressState {
  return {
    reviewedProductIds: [],
    recentlyViewedProductIds: [],
    completedDailyChallengeIds: [],
    savedGameReminderIds: [],
    interestedCampaignIds: [],
    earnedBonusCoins: 0,
    earnedBonusXp: 0,
    numeralLocale: 'en',
    gameHistory: [],
    learningProfile: {
      ...createEmptyLearningProfile(),
      productStudyDates: {},
    },
    gamification: createEmptyGamificationUserState('emp-test', 500, false),
    competitions: createInitialCompetitionUserState('emp-test', 'Test User'),
  };
}

function makeSession(overrides: Partial<GameSessionResult> = {}): GameSessionResult {
  return {
    id: overrides.id ?? 'sess-1',
    mode: overrides.mode ?? 'quick_quiz',
    modeLabelFa: 'آزمون سریع',
    completedAt: '۱۴۰۵/۱۰/۰۵',
    isoDate: overrides.isoDate ?? '2026-12-26',
    totalQuestions: overrides.totalQuestions ?? 5,
    correctCount: overrides.correctCount ?? 4,
    incorrectCount: overrides.incorrectCount ?? 1,
    accuracyPercent: overrides.accuracyPercent ?? 80,
    totalTimeSpentSeconds: overrides.totalTimeSpentSeconds ?? 120,
    totalPoints: 400,
    basePointsTotal: 400,
    speedBonusTotal: 0,
    rewardCoins: 20,
    rewardXp: 48,
    productsCoveredIds: ['prod-1'],
    incorrectQuestionIds: [],
    answers: [],
    configSnapshot: {
      mode: 'quick_quiz',
      categoryId: 'all',
      productId: 'all',
      difficulty: 'all',
      questionCount: 5,
    },
  };
}

test('computeNextStreakMilestone picks the next target above current streak', () => {
  assert.deepEqual(computeNextStreakMilestone(0), {
    targetDays: 3,
    remainingDays: 3,
    percent: 0,
    isAllAchieved: false,
  });
  assert.deepEqual(computeNextStreakMilestone(4), {
    targetDays: 7,
    remainingDays: 3,
    percent: 57,
    isAllAchieved: false,
  });
  assert.deepEqual(computeNextStreakMilestone(105), {
    targetDays: 100,
    remainingDays: 0,
    percent: 100,
    isAllAchieved: true,
  });
});

test('computeWeeklyLearningSummary aggregates Sat-Fri week stats and ignores other weeks', () => {
  // 2026-12-26 is Saturday (start of Persian week: 2026-12-26 to 2027-01-01)
  const progress = makeProgress();
  progress.gamification.streak.activeLocalDates = [
    '2026-12-24', // previous week Thu
    '2026-12-25', // previous week Fri
    '2026-12-26', // current week Sat (today)
  ];
  progress.gamification.streak.longestStreakDays = 5;
  progress.gamification.currentCorrectAnswerStreak = 4;
  progress.gamification.bestCorrectAnswerStreak = 9;
  progress.gamification.transactions = [
    {
      id: 'tx-1',
      userId: 'emp-test',
      type: 'earned',
      direction: 'credit',
      amount: 50,
      description: 'Daily challenge',
      isoDate: '2026-12-26',
      timestamp: 'now',
      relatedActivity: 'challenge',
      referenceId: 'daily-1',
      isDemoRecord: true,
    },
    {
      id: 'tx-prev',
      userId: 'emp-test',
      type: 'earned',
      direction: 'credit',
      amount: 200,
      description: 'Old week',
      isoDate: '2026-12-24',
      timestamp: 'old',
      relatedActivity: 'old',
      referenceId: 'old-1',
      isDemoRecord: true,
    },
  ];
  progress.learningProfile.productStudyDates = {
    'prod-a': '2026-12-26',
    'prod-b': '2026-12-26',
    'prod-old': '2026-12-23',
  };
  progress.gameHistory = [
    makeSession({ id: 'cur-1', isoDate: '2026-12-26', totalQuestions: 5, correctCount: 4, totalTimeSpentSeconds: 180, rewardXp: 48 }),
    makeSession({ id: 'prev-1', isoDate: '2026-12-24', totalQuestions: 10, correctCount: 7, totalTimeSpentSeconds: 300, rewardXp: 84 }),
  ];

  const currentSummary = computeWeeklyLearningSummary({
    progress,
    todayIso: '2026-12-26',
    weekOffset: 0,
    numeralLocale: 'en',
  });

  assert.equal(currentSummary.weekStartIso, '2026-12-26');
  assert.equal(currentSummary.weekEndIso, '2027-01-01');
  assert.equal(currentSummary.activeDaysCount, 1);
  assert.equal(currentSummary.previousActiveDaysCount, 3);
  assert.equal(currentSummary.sessionsCount, 1);
  assert.equal(currentSummary.questionsAnswered, 5);
  assert.equal(currentSummary.correctAnswers, 4);
  assert.equal(currentSummary.accuracyPercent, 80);
  assert.equal(currentSummary.productsStudiedCount, 2);
  assert.equal(currentSummary.coinsEarned, 50);
  assert.equal(currentSummary.xpEarned, 48);
  assert.equal(currentSummary.currentStreakDays, 3);
  assert.equal(currentSummary.longestStreakDays, 5);
  assert.equal(currentSummary.isActiveToday, true);
  assert.equal(currentSummary.dailyBreakdown.length, 7);
  assert.equal(currentSummary.dailyBreakdown[0].isToday, true);

  const prevSummary = computeWeeklyLearningSummary({
    progress,
    todayIso: '2026-12-26',
    weekOffset: -1,
    numeralLocale: 'en',
  });
  assert.equal(prevSummary.weekStartIso, '2026-12-19');
  assert.equal(prevSummary.weekEndIso, '2026-12-25');
  assert.equal(prevSummary.activeDaysCount, 3);
  assert.equal(prevSummary.sessionsCount, 1);
  assert.equal(prevSummary.questionsAnswered, 10);
  assert.equal(prevSummary.accuracyPercent, 70);
  assert.equal(prevSummary.coinsEarned, 200);
});

test('empty week reports null accuracy and hasAnyActivity false', () => {
  const progress = makeProgress();
  const summary = computeWeeklyLearningSummary({
    progress,
    todayIso: '2026-12-26',
    weekOffset: 0,
    numeralLocale: 'en',
  });

  assert.equal(summary.hasAnyActivity, false);
  assert.equal(summary.accuracyPercent, null);
  assert.equal(summary.activeDaysCount, 0);
  assert.equal(summary.currentStreakDays, 0);
  assert.equal(summary.isActiveToday, false);

  const line = formatDaySummaryLine(summary.dailyBreakdown[0], 'en');
  assert.match(line, /ثبت نشده است/);
});
