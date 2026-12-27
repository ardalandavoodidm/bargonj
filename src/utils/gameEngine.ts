import type {
  GameConfig,
  GameModeId,
  GameQuestionCount,
  GameSessionResult,
  Product,
  ProductCategory,
  ProductCategoryId,
  Question,
  QuestionAnswerInput,
  QuestionEvaluationResult,
  ScoringConfig,
  StatementFeedbackItem,
} from '../types/domain';
import { createNowDisplayTimestamp, createNowIsoDate, QUESTION_TYPE_LABELS } from './adminLogic';

/**
 * Centralized, configurable scoring rules for the BARGONJ Educational Game Engine.
 * Priority rule: Accuracy always outweighs speed (incorrect answers always receive 0 points).
 */
export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  correctPoints: 100,
  incorrectPoints: 0,
  maxSpeedBonus: 20,
  timerSecondsByMode: {
    quick_quiz: 25,
    correct_statements: 35,
    product_challenge: 35,
    daily_challenge: null,
    smart_review: null,
  },
  dailyChallengeRewardCoins: 40,
  dailyChallengeRewardXp: 60,
  coinsPerCorrectAnswer: 8,
  xpPerCorrectAnswer: 15,
};

export interface GameModeMeta {
  id: Exclude<GameModeId, 'daily_challenge' | 'smart_review'>;
  titleFa: string;
  titleEn: string;
  description: string;
  supportedTypesLabel: string;
  timerLabel: string;
  recommendedCount: GameQuestionCount;
  iconName: 'zap' | 'check_square' | 'layers';
}

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'quick_quiz',
    titleFa: 'آزمون سریع',
    titleEn: 'Quick Quiz',
    description:
      'سؤال‌های چندگزینه‌ای کوتاه با بازخورد فوری، توضیح علمی و امتیاز سرعت اختیاری برای پاسخ‌های صحیح.',
    supportedTypesLabel: 'چندگزینه‌ای',
    timerLabel: '۲۵ ثانیه برای هر سؤال',
    recommendedCount: 5,
    iconName: 'zap',
  },
  {
    id: 'correct_statements',
    titleFa: 'یافتن گزاره‌های درست',
    titleEn: 'Find the Correct Statements',
    description:
      'مجموعه‌ای از گزاره‌ها درباره یک محصول نمایش داده می‌شود و باید تمام موارد صحیح را هم‌زمان انتخاب کنید.',
    supportedTypesLabel: 'چندانتخابی (همه موارد درست)',
    timerLabel: '۳۵ ثانیه برای هر سؤال',
    recommendedCount: 5,
    iconName: 'check_square',
  },
  {
    id: 'product_challenge',
    titleFa: 'چالش محصول',
    titleEn: 'Product Challenge',
    description:
      'مجموعه سؤالات متنوع درباره یک محصول انتخابی شامل چندگزینه‌ای، درست/نادرست، چندانتخابی، تطبیق و جای خالی.',
    supportedTypesLabel: 'همه ۵ نوع سؤال',
    timerLabel: '۳۵ ثانیه برای هر سؤال',
    recommendedCount: 5,
    iconName: 'layers',
  },
];

export function getGameModeLabel(mode: GameModeId): string {
  if (mode === 'daily_challenge') return 'چالش روزانه';
  if (mode === 'smart_review') return 'مرور هوشمند';
  return GAME_MODES.find((m) => m.id === mode)?.titleFa ?? 'بازی آموزشی';
}

export const GAME_COUNT_OPTIONS: GameQuestionCount[] = [5, 10, 15];

/**
 * Strict eligibility filter for the game engine:
 * Only Published, source-verified questions with non-empty source and explanation are allowed.
 * Draft, Pending Review, Rejected, Archived, or unverified questions NEVER enter games.
 */
export function isQuestionPlayable(q: Question): boolean {
  return (
    q.contentStatus === 'Published' &&
    q.sourceVerified &&
    q.contentSource.trim().length > 0 &&
    q.explanation.trim().length > 0
  );
}

