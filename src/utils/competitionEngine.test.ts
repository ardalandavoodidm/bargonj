import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultLeagueConfig,
  createInitialCompetitionStore,
  createInitialCompetitionUserState,
  createInitialLeagueState,
} from '../data/competitionSeedData';
import { createEmptyGamificationUserState } from '../data/gamificationSeedData';
import type { GameSessionResult, Question } from '../types/domain';
import {
  addMemberToTeam,
  buildMultiDimensionLeaderboard,
  computeCampaignProgress,
  computeTeamStandings,
  createDuelRecord,
  createNewTeam,
  finalizeDuelOutcome,
  grantCompetitionRewardOnce,
  resolveLeagueOutcome,
  scoreDuelAnswer,
} from './competitionEngine';
import { computeWalletSummary, getLocalIsoDate } from './gamificationEngine';

function makeQuestion(id: string, category: Question['relatedCategory'] = 'cheese'): Question {
  return {
    id,
    questionText: `سؤال تستی ${id}`,
    questionType: 'multiple_choice',
    relatedProductId: 'prod-cheese-feta',
    relatedCategory: category,
    difficulty: 'easy',
    options: [
      { id: 'a', text: 'گزینه الف' },
      { id: 'b', text: 'گزینه ب' },
    ],
    correctAnswer: 'a',
    explanation: 'توضیح تستی',
    educationalObjective: 'هدف تستی',
    contentSource: 'منبع تستی',
    sourceVerified: true,
    contentStatus: 'Published',
    author: 'نگار رضایی',
    lastUpdated: '2026-12-20',
    isDemoContent: true,
    version: 1,
    versionHistory: [],
  };
}

test('duel scoring rewards accuracy over speed and gives speed bonus only on correct answer', () => {
  const q = makeQuestion('dq-1');
  const slowCorrect = scoreDuelAnswer({
    question: q,
    answer: { selectedOptionId: 'a' },
    timeSpentSeconds: 24,
    timeLimitSeconds: 25,
  });
  const fastWrong = scoreDuelAnswer({
    question: q,
    answer: { selectedOptionId: 'b' },
    timeSpentSeconds: 2,
    timeLimitSeconds: 25,
  });
  const fastCorrect = scoreDuelAnswer({
    question: q,
    answer: { selectedOptionId: 'a' },
    timeSpentSeconds: 3,
    timeLimitSeconds: 25,
  });

  assert.equal(fastWrong.summary.isCorrect, false);
  assert.equal(fastWrong.summary.totalPoints, 0);
  assert.equal(fastWrong.summary.speedBonus, 0);

  assert.equal(slowCorrect.summary.isCorrect, true);
  assert.ok(slowCorrect.summary.totalPoints > fastWrong.summary.totalPoints);
  assert.ok(fastCorrect.summary.totalPoints > slowCorrect.summary.totalPoints);
  assert.ok(fastCorrect.summary.speedBonus <= 15);
});

test('finalizeDuelOutcome records simulated opponent score and determines win, loss, or draw', () => {
  const duel = createDuelRecord({
    id: 'duel-test-1',
    challenger: { id: 'emp-1', name: 'سارا', isSimulated: false },
    opponent: { id: 'sim-1', name: 'نگار', isSimulated: true },
    categoryId: 'cheese',
    productId: 'all',
    questionIds: ['dq-1', 'dq-2', 'dq-3'],
    timeLimitSeconds: 25,
  });

  const perfectAnswers = ['dq-1', 'dq-2', 'dq-3'].map((id) => ({
    questionId: id,
    isCorrect: true,
    basePoints: 100,
    speedBonus: 14,
    totalPoints: 114,
    timeSpentSeconds: 4,
  }));

  const won = finalizeDuelOutcome({
    duel,
    currentUserId: 'emp-1',
    userAnswers: perfectAnswers,
    opponentAccuracyHint: 40,
  });
  assert.equal(won.status, 'completed');
  assert.equal(won.winnerId, 'emp-1');
  assert.equal(won.isSimulatedOpponent, true);
  assert.equal(won.challengerScore, 342);

  const zeroAnswers = ['dq-1', 'dq-2', 'dq-3'].map((id) => ({
    questionId: id,
    isCorrect: false,
    basePoints: 0,
    speedBonus: 0,
    totalPoints: 0,
    timeSpentSeconds: 20,
  }));
  const lost = finalizeDuelOutcome({
    duel,
    currentUserId: 'emp-1',
    userAnswers: zeroAnswers,
    opponentAccuracyHint: 90,
  });
  assert.equal(lost.winnerId, 'sim-1');
});

