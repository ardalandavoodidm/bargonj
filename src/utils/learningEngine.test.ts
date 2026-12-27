import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_QUESTIONS } from '../data/adminSeedData';
import { BARGONJ_DEMO_DATASET, INITIAL_DEMO_PROGRESS } from '../data/demoData';
import { DEMO_LEARNING_PATHS } from '../data/learningPaths';
import type { GameSessionResult } from '../types/domain';
import {
  DEFAULT_SPACED_REPETITION_CONFIG,
  addDaysToIsoDate,
  applyGameSessionToLearningProfile,
  buildSmartReviewQueue,
  computeCategoryKnowledgeMap,
  computeLearningPathProgress,
  computeProductKnowledgeProfiles,
  createEmptyLearningProfile,
  determineMasteryLevel,
  generateLearningNotifications,
  generatePersonalizedRecommendations,
  updateQuestionReviewSchedule,
} from './learningEngine';

function makeSession(params: {
  id: string;
  isoDate: string;
  answers: { questionId: string; productId: string; categoryId: GameSessionResult['answers'][number]['categoryId']; isCorrect: boolean }[];
  mode?: GameSessionResult['mode'];
}): GameSessionResult {
  const correctCount = params.answers.filter((a) => a.isCorrect).length;
  return {
    id: params.id,
    mode: params.mode ?? 'quick_quiz',
    modeLabelFa: 'آزمون سریع',
    completedAt: '۱۴۰۵/۱۰/۰۳',
    isoDate: params.isoDate,
    totalQuestions: params.answers.length,
    correctCount,
    incorrectCount: params.answers.length - correctCount,
    accuracyPercent: Math.round((correctCount / params.answers.length) * 100),
    totalTimeSpentSeconds: 20,
    totalPoints: correctCount * 100,
    basePointsTotal: correctCount * 100,
    speedBonusTotal: 0,
    rewardCoins: correctCount * 8,
    rewardXp: correctCount * 15,
    productsCoveredIds: [...new Set(params.answers.map((a) => a.productId))],
    incorrectQuestionIds: params.answers.filter((a) => !a.isCorrect).map((a) => a.questionId),
    answers: params.answers.map((a) => ({
      questionId: a.questionId,
      questionText: 'سؤال آزمایشی',
      questionType: 'multiple_choice',
      productId: a.productId,
      categoryId: a.categoryId,
      difficulty: 'easy',
      isCorrect: a.isCorrect,
      timedOut: false,
      earnedPoints: a.isCorrect ? 100 : 0,
      basePoints: a.isCorrect ? 100 : 0,
      speedBonus: 0,
      timeSpentSeconds: 5,
      selectedAnswerSummary: a.isCorrect ? 'صحیح' : 'اشتباه',
      correctAnswerSummary: 'صحیح',
      explanation: 'توضیح آزمایشی',
    })),
    configSnapshot: {
      mode: params.mode ?? 'quick_quiz',
      categoryId: 'all',
      productId: 'all',
      difficulty: 'all',
      questionCount: 5,
    },
  };
}

test('opening/studying a product page alone NEVER grants Mastered status', () => {
  assert.equal(
    determineMasteryLevel({ studied: false, questionsAnswered: 0, accuracyPercent: 0, attempts: 0 }),
    'not_started'
  );
  assert.equal(
    determineMasteryLevel({ studied: true, questionsAnswered: 0, accuracyPercent: 0, attempts: 0 }),
    'learning'
  );
  assert.equal(
    determineMasteryLevel({ studied: true, questionsAnswered: 4, accuracyPercent: 100, attempts: 1 }),
    'good'
  );
  assert.equal(
    determineMasteryLevel({ studied: true, questionsAnswered: 4, accuracyPercent: 88, attempts: 2 }),
    'mastered'
  );
});

test('spaced repetition advances 1 -> 3 -> 7 -> 14 -> 30 days on correct and resets on wrong', () => {
  let state = updateQuestionReviewSchedule({
    questionId: 'Q-101',
    productId: 'prod-milk-lactosefree',
    categoryId: 'milk',
    isCorrect: true,
    todayIso: '2026-12-01',
  });
  assert.equal(state.intervalDays, 1);
  assert.equal(state.nextReviewDate, '2026-12-02');

  state = updateQuestionReviewSchedule({
    existing: state,
    questionId: 'Q-101',
    productId: 'prod-milk-lactosefree',
    categoryId: 'milk',
    isCorrect: true,
    todayIso: '2026-12-02',
  });
  assert.equal(state.intervalDays, 3);
  assert.equal(state.nextReviewDate, '2026-12-05');

  state = updateQuestionReviewSchedule({
    existing: state,
    questionId: 'Q-101',
    productId: 'prod-milk-lactosefree',
    categoryId: 'milk',
    isCorrect: true,
    todayIso: '2026-12-05',
  });
  assert.equal(state.intervalDays, 7);

  state = updateQuestionReviewSchedule({
    existing: state,
    questionId: 'Q-101',
    productId: 'prod-milk-lactosefree',
    categoryId: 'milk',
    isCorrect: true,
    todayIso: '2026-12-12',
  });
  assert.equal(state.intervalDays, 14);

  state = updateQuestionReviewSchedule({
    existing: state,
    questionId: 'Q-101',
    productId: 'prod-milk-lactosefree',
    categoryId: 'milk',
    isCorrect: true,
    todayIso: '2026-12-26',
  });
  assert.equal(state.intervalDays, 30);
  assert.equal(state.nextReviewDate, addDaysToIsoDate('2026-12-26', 30));

  // Wrong answer triggers immediate review and resets stage
  const afterWrong = updateQuestionReviewSchedule({
    existing: state,
    questionId: 'Q-101',
    productId: 'prod-milk-lactosefree',
    categoryId: 'milk',
    isCorrect: false,
    todayIso: '2026-12-28',
  });
  assert.equal(afterWrong.stage, 0);
  assert.equal(afterWrong.nextReviewDate, '2026-12-28');
  assert.equal(afterWrong.missCount, 1);
  assert.equal(afterWrong.lastResult, 'incorrect');
});

