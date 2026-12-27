import test from 'node:test';
import assert from 'node:assert/strict';
import { BARGONJ_DEMO_DATASET } from '../data/demoData';
import { buildInitialContentStore } from '../data/adminSeedData';
import {
  DEFAULT_SCORING_CONFIG,
  calculateGameSessionResult,
  computeGameLearningStats,
  evaluateQuestionAnswer,
  getEligibleQuestionsForConfig,
  hasSubmittedAnswerInput,
  isQuestionPlayable,
  normalizeBlankAnswer,
  pickDailyChallengeQuestion,
} from './gameEngine';

test('strict eligibility excludes Draft, Pending Review, Approved, Archived, and unverified questions', () => {
  const store = buildInitialContentStore(BARGONJ_DEMO_DATASET.categories, BARGONJ_DEMO_DATASET.products);
  const playable = store.questions.filter(isQuestionPlayable);
  assert.equal(playable.length, 19);
  assert.ok(playable.every((q) => q.contentStatus === 'Published' && q.sourceVerified));
  assert.equal(store.questions.some((q) => q.id === 'Q-104' && isQuestionPlayable(q)), false);
  assert.equal(store.questions.some((q) => q.id === 'Q-105' && isQuestionPlayable(q)), false);
  assert.equal(store.questions.some((q) => q.id === 'Q-107' && isQuestionPlayable(q)), false);
});

test('game configuration reports exact pools and flags insufficient questions honestly', () => {
  const store = buildInitialContentStore(BARGONJ_DEMO_DATASET.categories, BARGONJ_DEMO_DATASET.products);

  const quick10 = getEligibleQuestionsForConfig(store.questions, {
    mode: 'quick_quiz',
    categoryId: 'all',
    productId: 'all',
    difficulty: 'all',
    questionCount: 10,
  });
  assert.equal(quick10.isSufficient, true);
  assert.equal(quick10.totalAvailable, 10);

  const quick15 = getEligibleQuestionsForConfig(store.questions, {
    mode: 'quick_quiz',
    categoryId: 'all',
    productId: 'all',
    difficulty: 'all',
    questionCount: 15,
  });
  assert.equal(quick15.isSufficient, false);

  const selectAll5 = getEligibleQuestionsForConfig(store.questions, {
    mode: 'correct_statements',
    categoryId: 'all',
    productId: 'all',
    difficulty: 'all',
    questionCount: 5,
  });
  assert.equal(selectAll5.isSufficient, true);
  assert.equal(selectAll5.totalAvailable, 5);

  const milkChallenge5 = getEligibleQuestionsForConfig(store.questions, {
    mode: 'product_challenge',
    categoryId: 'all',
    productId: 'prod-milk-lactosefree',
    difficulty: 'all',
    questionCount: 5,
  });
  assert.equal(milkChallenge5.isSufficient, true);
  const types = new Set(milkChallenge5.matchedQuestions.map((q) => q.questionType));
  assert.equal(types.size, 5);
});