test('multi-dimension leaderboard computes rank deltas and keeps current user visible', () => {
  const store = createInitialCompetitionStore();
  const { rows, currentUserRow } = buildMultiDimensionLeaderboard({
    dimension: 'weekly',
    colleagues: store.colleagues,
    currentUser: {
      id: 'emp-demo-01',
      name: 'سارا محمدی',
      roleTitle: 'کارشناس آموزش',
      departmentLabel: 'فروش',
      level: 4,
      baseOverallScore: 1620,
      baseWeeklyScore: 335,
      baseMonthlyScore: 950,
      previousOverallRank: 4,
      previousWeeklyRank: 5,
      previousMonthlyRank: 4,
      reviewedCount: 3,
      duelWins: 1,
      gameHistory: [],
    },
    rankingConfig: store.rankingConfig,
  });

  assert.ok(rows.length >= 8);
  assert.ok(currentUserRow !== null);
  assert.equal(currentUserRow.userId, 'emp-demo-01');
  assert.ok(rows[0].score >= rows[1].score);
  assert.equal(currentUserRow.rankDelta, 5 - currentUserRow.rank);

  const compRes = buildMultiDimensionLeaderboard({
    dimension: 'competition',
    colleagues: store.colleagues,
    currentUser: {
      id: 'emp-demo-01',
      name: 'سارا محمدی',
      roleTitle: 'کارشناس آموزش',
      level: 4,
      baseOverallScore: 1620,
      baseWeeklyScore: 335,
      baseMonthlyScore: 950,
      previousOverallRank: 4,
      previousWeeklyRank: 5,
      previousMonthlyRank: 4,
      reviewedCount: 3,
      duelWins: 1,
      gameHistory: [],
    },
    rankingConfig: store.rankingConfig,
    competition: store.competitions[0],
  });
  assert.equal(compRes.rows.length, store.competitions[0].participants.length);
  assert.ok(compRes.currentUserRow !== null);
});

test('league system promotes top players, stays in middle, and demotes bottom players', () => {
  const leagueConfig = createDefaultLeagueConfig();
  const baseLeague = createInitialLeagueState('emp-1', 'سارا', undefined, 'silver');

  // Promote: make current user #1
  const promotedState = {
    ...baseLeague,
    members: baseLeague.members.map((m) => (m.isCurrentUser ? { ...m, weeklyScore: 999 } : m)),
  };
  const promo = resolveLeagueOutcome({
    league: promotedState,
    leagueConfig,
    currentUserId: 'emp-1',
  });
  assert.equal(promo.result.outcome, 'promoted');
  assert.equal(promo.result.nextTier, 'gold');
  assert.ok(promo.result.rewardCoins > 0);
  assert.equal(promo.nextLeague.seasonNumber, baseLeague.seasonNumber + 1);

  // Demote: make current user last
  const demotedState = {
    ...baseLeague,
    members: baseLeague.members.map((m) => (m.isCurrentUser ? { ...m, weeklyScore: 10 } : m)),
  };
  const demo = resolveLeagueOutcome({
    league: demotedState,
    leagueConfig,
    currentUserId: 'emp-1',
  });
  assert.equal(demo.result.outcome, 'demoted');
  assert.equal(demo.result.nextTier, 'bronze');
  assert.equal(demo.result.rewardCoins, 0);

  // Stay: middle score
  const stay = resolveLeagueOutcome({
    league: baseLeague,
    leagueConfig,
    currentUserId: 'emp-1',
  });
  assert.equal(stay.result.outcome, 'stayed');
  assert.equal(stay.result.nextTier, 'silver');
});