export function getModeAllowedQuestions(questions: Question[], mode: GameModeId): Question[] {
  const playable = questions.filter(isQuestionPlayable);
  if (mode === 'quick_quiz') {
    return playable.filter((q) => q.questionType === 'multiple_choice');
  }
  if (mode === 'correct_statements') {
    return playable.filter((q) => q.questionType === 'select_all');
  }
  return playable;
}

export interface EligiblePoolResult {
  matchedQuestions: Question[];
  totalAvailable: number;
  requiredCount: number;
  isSufficient: boolean;
}

export function getEligibleQuestionsForConfig(
  questions: Question[],
  config: GameConfig
): EligiblePoolResult {
  const modePool = getModeAllowedQuestions(questions, config.mode);
  const matched = modePool.filter((q) => {
    if (config.categoryId !== 'all' && q.relatedCategory !== config.categoryId) {
      return false;
    }
    if (config.productId !== 'all' && q.relatedProductId !== config.productId) {
      return false;
    }
    if (config.difficulty !== 'all' && q.difficulty !== config.difficulty) {
      return false;
    }
    return true;
  });

  return {
    matchedQuestions: matched,
    totalAvailable: matched.length,
    requiredCount: config.questionCount,
    isSufficient: matched.length >= config.questionCount,
  };
}

/**
 * Deterministic shuffle helper when seed is passed, or standard Fisher-Yates otherwise.
 */