test('all 5 question types grade accurately and speed never beats accuracy', () => {
  const store = buildInitialContentStore(BARGONJ_DEMO_DATASET.categories, BARGONJ_DEMO_DATASET.products);
  const byId = (id: string) => store.questions.find((q) => q.id === id)!;

  // Multiple choice: fast WRONG gets 0, slow RIGHT gets 100+
  const mcWrongFast = evaluateQuestionAnswer({
    question: byId('Q-101'),
    answer: { selectedOptionId: 'opt-1' },
    timeSpentSeconds: 1,
    timeLimitSeconds: 25,
  });
  assert.equal(mcWrongFast.isCorrect, false);
  assert.equal(mcWrongFast.earnedPoints, 0);
  assert.equal(mcWrongFast.speedBonus, 0);

  const mcRightSlow = evaluateQuestionAnswer({
    question: byId('Q-101'),
    answer: { selectedOptionId: 'opt-2' },
    timeSpentSeconds: 25,
    timeLimitSeconds: 25,
  });
  assert.equal(mcRightSlow.isCorrect, true);
  assert.equal(mcRightSlow.basePoints, 100);
  assert.equal(mcRightSlow.speedBonus, 0);

  const mcRightFast = evaluateQuestionAnswer({
    question: byId('Q-101'),
    answer: { selectedOptionId: 'opt-2' },
    timeSpentSeconds: 0,
    timeLimitSeconds: 25,
  });
  assert.equal(mcRightFast.speedBonus, 20);
  assert.equal(mcRightFast.earnedPoints, 120);

  // True/False
  const tfRight = evaluateQuestionAnswer({
    question: byId('Q-121'),
    answer: { selectedOptionId: 'false' },
    timeSpentSeconds: 5,
    timeLimitSeconds: 35,
  });
  assert.equal(tfRight.isCorrect, true);

  // Select All: partial selection is incorrect and produces per-statement feedback
  const saPartial = evaluateQuestionAnswer({
    question: byId('Q-117'),
    answer: { selectedOptionIds: ['ml-1', 'ml-3'] },
    timeSpentSeconds: 10,
    timeLimitSeconds: 35,
  });
  assert.equal(saPartial.isCorrect, false);
  assert.equal(saPartial.statementFeedback?.length, 4);

  const saExact = evaluateQuestionAnswer({
    question: byId('Q-117'),
    answer: { selectedOptionIds: ['ml-1', 'ml-3', 'ml-4'] },
    timeSpentSeconds: 10,
    timeLimitSeconds: 35,
  });
  assert.equal(saExact.isCorrect, true);

  // Matching
  const matchRight = evaluateQuestionAnswer({
    question: byId('Q-122'),
    answer: {
      matchingSelections: {
        'ml-mp-1': 'قند طبیعی موجود در شیر',
        'ml-mp-2': 'تجزیه‌کننده لاکتوز به قندهای ساده‌تر',
        'ml-mp-3': 'عامل ادراک شیرینی ملایم بدون شکر افزوده',
      },
    },
    timeSpentSeconds: 12,
    timeLimitSeconds: 35,
  });
  assert.equal(matchRight.isCorrect, true);
  assert.equal(hasSubmittedAnswerInput(byId('Q-122'), { matchingSelections: { 'ml-mp-1': 'x' } }), false);

  // Fill in the blank (with Arabic/Persian normalization)
  assert.equal(normalizeBlankAnswer(' لاكتوز '), normalizeBlankAnswer('لاکتوز'));
  const fbRight = evaluateQuestionAnswer({
    question: byId('Q-123'),
    answer: { blankText: '  لاكتوز  ' },
    timeSpentSeconds: 8,
    timeLimitSeconds: 35,
  });
  assert.equal(fbRight.isCorrect, true);
});

test('session result and learning stats aggregate completed games accurately', () => {
  const store = buildInitialContentStore(BARGONJ_DEMO_DATASET.categories, BARGONJ_DEMO_DATASET.products);
  const q101 = store.questions.find((q) => q.id === 'Q-101')!;
  const q102 = store.questions.find((q) => q.id === 'Q-102')!;

  const e1 = evaluateQuestionAnswer({
    question: q101,
    answer: { selectedOptionId: 'opt-2' },
    timeSpentSeconds: 5,
    timeLimitSeconds: 25,
  });
  const e2 = evaluateQuestionAnswer({
    question: q102,
    answer: { selectedOptionId: 'true' },
    timeSpentSeconds: 10,
    timeLimitSeconds: 25,
  });

  const session = calculateGameSessionResult({
    config: {
      mode: 'product_challenge',
      categoryId: 'all',
      productId: 'all',
      difficulty: 'all',
      questionCount: 5,
    },
    evaluations: [e1, e2],
    scoringConfig: DEFAULT_SCORING_CONFIG,
  });

  assert.equal(session.totalQuestions, 2);
  assert.equal(session.correctCount, 1);
  assert.equal(session.incorrectCount, 1);
  assert.equal(session.accuracyPercent, 50);
  assert.equal(session.totalTimeSpentSeconds, 15);
  assert.deepEqual(session.incorrectQuestionIds, ['Q-102']);
  assert.equal(session.productsCoveredIds.length, 2);

  const stats = computeGameLearningStats([session], store.products, store.categories, store.questions);
  assert.equal(stats.gamesPlayed, 1);
  assert.equal(stats.overallAccuracy, 50);
  assert.equal(stats.frequentlyMissedTopics.length, 1);
  assert.equal(stats.frequentlyMissedTopics[0]?.questionId, 'Q-102');

  const emptyStats = computeGameLearningStats([], store.products, store.categories, store.questions);
  assert.equal(emptyStats.gamesPlayed, 0);
  assert.equal(emptyStats.overallAccuracy, 0);
});

test('daily challenge picker deterministically returns a Published verified question', () => {
  const store = buildInitialContentStore(BARGONJ_DEMO_DATASET.categories, BARGONJ_DEMO_DATASET.products);
  const pickA = pickDailyChallengeQuestion(store.questions, '2026-12-24');
  const pickB = pickDailyChallengeQuestion(store.questions, '2026-12-24');
  assert.ok(pickA);
  assert.equal(pickA.id, pickB?.id);
  assert.equal(isQuestionPlayable(pickA), true);
});