test('team creation, joining, duplicate-member guard, and verified team standings work', () => {
  const team = createNewTeam({
    nameFa: 'تیم آزمایشی',
    description: 'برای تست',
    creator: { userId: 'emp-1', name: 'سارا' },
  });
  assert.equal(team.members.length, 1);

  const dup = addMemberToTeam(team, { userId: 'emp-1', name: 'سارا' });
  assert.equal(dup.members.length, 1);

  const joined = addMemberToTeam(team, {
    userId: 'emp-2',
    name: 'علی',
    verifiedContributionScore: 300,
    accuracyPercent: 90,
    completedActivities: 5,
  });
  assert.equal(joined.members.length, 2);

  const standings = computeTeamStandings([joined]);
  assert.equal(standings[0].totalVerifiedScore, 300);
  assert.equal(standings[0].rank, 1);
});

test('campaign progress counts only actual completed activities in scope', () => {
  const store = createInitialCompetitionStore();
  const cheeseCamp = store.campaigns[0]; // camp-cheese-week
  const today = getLocalIsoDate();

  const gameInScope: GameSessionResult = {
    id: 'gs-cheese-1',
    mode: 'quick_quiz',
    modeLabelFa: 'آزمون سریع',
    completedAt: 'امروز',
    isoDate: today,
    totalQuestions: 2,
    correctCount: 2,
    incorrectCount: 0,
    accuracyPercent: 100,
    totalTimeSpentSeconds: 20,
    totalPoints: 220,
    basePointsTotal: 200,
    speedBonusTotal: 20,
    rewardCoins: 10,
    rewardXp: 24,
    productsCoveredIds: ['prod-cheese-feta'],
    incorrectQuestionIds: [],
    answers: [
      {
        questionId: 'q1',
        questionText: 't',
        questionType: 'multiple_choice',
        productId: 'prod-cheese-feta',
        categoryId: 'cheese',
        difficulty: 'easy',
        isCorrect: true,
        timedOut: false,
        earnedPoints: 110,
        basePoints: 100,
        speedBonus: 10,
        timeSpentSeconds: 10,
        selectedAnswerSummary: 'a',
        correctAnswerSummary: 'a',
        explanation: 'e',
      },
    ],
    configSnapshot: {
      mode: 'quick_quiz',
      categoryId: 'cheese',
      productId: 'all',
      difficulty: 'all',
      questionCount: 5,
    },
  };

  const progress = computeCampaignProgress({
    campaign: cheeseCamp,
    userId: 'emp-demo-01',
    reviewedProductIds: ['prod-cheese-feta'],
    gameHistory: [gameInScope],
    duels: [],
    activeTeam: null,
  });

  // Studied 1 cheese product + 1 game in scope; 0 duels
  assert.equal(progress.userCompletedActivities, 2);
  assert.equal(progress.individualGoal, 3);
  assert.equal(progress.individualCompleted, false);
});

test('competition rewards grant once via SoliCoin ledger and strictly prevent duplicates', () => {
  const gam = createEmptyGamificationUserState('emp-1', 1000, true);
  const compState = createInitialCompetitionUserState('emp-1', 'سارا');

  const first = grantCompetitionRewardOnce({
    userId: 'emp-1',
    gamification: gam,
    competitionsState: compState,
    rewardKey: 'comp-reward:comp-yogurt-completed',
    coins: 80,
    xp: 130,
    description: 'پاداش پایان رقابت',
    relatedActivity: 'رقابت ماست',
    certificate: { titleFa: 'گواهینامه آزمایشی', sourceTitleFa: 'رقابت ماست' },
  });
  assert.equal(first.granted, true);
  assert.equal(computeWalletSummary(first.nextGamification.transactions).currentBalance, 1080);
  assert.equal(first.nextCompetitionsState.earnedCertificates.length, 1);

  const duplicate = grantCompetitionRewardOnce({
    userId: 'emp-1',
    gamification: first.nextGamification,
    competitionsState: first.nextCompetitionsState,
    rewardKey: 'comp-reward:comp-yogurt-completed',
    coins: 80,
    xp: 130,
    description: 'پاداش تکراری',
    relatedActivity: 'رقابت ماست',
    certificate: { titleFa: 'گواهینامه تکراری', sourceTitleFa: 'رقابت ماست' },
  });
  assert.equal(duplicate.granted, false);
  assert.equal(computeWalletSummary(duplicate.nextGamification.transactions).currentBalance, 1080);
  assert.equal(duplicate.nextCompetitionsState.earnedCertificates.length, 1);
});