test('applyGameSessionToLearningProfile is idempotent and prevents duplicate counting', () => {
  const publishedProducts = BARGONJ_DEMO_DATASET.products.filter((p) => p.contentStatus === 'Published');
  const session = makeSession({
    id: 'sess-unique-1',
    isoDate: '2026-12-24',
    answers: [
      { questionId: 'Q-101', productId: 'prod-milk-lactosefree', categoryId: 'milk', isCorrect: false },
      { questionId: 'Q-108', productId: 'prod-yogurt-greek', categoryId: 'yogurt', isCorrect: true },
    ],
  });

  const first = applyGameSessionToLearningProfile({
    progress: INITIAL_DEMO_PROGRESS,
    result: session,
    products: publishedProducts,
    todayIso: '2026-12-24',
  });
  assert.equal(first.scheduledForImmediateReview, 1);
  assert.equal(first.nextLearningProfile.processedSessionIds.length, 1);
  assert.equal(first.nextLearningProfile.knowledgeTrend.length, 1);

  const duplicate = applyGameSessionToLearningProfile({
    progress: {
      ...INITIAL_DEMO_PROGRESS,
      gameHistory: [session],
      learningProfile: first.nextLearningProfile,
    },
    result: session,
    products: publishedProducts,
    todayIso: '2026-12-24',
  });
  assert.equal(duplicate.nextLearningProfile.processedSessionIds.length, 1);
  assert.equal(duplicate.nextLearningProfile.knowledgeTrend.length, 1);
  assert.equal(duplicate.scheduledForImmediateReview, 0);
});

test('review queue, recommendations, learning paths, knowledge map, and notifications reflect real mistakes', () => {
  const publishedProducts = BARGONJ_DEMO_DATASET.products.filter((p) => p.contentStatus === 'Published');
  const session = makeSession({
    id: 'sess-mistake-1',
    isoDate: '2026-12-24',
    answers: [
      { questionId: 'Q-101', productId: 'prod-milk-lactosefree', categoryId: 'milk', isCorrect: false },
      { questionId: 'Q-110', productId: 'prod-cheese-feta', categoryId: 'cheese', isCorrect: true },
      { questionId: 'Q-111', productId: 'prod-cheese-feta', categoryId: 'cheese', isCorrect: true },
    ],
  });

  const applied = applyGameSessionToLearningProfile({
    progress: {
      ...INITIAL_DEMO_PROGRESS,
      learningProfile: createEmptyLearningProfile(),
    },
    result: session,
    products: publishedProducts,
    todayIso: '2026-12-24',
  });

  const productKnowledge = computeProductKnowledgeProfiles({
    products: publishedProducts,
    reviewedProductIds: INITIAL_DEMO_PROGRESS.reviewedProductIds,
    gameHistory: [session],
    learningProfile: applied.nextLearningProfile,
  });

  // Strict Published-only review queue
  const queue = buildSmartReviewQueue({
    questions: SEED_QUESTIONS,
    products: publishedProducts,
    productKnowledge,
    learningProfile: applied.nextLearningProfile,
    todayIso: '2026-12-24',
    config: DEFAULT_SPACED_REPETITION_CONFIG,
  });
  assert.equal(queue[0]?.question.id, 'Q-101');
  assert.equal(queue[0]?.sourceKind, 'incorrect');
  assert.ok(queue.every((item) => item.question.contentStatus === 'Published' && item.question.sourceVerified));

  const categoryMap = computeCategoryKnowledgeMap({
    categories: BARGONJ_DEMO_DATASET.categories,
    products: publishedProducts,
    productKnowledge,
  });
  assert.equal(categoryMap.find((c) => c.category.id === 'cheese')?.status, 'strong');
  assert.equal(categoryMap.find((c) => c.category.id === 'milk')?.status, 'developing');

  const pathProgress = DEMO_LEARNING_PATHS.map((path) =>
    computeLearningPathProgress({
      path,
      products: publishedProducts,
      questions: SEED_QUESTIONS,
      productKnowledge,
      gameHistory: [session],
    })
  );
  const cheesePath = pathProgress.find((p) => p.path.id === 'path-cheese-specialist');
  assert.ok(cheesePath && cheesePath.completionPercent > 0);

  const recs = generatePersonalizedRecommendations({
    products: publishedProducts,
    productKnowledge,
    reviewQueue: queue,
    categoryMap,
    pathProgressList: pathProgress,
  });
  assert.equal(recs[0]?.type, 'practice_missed_questions');
  assert.ok(recs.some((r) => r.type === 'review_weak_product' && r.targetProductId === 'prod-milk-lactosefree'));

  const notifications = generateLearningNotifications({
    products: publishedProducts,
    reviewQueue: queue,
    pathProgressList: pathProgress,
    categoryMap,
    learningProfile: applied.nextLearningProfile,
    todayIso: '2026-12-24',
  });
  assert.ok(notifications.some((n) => n.type === 'due_review'));
  assert.ok(notifications.some((n) => n.type === 'new_product'));
});