export function shuffleItems<T>(items: T[], randomFn: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildGameSessionQuestions(
  questions: Question[],
  config: GameConfig,
  randomFn: () => number = Math.random
): Question[] {
  const pool = getEligibleQuestionsForConfig(questions, config);
  if (!pool.isSufficient) {
    return [];
  }
  return shuffleItems(pool.matchedQuestions, randomFn).slice(0, config.questionCount);
}

/**
 * Normalizes Persian/Arabic letter variants and extra whitespace for fair fill-in-the-blank grading.
 */
export function normalizeBlankAnswer(text: string): string {
  return text
    .trim()
    .replace(/\u200c/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function hasSubmittedAnswerInput(
  question: Question,
  input: QuestionAnswerInput
): boolean {
  switch (question.questionType) {
    case 'multiple_choice':
    case 'true_false':
      return Boolean(input.selectedOptionId);
    case 'select_all':
      return (input.selectedOptionIds?.length ?? 0) > 0;
    case 'matching': {
      const pairs = question.matchingPairs ?? [];
      if (pairs.length === 0) return false;
      const selections = input.matchingSelections ?? {};
      return pairs.every((pair) => Boolean(selections[pair.id]));
    }
    case 'fill_blank':
      return Boolean(input.blankText?.trim());
  }
}

/**
 * Evaluates any of the 5 supported question types using the centralized ScoringConfig.
 * Speed bonus is strictly gated behind accuracy (`isCorrect === true`).
 */
export function evaluateQuestionAnswer(params: {
  question: Question;
  answer: QuestionAnswerInput;
  timeSpentSeconds: number;
  timeLimitSeconds: number | null;
  timedOut?: boolean;
  scoringConfig?: ScoringConfig;
}): QuestionEvaluationResult {
  const {
    question,
    answer,
    timeSpentSeconds,
    timeLimitSeconds,
    timedOut = false,
    scoringConfig = DEFAULT_SCORING_CONFIG,
  } = params;

  const clampedTime = Math.max(0, Math.round(timeSpentSeconds));
  let isCorrect = false;
  let selectedAnswerSummary = 'پاسخی ثبت نشد';
  let correctAnswerSummary = '';
  let statementFeedback: StatementFeedbackItem[] | undefined;

  if (question.questionType === 'multiple_choice') {
    const selectedOpt = question.options.find((o) => o.id === answer.selectedOptionId);
    const correctOpt = question.options.find((o) => o.id === question.correctAnswer);
    isCorrect = !timedOut && Boolean(selectedOpt) && selectedOpt?.id === question.correctAnswer;
    selectedAnswerSummary = timedOut ? 'زمان به پایان رسید' : selectedOpt?.text ?? 'پاسخی انتخاب نشد';
    correctAnswerSummary = correctOpt?.text ?? question.correctAnswer;
  } else if (question.questionType === 'true_false') {
    const toLabel = (v?: string) => (v === 'true' ? 'درست' : v === 'false' ? 'نادرست' : 'انتخاب نشده');
    isCorrect = !timedOut && answer.selectedOptionId === question.correctAnswer;
    selectedAnswerSummary = timedOut ? 'زمان به پایان رسید' : toLabel(answer.selectedOptionId);
    correctAnswerSummary = toLabel(question.correctAnswer);
  } else if (question.questionType === 'select_all') {
    const correctIds = new Set(question.correctOptionIds ?? []);
    const selectedIds = new Set(timedOut ? [] : answer.selectedOptionIds ?? []);
    statementFeedback = question.options.map((opt) => ({
      id: opt.id,
      text: opt.text,
      selected: selectedIds.has(opt.id),
      isActuallyCorrect: correctIds.has(opt.id),
    }));

    const exactMatch =
      !timedOut &&
      selectedIds.size === correctIds.size &&
      [...correctIds].every((id) => selectedIds.has(id));
    isCorrect = exactMatch;

    selectedAnswerSummary = timedOut
      ? 'زمان به پایان رسید'
      : question.options
          .filter((o) => selectedIds.has(o.id))
          .map((o) => o.text)
          .join(' | ') || 'موردی انتخاب نشد';

    correctAnswerSummary = question.options
      .filter((o) => correctIds.has(o.id))
      .map((o) => o.text)
      .join(' | ');
  } else if (question.questionType === 'matching') {
    const pairs = question.matchingPairs ?? [];
    const selections = answer.matchingSelections ?? {};
    isCorrect =
      !timedOut &&
      pairs.length > 0 &&
      pairs.every((pair) => selections[pair.id] === pair.match);

    selectedAnswerSummary = timedOut
      ? 'زمان به پایان رسید'
      : pairs
          .map((pair) => `${pair.prompt} ← ${selections[pair.id] ?? 'بدون پاسخ'}`)
          .join(' | ');

    correctAnswerSummary = pairs.map((pair) => `${pair.prompt} ← ${pair.match}`).join(' | ');
  } else if (question.questionType === 'fill_blank') {
    const userNorm = normalizeBlankAnswer(answer.blankText ?? '');
    const acceptedList = question.correctAnswer
      .split(/[\/،]/)
      .map((part) => normalizeBlankAnswer(part))
      .filter(Boolean);
    isCorrect = !timedOut && userNorm.length > 0 && acceptedList.includes(userNorm);
    selectedAnswerSummary = timedOut
      ? 'زمان به پایان رسید'
      : answer.blankText?.trim() || 'پاسخی وارد نشد';
    correctAnswerSummary = question.correctAnswer;
  }

  const basePoints = isCorrect ? scoringConfig.correctPoints : scoringConfig.incorrectPoints;
  let speedBonus = 0;
  if (isCorrect && timeLimitSeconds && timeLimitSeconds > 0 && scoringConfig.maxSpeedBonus > 0) {
    const remainingRatio = Math.max(0, Math.min(1, (timeLimitSeconds - clampedTime) / timeLimitSeconds));
    speedBonus = Math.round(scoringConfig.maxSpeedBonus * remainingRatio);
  }

  return {
    questionId: question.id,
    questionText: question.questionText,
    questionType: question.questionType,
    productId: question.relatedProductId,
    categoryId: question.relatedCategory,
    difficulty: question.difficulty,
    isCorrect,
    timedOut,
    earnedPoints: basePoints + speedBonus,
    basePoints,
    speedBonus,
    timeSpentSeconds: clampedTime,
    selectedAnswerSummary,
    correctAnswerSummary,
    explanation: question.explanation,
    statementFeedback,
  };
}

export function calculateGameSessionResult(params: {
  config: GameConfig;
  evaluations: QuestionEvaluationResult[];
  scoringConfig?: ScoringConfig;
  dailyChallengeKey?: string;
}): GameSessionResult {
  const {
    config,
    evaluations,
    scoringConfig = DEFAULT_SCORING_CONFIG,
    dailyChallengeKey,
  } = params;

  const totalQuestions = evaluations.length;
  const correctCount = evaluations.filter((e) => e.isCorrect).length;
  const incorrectCount = totalQuestions - correctCount;
  const accuracyPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const totalTimeSpentSeconds = evaluations.reduce((sum, e) => sum + e.timeSpentSeconds, 0);
  const basePointsTotal = evaluations.reduce((sum, e) => sum + e.basePoints, 0);
  const speedBonusTotal = evaluations.reduce((sum, e) => sum + e.speedBonus, 0);
  const totalPoints = basePointsTotal + speedBonusTotal;

  const isDaily = config.mode === 'daily_challenge';
  const rewardCoins = isDaily
    ? correctCount > 0
      ? scoringConfig.dailyChallengeRewardCoins
      : 0
    : correctCount * scoringConfig.coinsPerCorrectAnswer;
  const rewardXp = isDaily
    ? correctCount > 0
      ? scoringConfig.dailyChallengeRewardXp
      : 0
    : correctCount * scoringConfig.xpPerCorrectAnswer;

  const productsCoveredIds = Array.from(new Set(evaluations.map((e) => e.productId)));
  const incorrectQuestionIds = evaluations.filter((e) => !e.isCorrect).map((e) => e.questionId);

  return {
    id: `game-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    mode: config.mode,
    modeLabelFa: getGameModeLabel(config.mode),
    completedAt: createNowDisplayTimestamp(),
    isoDate: createNowIsoDate(),
    totalQuestions,
    correctCount,
    incorrectCount,
    accuracyPercent,
    totalTimeSpentSeconds,
    totalPoints,
    basePointsTotal,
    speedBonusTotal,
    rewardCoins,
    rewardXp,
    productsCoveredIds,
    incorrectQuestionIds,
    answers: evaluations,
    configSnapshot: { ...config },
    dailyChallengeKey,
  };
}

export function getPerformanceMessage(accuracyPercent: number): {
  title: string;
  body: string;
  tone: 'success' | 'warm' | 'neutral';
} {
  if (accuracyPercent >= 85) {
    return {
      title: 'تسلط عالی!',
      body: 'شناخت بسیار دقیقی از ویژگی‌ها و نکات آموزشی محصولات دارید. همین روند را حفظ کنید.',
      tone: 'success',
    };
  }
  if (accuracyPercent >= 60) {
    return {
      title: 'عملکرد خوب و رو به رشد',
      body: 'بیشتر مفاهیم را درست پاسخ دادید. با مرور پاسخ‌های اشتباه، تسلطتان کامل می‌شود.',
      tone: 'warm',
    };
  }
  return {
    title: 'شروع خوب برای یادگیری',
    body: 'هدف بازی یادگیری است! توضیح پاسخ‌های اشتباه و کارت محصول مرتبط را مرور کنید و دوباره امتحان نمایید.',
    tone: 'neutral',
  };
}

/**
 * Deterministic daily challenge question picker from the Published, source-verified question bank.
 */
export function getTodayDailyChallengeKey(dateIso: string = createNowIsoDate()): string {
  return `daily-${dateIso}`;
}

export function pickDailyChallengeQuestion(
  questions: Question[],
  dateIso: string = createNowIsoDate()
): Question | null {
  const playable = questions.filter(isQuestionPlayable);
  if (playable.length === 0) return null;

  let hash = 0;
  for (let i = 0; i < dateIso.length; i += 1) {
    hash = (hash * 31 + dateIso.charCodeAt(i)) % 2_147_483_647;
  }
  const index = Math.abs(hash) % playable.length;
  return playable[index] ?? playable[0];
}

export interface AccuracyBreakdownItem {
  id: string;
  label: string;
  answered: number;
  correct: number;
  accuracyPercent: number;
}

export interface MissedTopicItem {
  questionId: string;
  label: string;
  productName: string;
  missCount: number;
  questionTypeLabel: string;
}

export interface GameLearningStats {
  gamesPlayed: number;
  totalQuestionsAnswered: number;
  totalCorrect: number;
  overallAccuracy: number;
  totalPointsEarned: number;
  accuracyByCategory: AccuracyBreakdownItem[];
  accuracyByProduct: AccuracyBreakdownItem[];
  frequentlyMissedTopics: MissedTopicItem[];
  recentGames: GameSessionResult[];
}

/**
 * Aggregates ONLY completed GameSessionResult records into employee learning stats.
 * Opening a game without finishing NEVER updates learning progress.
 */
export function computeGameLearningStats(
  gameHistory: GameSessionResult[],
  products: Product[],
  categories: ProductCategory[],
  questions: Question[]
): GameLearningStats {
  const productById = new Map(products.map((p) => [p.id, p]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const questionById = new Map(questions.map((q) => [q.id, q]));

  const categoryAgg = new Map<ProductCategoryId, { answered: number; correct: number }>();
  const productAgg = new Map<string, { answered: number; correct: number }>();
  const missAgg = new Map<string, { count: number; productId: string; fallbackText: string; type: Question['questionType'] }>();

  let totalQuestionsAnswered = 0;
  let totalCorrect = 0;
  let totalPointsEarned = 0;

  for (const session of gameHistory) {
    totalPointsEarned += session.totalPoints;
    for (const ans of session.answers) {
      totalQuestionsAnswered += 1;
      if (ans.isCorrect) totalCorrect += 1;

      const cPrev = categoryAgg.get(ans.categoryId) ?? { answered: 0, correct: 0 };
      categoryAgg.set(ans.categoryId, {
        answered: cPrev.answered + 1,
        correct: cPrev.correct + (ans.isCorrect ? 1 : 0),
      });

      const pPrev = productAgg.get(ans.productId) ?? { answered: 0, correct: 0 };
      productAgg.set(ans.productId, {
        answered: pPrev.answered + 1,
        correct: pPrev.correct + (ans.isCorrect ? 1 : 0),
      });

      if (!ans.isCorrect) {
        const mPrev = missAgg.get(ans.questionId);
        missAgg.set(ans.questionId, {
          count: (mPrev?.count ?? 0) + 1,
          productId: ans.productId,
          fallbackText: ans.questionText,
          type: ans.questionType,
        });
      }
    }
  }

  const accuracyByCategory: AccuracyBreakdownItem[] = [...categoryAgg.entries()]
    .map(([id, data]) => ({
      id,
      label: categoryById.get(id)?.titleFa ?? id,
      answered: data.answered,
      correct: data.correct,
      accuracyPercent: Math.round((data.correct / data.answered) * 100),
    }))
    .sort((a, b) => b.answered - a.answered);

  const accuracyByProduct: AccuracyBreakdownItem[] = [...productAgg.entries()]
    .map(([id, data]) => ({
      id,
      label: productById.get(id)?.name ?? id,
      answered: data.answered,
      correct: data.correct,
      accuracyPercent: Math.round((data.correct / data.answered) * 100),
    }))
    .sort((a, b) => b.answered - a.answered);

  const frequentlyMissedTopics: MissedTopicItem[] = [...missAgg.entries()]
    .map(([questionId, data]) => {
      const q = questionById.get(questionId);
      return {
        questionId,
        label: q?.educationalObjective || data.fallbackText.slice(0, 60),
        productName: productById.get(data.productId)?.name ?? 'محصول مرتبط',
        missCount: data.count,
        questionTypeLabel: QUESTION_TYPE_LABELS[data.type],
      };
    })
    .sort((a, b) => b.missCount - a.missCount)
    .slice(0, 5);

  return {
    gamesPlayed: gameHistory.length,
    totalQuestionsAnswered,
    totalCorrect,
    overallAccuracy:
      totalQuestionsAnswered > 0
        ? Math.round((totalCorrect / totalQuestionsAnswered) * 100)
        : 0,
    totalPointsEarned,
    accuracyByCategory,
    accuracyByProduct,
    frequentlyMissedTopics,
    recentGames: gameHistory.slice(0, 8),
  };
}

export function formatDurationSeconds(seconds: number, locale: 'fa' | 'en' = 'fa'): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const digitMap = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const fmt = (n: number) =>
    locale === 'fa'
      ? String(n).replace(/\d/g, (d) => digitMap[Number(d)] ?? d)
      : String(n);
  if (mins === 0) return `${fmt(secs)} ثانیه`;
  return `${fmt(mins)} دقیقه و ${fmt(secs)} ثانیه`;
}
