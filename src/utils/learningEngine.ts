import type {
  GameSessionResult,
  KnowledgeAreaStatus,
  LearningActivityLogItem,
  LearningNotificationItem,
  LearningPath,
  LearningProfileState,
  LearningRecommendation,
  MasteryLevel,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  ProductKnowledgeRecord,
  Question,
  QuestionReviewState,
  SpacedRepetitionConfig,
  UserProgressState,
} from '../types/domain';
import { createNowDisplayTimestamp, createNowIsoDate } from './adminLogic';
import { formatNumber } from './formatters';
import { isQuestionPlayable } from './gameEngine';

/**
 * Configurable Spaced Repetition & Mastery rules for BARGONJ Phase 5.
 * Suggested intervals: 1 day → 3 days → 7 days → 14 days → 30 days.
 */
export const DEFAULT_SPACED_REPETITION_CONFIG: SpacedRepetitionConfig = {
  intervalDays: [1, 3, 7, 14, 30],
  staleAfterDays: 7,
  weakAccuracyThreshold: 70,
  masteryMinQuestions: 4,
  masteryMinAccuracy: 85,
  masteryMinAttempts: 2,
};

export interface MasteryLevelMeta {
  id: MasteryLevel;
  labelFa: string;
  labelEn: string;
  description: string;
  textClass: string;
  bgClass: string;
  barClass: string;
  scoreWeight: number;
}

export const MASTERY_LEVEL_META: Record<MasteryLevel, MasteryLevelMeta> = {
  not_started: {
    id: 'not_started',
    labelFa: 'شروع‌نشده',
    labelEn: 'Not Started',
    description: 'هنوز مطالعه نشده و سؤالی از این محصول پاسخ داده نشده است.',
    textClass: 'text-ink-muted',
    bgClass: 'bg-surface-subtle',
    barClass: 'bg-[#D6D0C7]',
    scoreWeight: 0,
  },
  learning: {
    id: 'learning',
    labelFa: 'در حال یادگیری',
    labelEn: 'Learning',
    description: 'مطالعه آغاز شده یا دقت پاسخ‌گویی هنوز پایین‌تر از ۵۰٪ است.',
    textClass: 'text-crimson-700',
    bgClass: 'bg-crimson-50',
    barClass: 'bg-crimson-500',
    scoreWeight: 25,
  },
  developing: {
    id: 'developing',
    labelFa: 'در حال پیشرفت',
    labelEn: 'Developing',
    description: 'حداقل ۲ سؤال پاسخ داده شده با دقت بین ۵۰ تا ۶۹ درصد (یا هنوز در حال تثبیت).',
    textClass: 'text-amber-warm-700',
    bgClass: 'bg-amber-warm-50',
    barClass: 'bg-amber-warm-500',
    scoreWeight: 55,
  },
  good: {
    id: 'good',
    labelFa: 'خوب',
    labelEn: 'Good',
    description: 'حداقل ۳ سؤال پاسخ داده شده با دقت بالای ۷۰٪؛ یک گام تا تسلط کامل.',
    textClass: 'text-[#1E5F3E]',
    bgClass: 'bg-[#EDF7F1]',
    barClass: 'bg-success-500',
    scoreWeight: 80,
  },
  mastered: {
    id: 'mastered',
    labelFa: 'مسلط',
    labelEn: 'Mastered',
    description: 'مطالعه شده + حداقل ۴ سؤال با دقت ۸۵٪ یا بیشتر در حداقل ۲ تلاش مجزا.',
    textClass: 'text-success-700',
    bgClass: 'bg-success-50',
    barClass: 'bg-success-600',
    scoreWeight: 100,
  },
};

export const KNOWLEDGE_AREA_META: Record<
  KnowledgeAreaStatus,
  { labelFa: string; textClass: string; bgClass: string; borderClass: string; barClass: string }
> = {
  strong: {
    labelFa: 'نقطه قوت',
    textClass: 'text-success-700',
    bgClass: 'bg-success-50',
    borderClass: 'border-success-100',
    barClass: 'bg-success-600',
  },
  developing: {
    labelFa: 'در حال پیشرفت',
    textClass: 'text-amber-warm-700',
    bgClass: 'bg-amber-warm-50',
    borderClass: 'border-[#F2DEC5]',
    barClass: 'bg-amber-warm-500',
  },
  weak: {
    labelFa: 'نیازمند توجه',
    textClass: 'text-crimson-700',
    bgClass: 'bg-crimson-50',
    borderClass: 'border-[#F0CDD0]',
    barClass: 'bg-crimson-600',
  },
  not_started: {
    labelFa: 'شروع‌نشده',
    textClass: 'text-ink-muted',
    bgClass: 'bg-surface-subtle',
    borderClass: 'border-border-hairline',
    barClass: 'bg-[#D6D0C7]',
  },
};

export function createEmptyLearningProfile(): LearningProfileState {
  return {
    productStudyDates: {
      'prod-cheese-feta': '2026-12-20',
      'prod-yogurt-greek': '2026-12-21',
      'prod-turkey-roasted': '2026-12-22',
    },
    reviewSchedule: {},
    processedSessionIds: [],
    recentActivities: [
      {
        id: 'init-study-turkey',
        type: 'study',
        title: 'مطالعه برش سینه بوقلمون رست‌شده',
        description: 'ثبت اولیه مطالعه کارت محصول در نسخه نمایشی.',
        isoDate: '2026-12-22',
        timestamp: 'آغاز نمایشی',
        productId: 'prod-turkey-roasted',
        categoryId: 'other',
      },
      {
        id: 'init-study-yogurt',
        type: 'study',
        title: 'مطالعه ماست یونانی پرپروتئین ساده',
        description: 'ثبت اولیه مطالعه کارت محصول در نسخه نمایشی.',
        isoDate: '2026-12-21',
        timestamp: 'آغاز نمایشی',
        productId: 'prod-yogurt-greek',
        categoryId: 'yogurt',
      },
    ],
    knowledgeTrend: [],
    reviewSessionsCompleted: 0,
    readNotificationIds: [],
    categoryAccuracySnapshots: {},
  };
}

/**
 * Adds calendar days to an ISO date string (YYYY-MM-DD) using UTC to avoid timezone drift.
 */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/**
 * Returns whole calendar day difference (toIso - fromIso).
 */
export function diffIsoDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

/**
 * Transparent, performance-based mastery assignment.
 * Opening/studying a product page alone NEVER awards Mastered status.
 */
export function determineMasteryLevel(params: {
  studied: boolean;
  questionsAnswered: number;
  accuracyPercent: number;
  attempts: number;
  config?: SpacedRepetitionConfig;
}): MasteryLevel {
  const {
    studied,
    questionsAnswered,
    accuracyPercent,
    attempts,
    config = DEFAULT_SPACED_REPETITION_CONFIG,
  } = params;

  if (!studied && questionsAnswered === 0) {
    return 'not_started';
  }

  if (
    studied &&
    questionsAnswered >= config.masteryMinQuestions &&
    accuracyPercent >= config.masteryMinAccuracy &&
    attempts >= config.masteryMinAttempts
  ) {
    return 'mastered';
  }

  if (questionsAnswered >= 3 && accuracyPercent >= 70) {
    return 'good';
  }

  if (questionsAnswered >= 2 && accuracyPercent >= 50) {
    return 'developing';
  }

  return 'learning';
}

/**
 * Updates a single question's spaced repetition review schedule.
 * - Correct answer: advances to the next configured interval (1 → 3 → 7 → 14 → 30 days).
 * - Incorrect answer: resets stage to 0 and schedules immediate review (todayIso) for reinforcement.
 */
export function updateQuestionReviewSchedule(params: {
  existing?: QuestionReviewState;
  questionId: string;
  productId: string;
  categoryId: ProductCategoryId;
  isCorrect: boolean;
  todayIso?: string;
  config?: SpacedRepetitionConfig;
}): QuestionReviewState {
  const {
    existing,
    questionId,
    productId,
    categoryId,
    isCorrect,
    todayIso = createNowIsoDate(),
    config = DEFAULT_SPACED_REPETITION_CONFIG,
  } = params;

  const intervals = config.intervalDays.length > 0 ? config.intervalDays : [1, 3, 7, 14, 30];

  if (!isCorrect) {
    return {
      questionId,
      productId,
      categoryId,
      stage: 0,
      intervalDays: intervals[0],
      lastReviewedAt: todayIso,
      nextReviewDate: todayIso,
      lastResult: 'incorrect',
      missCount: (existing?.missCount ?? 0) + 1,
      correctStreak: 0,
    };
  }

  const nextStage = existing
    ? existing.lastResult === 'incorrect'
      ? 0
      : Math.min(existing.stage + 1, intervals.length - 1)
    : 0;
  const intervalDays = intervals[nextStage] ?? intervals[intervals.length - 1];

  return {
    questionId,
    productId,
    categoryId,
    stage: nextStage,
    intervalDays,
    lastReviewedAt: todayIso,
    nextReviewDate: addDaysToIsoDate(todayIso, intervalDays),
    lastResult: 'correct',
    missCount: existing?.missCount ?? 0,
    correctStreak: (existing?.correctStreak ?? 0) + 1,
  };
}

/**
 * Computes individual ProductKnowledgeRecord for every published product.
 */
export function computeProductKnowledgeProfiles(params: {
  products: Product[];
  reviewedProductIds: string[];
  gameHistory: GameSessionResult[];
  learningProfile: LearningProfileState;
  config?: SpacedRepetitionConfig;
}): Record<string, ProductKnowledgeRecord> {
  const {
    products,
    reviewedProductIds,
    gameHistory,
    learningProfile,
    config = DEFAULT_SPACED_REPETITION_CONFIG,
  } = params;

  const reviewedSet = new Set(reviewedProductIds);
  const agg = new Map<
    string,
    { answered: number; correct: number; sessionIds: Set<string>; lastReviewDate?: string }
  >();

  for (const session of gameHistory) {
    for (const ans of session.answers) {
      const prev = agg.get(ans.productId) ?? {
        answered: 0,
        correct: 0,
        sessionIds: new Set<string>(),
      };
      prev.answered += 1;
      if (ans.isCorrect) prev.correct += 1;
      prev.sessionIds.add(session.id);
      if (!prev.lastReviewDate || session.isoDate > prev.lastReviewDate) {
        prev.lastReviewDate = session.isoDate;
      }
      agg.set(ans.productId, prev);
    }
  }

  // Gather earliest nextReviewDate per product from active review schedule
  const earliestNextReview = new Map<string, string>();
  for (const entry of Object.values(learningProfile.reviewSchedule)) {
    const current = earliestNextReview.get(entry.productId);
    if (!current || entry.nextReviewDate < current) {
      earliestNextReview.set(entry.productId, entry.nextReviewDate);
    }
  }

  const profiles: Record<string, ProductKnowledgeRecord> = {};
  for (const product of products) {
    const stats = agg.get(product.id);
    const studied = reviewedSet.has(product.id);
    const questionsAnswered = stats?.answered ?? 0;
    const correctAnswers = stats?.correct ?? 0;
    const accuracyPercent =
      questionsAnswered > 0 ? Math.round((correctAnswers / questionsAnswered) * 100) : 0;
    const attempts = stats?.sessionIds.size ?? 0;
    const lastStudyDate = learningProfile.productStudyDates[product.id];
    const lastReviewDate = stats?.lastReviewDate;
    const masteryLevel = determineMasteryLevel({
      studied,
      questionsAnswered,
      accuracyPercent,
      attempts,
      config,
    });

    profiles[product.id] = {
      productId: product.id,
      studied,
      questionsAnswered,
      correctAnswers,
      accuracyPercent,
      attempts,
      lastStudyDate,
      lastReviewDate,
      masteryLevel,
      nextReviewDate: earliestNextReview.get(product.id),
    };
  }

  return profiles;
}

/**
 * Idempotently applies a completed game session to the employee's LearningProfileState.
 * Never counts duplicate sessions twice.
 */
export function applyGameSessionToLearningProfile(params: {
  progress: UserProgressState;
  result: GameSessionResult;
  products: Product[];
  todayIso?: string;
  config?: SpacedRepetitionConfig;
}): {
  nextLearningProfile: LearningProfileState;
  updatedProducts: { productId: string; productName: string; previousLevel: MasteryLevel; nextLevel: MasteryLevel }[];
  scheduledForImmediateReview: number;
} {
  const {
    progress,
    result,
    products,
    todayIso = result.isoDate || createNowIsoDate(),
    config = DEFAULT_SPACED_REPETITION_CONFIG,
  } = params;

  const currentProfile = progress.learningProfile;
  if (currentProfile.processedSessionIds.includes(result.id)) {
    return {
      nextLearningProfile: currentProfile,
      updatedProducts: [],
      scheduledForImmediateReview: 0,
    };
  }

  const beforeProfiles = computeProductKnowledgeProfiles({
    products,
    reviewedProductIds: progress.reviewedProductIds,
    gameHistory: progress.gameHistory,
    learningProfile: currentProfile,
    config,
  });

  const nextSchedule: Record<string, QuestionReviewState> = {
    ...currentProfile.reviewSchedule,
  };
  let scheduledForImmediateReview = 0;

  for (const ans of result.answers) {
    const updated = updateQuestionReviewSchedule({
      existing: nextSchedule[ans.questionId],
      questionId: ans.questionId,
      productId: ans.productId,
      categoryId: ans.categoryId,
      isCorrect: ans.isCorrect,
      todayIso,
      config,
    });
    nextSchedule[ans.questionId] = updated;
    if (!ans.isCorrect) {
      scheduledForImmediateReview += 1;
    }
  }

  // Snapshot category accuracy before this session so notifications can detect genuine gains
  const prevCatAgg = new Map<ProductCategoryId, { answered: number; correct: number }>();
  for (const session of progress.gameHistory) {
    for (const ans of session.answers) {
      const c = prevCatAgg.get(ans.categoryId) ?? { answered: 0, correct: 0 };
      c.answered += 1;
      if (ans.isCorrect) c.correct += 1;
      prevCatAgg.set(ans.categoryId, c);
    }
  }
  const nextCategorySnapshots: Partial<Record<ProductCategoryId, number>> = {
    ...currentProfile.categoryAccuracySnapshots,
  };
  for (const [catId, data] of prevCatAgg.entries()) {
    nextCategorySnapshots[catId] = Math.round((data.correct / data.answered) * 100);
  }

  const nextHistory = [result, ...progress.gameHistory];
  const provisionalProfile: LearningProfileState = {
    ...currentProfile,
    reviewSchedule: nextSchedule,
    processedSessionIds: [result.id, ...currentProfile.processedSessionIds],
    reviewSessionsCompleted:
      currentProfile.reviewSessionsCompleted + (result.mode === 'smart_review' ? 1 : 0),
    categoryAccuracySnapshots: nextCategorySnapshots,
  };

  const afterProfiles = computeProductKnowledgeProfiles({
    products,
    reviewedProductIds: progress.reviewedProductIds,
    gameHistory: nextHistory,
    learningProfile: provisionalProfile,
    config,
  });

  const productById = new Map(products.map((p) => [p.id, p]));
  const updatedProducts: {
    productId: string;
    productName: string;
    previousLevel: MasteryLevel;
    nextLevel: MasteryLevel;
  }[] = [];
  const masteryEvents: LearningActivityLogItem[] = [];
  const order: MasteryLevel[] = ['not_started', 'learning', 'developing', 'good', 'mastered'];
  const nowTimestamp = createNowDisplayTimestamp();

  for (const pid of result.productsCoveredIds) {
    const prevLevel = beforeProfiles[pid]?.masteryLevel ?? 'not_started';
    const nextLevel = afterProfiles[pid]?.masteryLevel ?? 'not_started';
    const name = productById.get(pid)?.name ?? pid;
    updatedProducts.push({ productId: pid, productName: name, previousLevel: prevLevel, nextLevel });

    if (order.indexOf(nextLevel) > order.indexOf(prevLevel)) {
      masteryEvents.push({
        id: `act-mastery-${result.id}-${pid}`,
        type: 'mastery_up',
        title: `ارتقای سطح دانش: ${name}`,
        description: `از «${MASTERY_LEVEL_META[prevLevel].labelFa}» به «${MASTERY_LEVEL_META[nextLevel].labelFa}» ارتقا یافت.`,
        isoDate: todayIso,
        timestamp: nowTimestamp,
        productId: pid,
        categoryId: productById.get(pid)?.category,
      });
    }
  }

  const totalAnswered = nextHistory.reduce((sum, s) => sum + s.totalQuestions, 0);
  const totalCorrect = nextHistory.reduce((sum, s) => sum + s.correctCount, 0);
  const cumulativeAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const masteredProductsCount = Object.values(afterProfiles).filter(
    (p) => p.masteryLevel === 'mastered'
  ).length;

  const sessionEvent: LearningActivityLogItem = {
    id: `act-session-${result.id}`,
    type:
      result.mode === 'smart_review'
        ? 'review'
        : result.mode === 'daily_challenge'
          ? 'daily_challenge'
          : 'game',
    title: `تکمیل ${result.modeLabelFa}`,
    description: `${formatNumber(result.correctCount, progress.numeralLocale)} پاسخ صحیح از ${formatNumber(result.totalQuestions, progress.numeralLocale)} سؤال (${formatNumber(result.accuracyPercent, progress.numeralLocale)}٪ دقت).`,
    isoDate: todayIso,
    timestamp: result.completedAt || nowTimestamp,
    productId: result.productsCoveredIds[0],
  };

  const trendPoint = {
    id: `trend-${result.id}`,
    label: result.modeLabelFa,
    isoDate: todayIso,
    cumulativeAccuracy,
    totalQuestionsAnswered: totalAnswered,
    masteredProductsCount,
    sessionAccuracy: result.accuracyPercent,
  };

  return {
    nextLearningProfile: {
      ...provisionalProfile,
      recentActivities: [...masteryEvents, sessionEvent, ...currentProfile.recentActivities].slice(0, 20),
      knowledgeTrend: [...currentProfile.knowledgeTrend, trendPoint].slice(-12),
    },
    updatedProducts,
    scheduledForImmediateReview,
  };
}

export interface ReviewQueueItem {
  question: Question;
  product?: Product;
  schedule?: QuestionReviewState;
  reason: string;
  priority: number;
  isDueNow: boolean;
  daysUntilDue: number;
  sourceKind: 'incorrect' | 'overdue' | 'weak_product' | 'unstudied_product' | 'stale';
}

/**
 * Builds the employee's personalized Smart Review Queue strictly from Published & source-verified questions.
 * Never generates fake questions.
 */
export function buildSmartReviewQueue(params: {
  questions: Question[];
  products: Product[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  learningProfile: LearningProfileState;
  todayIso?: string;
  config?: SpacedRepetitionConfig;
  numeralLocale?: NumeralLocale;
}): ReviewQueueItem[] {
  const {
    questions,
    products,
    productKnowledge,
    learningProfile,
    todayIso = createNowIsoDate(),
    config = DEFAULT_SPACED_REPETITION_CONFIG,
    numeralLocale = 'fa',
  } = params;

  const playableQuestions = questions.filter(isQuestionPlayable);
  const productById = new Map(products.map((p) => [p.id, p]));
  const items: ReviewQueueItem[] = [];

  for (const question of playableQuestions) {
    const prod = productById.get(question.relatedProductId);
    if (!prod) continue;
    const schedule = learningProfile.reviewSchedule[question.id];
    const knowledge = productKnowledge[prod.id];

    if (schedule?.lastResult === 'incorrect') {
      items.push({
        question,
        product: prod,
        schedule,
        reason: 'پاسخ اشتباه در آخرین بازی — مرور زودهنگام زمان‌بندی شد.',
        priority: 100 + Math.min(20, schedule.missCount * 5),
        isDueNow: true,
        daysUntilDue: 0,
        sourceKind: 'incorrect',
      });
      continue;
    }

    if (schedule) {
      const daysUntilDue = diffIsoDays(todayIso, schedule.nextReviewDate);
      const daysSinceReview = diffIsoDays(schedule.lastReviewedAt, todayIso);
      if (daysUntilDue <= 0) {
        items.push({
          question,
          product: prod,
          schedule,
          reason: `سررسید تکرار فاصله‌دار (فاصله ${formatNumber(schedule.intervalDays, numeralLocale)} روزه) فرا رسیده است.`,
          priority: 90,
          isDueNow: true,
          daysUntilDue,
          sourceKind: 'overdue',
        });
        continue;
      }
      if (daysSinceReview >= config.staleAfterDays) {
        items.push({
          question,
          product: prod,
          schedule,
          reason: `بیش از ${formatNumber(config.staleAfterDays, numeralLocale)} روز از آخرین مرور این سؤال گذشته است.`,
          priority: 65,
          isDueNow: true,
          daysUntilDue: 0,
          sourceKind: 'stale',
        });
        continue;
      }
      // Scheduled for a future date — keep in upcoming list for transparency
      if (knowledge && knowledge.questionsAnswered > 0 && knowledge.accuracyPercent < config.weakAccuracyThreshold) {
        items.push({
          question,
          product: prod,
          schedule,
          reason: `دقت شما در «${prod.name}» کمتر از ${formatNumber(config.weakAccuracyThreshold, numeralLocale)}٪ است.`,
          priority: 75,
          isDueNow: true,
          daysUntilDue: 0,
          sourceKind: 'weak_product',
        });
      }
      continue;
    }

    // Never attempted yet
    if (knowledge && knowledge.questionsAnswered > 0 && knowledge.accuracyPercent < config.weakAccuracyThreshold) {
      items.push({
        question,
        product: prod,
        reason: `تقویت دانش محصول «${prod.name}» به دلیل دقت پایین در تلاش‌های قبلی.`,
        priority: 78,
        isDueNow: true,
        daysUntilDue: 0,
        sourceKind: 'weak_product',
      });
    } else if (!knowledge || !knowledge.studied || knowledge.questionsAnswered === 0) {
      items.push({
        question,
        product: prod,
        reason: `یادگیری تکمیل‌نشده محصول «${prod.name}» — آماده اولین سنجش.`,
        priority: 52,
        isDueNow: true,
        daysUntilDue: 0,
        sourceKind: 'unstudied_product',
      });
    }
  }

  return items.sort((a, b) => b.priority - a.priority);
}

export interface LearningPathProgress {
  path: LearningPath;
  totalProducts: number;
  studiedProducts: number;
  masteredProducts: number;
  publishedQuestionsCount: number;
  pathAccuracyPercent: number;
  answeredInPathCount: number;
  assessmentPassed: boolean;
  completionPercent: number;
  status: 'not_started' | 'in_progress' | 'completed';
}

export function computeLearningPathProgress(params: {
  path: LearningPath;
  products: Product[];
  questions: Question[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  gameHistory: GameSessionResult[];
}): LearningPathProgress {
  const { path, products, questions, productKnowledge, gameHistory } = params;
  const publishedIdSet = new Set(products.map((p) => p.id));
  const pathProductIds = path.productIds.filter((id) => publishedIdSet.has(id));
  const totalProducts = pathProductIds.length;
  const studiedProducts = pathProductIds.filter((id) => productKnowledge[id]?.studied).length;
  const masteredProducts = pathProductIds.filter(
    (id) => productKnowledge[id]?.masteryLevel === 'mastered'
  ).length;

  const pathProductSet = new Set(pathProductIds);
  const pathCategorySet = new Set(path.categoryIds);
  const publishedQuestionsCount = questions.filter(
    (q) =>
      isQuestionPlayable(q) &&
      (pathProductSet.has(q.relatedProductId) || pathCategorySet.has(q.relatedCategory))
  ).length;

  let answeredInPathCount = 0;
  let correctInPathCount = 0;
  for (const session of gameHistory) {
    for (const ans of session.answers) {
      if (pathProductSet.has(ans.productId)) {
        answeredInPathCount += 1;
        if (ans.isCorrect) correctInPathCount += 1;
      }
    }
  }

  const pathAccuracyPercent =
    answeredInPathCount > 0 ? Math.round((correctInPathCount / answeredInPathCount) * 100) : 0;

  const requiredQuizTarget = Math.max(1, Math.min(path.requiredQuizCount, publishedQuestionsCount || path.requiredQuizCount));
  const assessmentPassed =
    answeredInPathCount >= requiredQuizTarget &&
    pathAccuracyPercent >= path.minAssessmentAccuracy;

  // Weighted completion: 50% studied products + 50% quiz coverage & accuracy pass
  const studyRatio = totalProducts > 0 ? studiedProducts / totalProducts : 0;
  const quizCoverageRatio = Math.min(1, answeredInPathCount / requiredQuizTarget);
  const accuracyFactor = assessmentPassed
    ? 1
    : Math.min(0.8, pathAccuracyPercent / Math.max(1, path.minAssessmentAccuracy));
  const quizRatio = quizCoverageRatio * accuracyFactor;

  const completionPercent = Math.round((studyRatio * 0.5 + quizRatio * 0.5) * 100);
  const status: LearningPathProgress['status'] =
    completionPercent >= 100 && assessmentPassed
      ? 'completed'
      : studiedProducts > 0 || answeredInPathCount > 0
        ? 'in_progress'
        : 'not_started';

  return {
    path,
    totalProducts,
    studiedProducts,
    masteredProducts,
    publishedQuestionsCount,
    pathAccuracyPercent,
    answeredInPathCount,
    assessmentPassed,
    completionPercent: Math.min(100, completionPercent),
    status,
  };
}

export interface CategoryKnowledgeMapItem {
  category: ProductCategory;
  totalProducts: number;
  studiedProducts: number;
  masteredProducts: number;
  questionsAnswered: number;
  correctAnswers: number;
  accuracyPercent: number;
  coveragePercent: number;
  status: KnowledgeAreaStatus;
  products: Product[];
}

export function computeCategoryKnowledgeMap(params: {
  categories: ProductCategory[];
  products: Product[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  config?: SpacedRepetitionConfig;
}): CategoryKnowledgeMapItem[] {
  const {
    categories,
    products,
    productKnowledge,
    config = DEFAULT_SPACED_REPETITION_CONFIG,
  } = params;

  return categories.map((category) => {
    const catProducts = products.filter((p) => p.category === category.id);
    const totalProducts = catProducts.length;
    const studiedProducts = catProducts.filter((p) => productKnowledge[p.id]?.studied).length;
    const masteredProducts = catProducts.filter(
      (p) => productKnowledge[p.id]?.masteryLevel === 'mastered'
    ).length;

    const questionsAnswered = catProducts.reduce(
      (sum, p) => sum + (productKnowledge[p.id]?.questionsAnswered ?? 0),
      0
    );
    const correctAnswers = catProducts.reduce(
      (sum, p) => sum + (productKnowledge[p.id]?.correctAnswers ?? 0),
      0
    );
    const accuracyPercent =
      questionsAnswered > 0 ? Math.round((correctAnswers / questionsAnswered) * 100) : 0;
    const coveragePercent =
      totalProducts > 0 ? Math.round((studiedProducts / totalProducts) * 100) : 0;

    let status: KnowledgeAreaStatus = 'not_started';
    if (studiedProducts === 0 && questionsAnswered === 0) {
      status = 'not_started';
    } else if (questionsAnswered >= 2 && accuracyPercent < config.weakAccuracyThreshold) {
      status = 'weak';
    } else if (questionsAnswered >= 2 && accuracyPercent >= 80 && coveragePercent >= 50) {
      status = 'strong';
    } else {
      status = 'developing';
    }

    return {
      category,
      totalProducts,
      studiedProducts,
      masteredProducts,
      questionsAnswered,
      correctAnswers,
      accuracyPercent,
      coveragePercent,
      status,
      products: catProducts,
    };
  });
}

/**
 * Generates prioritized, transparent, need-based recommendations from real learning history.
 */
export function generatePersonalizedRecommendations(params: {
  products: Product[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  reviewQueue: ReviewQueueItem[];
  categoryMap: CategoryKnowledgeMapItem[];
  pathProgressList: LearningPathProgress[];
  config?: SpacedRepetitionConfig;
  numeralLocale?: NumeralLocale;
}): LearningRecommendation[] {
  const {
    products,
    productKnowledge,
    reviewQueue,
    categoryMap,
    pathProgressList,
    config = DEFAULT_SPACED_REPETITION_CONFIG,
    numeralLocale = 'fa',
  } = params;

  const recs: LearningRecommendation[] = [];

  // 1. Practice previously missed questions via Smart Review
  const incorrectItems = reviewQueue.filter((item) => item.sourceKind === 'incorrect');
  if (incorrectItems.length > 0) {
    recs.push({
      id: 'rec-practice-missed',
      type: 'practice_missed_questions',
      priority: 100,
      title: `مرور هوشمند ${formatNumber(incorrectItems.length, numeralLocale)} سؤال اشتباه اخیر`,
      reason: 'این سؤالات در بازی‌های قبلی اشتباه پاسخ داده شده‌اند و در صف مرور زودهنگام قرار دارند.',
      actionLabel: 'شروع مرور هوشمند',
      targetSection: 'learning',
      questionIds: incorrectItems.slice(0, 5).map((i) => i.question.id),
      accentTone: 'crimson',
    });
  }

  // 2. Weak accuracy products
  const weakProducts = products
    .filter((p) => {
      const k = productKnowledge[p.id];
      return k && k.questionsAnswered > 0 && k.accuracyPercent < config.weakAccuracyThreshold;
    })
    .sort(
      (a, b) =>
        (productKnowledge[a.id]?.accuracyPercent ?? 0) -
        (productKnowledge[b.id]?.accuracyPercent ?? 0)
    );

  for (const prod of weakProducts.slice(0, 2)) {
    const k = productKnowledge[prod.id];
    recs.push({
      id: `rec-weak-${prod.id}`,
      type: 'review_weak_product',
      priority: 92,
      title: `مرور محصول «${prod.name}»`,
      reason: `پیشنهاد مرور این محصول به دلیل دقت پایین (${formatNumber(k.accuracyPercent, numeralLocale)}٪) یا پاسخ اشتباه شما در آخرین بازی.`,
      actionLabel: 'مطالعه و تمرین',
      targetSection: 'products',
      targetProductId: prod.id,
      targetCategoryId: prod.category,
      accentTone: 'crimson',
    });
  }

  // 3. Unfinished active learning path
  const activePath = pathProgressList
    .filter((lp) => lp.status === 'in_progress')
    .sort((a, b) => b.completionPercent - a.completionPercent)[0];
  if (activePath) {
    recs.push({
      id: `rec-path-${activePath.path.id}`,
      type: 'continue_learning_path',
      priority: 82,
      title: `ادامه مسیر «${activePath.path.titleFa}»`,
      reason: `${formatNumber(activePath.completionPercent, numeralLocale)}٪ این مسیر را تکمیل کرده‌اید؛ با پایان آن یک گام بزرگ به تسلط می‌رسید.`,
      actionLabel: 'ادامه مسیر یادگیری',
      targetSection: 'learning',
      targetPathId: activePath.path.id,
      accentTone: 'orange',
    });
  }

  // 4. Newly published unstudied products
  const unstudiedNew = products.filter((p) => p.isNew && !productKnowledge[p.id]?.studied);
  if (unstudiedNew.length > 0) {
    const prod = unstudiedNew[0];
    recs.push({
      id: `rec-new-${prod.id}`,
      type: 'learn_new_product',
      priority: 74,
      title: `آشنایی با محصول جدید: ${prod.name}`,
      reason: 'این محصول تازه‌منتشرشده را هنوز مطالعه نکرده‌اید.',
      actionLabel: 'مطالعه محصول جدید',
      targetSection: 'products',
      targetProductId: prod.id,
      targetCategoryId: prod.category,
      accentTone: 'orange',
    });
  }

  // 5. Explore untouched product category
  const untouchedCat = categoryMap.find((c) => c.status === 'not_started' && c.totalProducts > 0);
  if (untouchedCat) {
    recs.push({
      id: `rec-cat-${untouchedCat.category.id}`,
      type: 'explore_category',
      priority: 64,
      title: `شروع یادگیری دسته‌بندی «${untouchedCat.category.titleFa}»`,
      reason: 'هنوز هیچ محصولی از این دسته‌بندی را مطالعه یا تمرین نکرده‌اید.',
      actionLabel: 'مشاهده محصولات دسته',
      targetSection: 'products',
      targetCategoryId: untouchedCat.category.id,
      accentTone: 'neutral',
    });
  }

  return recs.sort((a, b) => b.priority - a.priority).slice(0, 5);
}

/**
 * Generates transparent in-app learning notifications from actual demo data and user activity.
 * No push notifications or external messaging are used in Phase 5.
 */
export function generateLearningNotifications(params: {
  products: Product[];
  reviewQueue: ReviewQueueItem[];
  pathProgressList: LearningPathProgress[];
  categoryMap: CategoryKnowledgeMapItem[];
  learningProfile: LearningProfileState;
  todayIso?: string;
  numeralLocale?: NumeralLocale;
}): LearningNotificationItem[] {
  const {
    products,
    reviewQueue,
    pathProgressList,
    categoryMap,
    learningProfile,
    todayIso = createNowIsoDate(),
    numeralLocale = 'fa',
  } = params;

  const readSet = new Set(learningProfile.readNotificationIds);
  const notifications: LearningNotificationItem[] = [];

  const urgentReviews = reviewQueue.filter(
    (item) => item.sourceKind === 'incorrect' || item.sourceKind === 'overdue'
  );
  if (urgentReviews.length > 0) {
    const firstProd = urgentReviews[0].product?.name ?? 'محصولات';
    const id = `notif-review-due-${urgentReviews.length}-${urgentReviews[0].question.id}`;
    notifications.push({
      id,
      type: 'due_review',
      title: 'زمان مرور هوشمند فرا رسیده است',
      message: `${formatNumber(urgentReviews.length, numeralLocale)} سؤال (از جمله ${firstProd}) آماده مرور در صف تکرار فاصله‌دار شما است.`,
      isoDate: todayIso,
      targetSection: 'learning',
      targetProductId: urgentReviews[0].product?.id,
      isRead: readSet.has(id),
    });
  }

  const unfinishedPath = pathProgressList.find((lp) => lp.status === 'in_progress');
  if (unfinishedPath) {
    const id = `notif-path-${unfinishedPath.path.id}-${unfinishedPath.completionPercent}`;
    notifications.push({
      id,
      type: 'unfinished_path',
      title: 'مسیر یادگیری ناتمام',
      message: `مسیر «${unfinishedPath.path.titleFa}» در مرحله ${formatNumber(unfinishedPath.completionPercent, numeralLocale)}٪ است؛ ادامه مطالعه را از یاد نبرید.`,
      isoDate: todayIso,
      targetSection: 'learning',
      targetPathId: unfinishedPath.path.id,
      isRead: readSet.has(id),
    });
  }

  const latestNew = [...products]
    .filter((p) => p.isNew)
    .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded))[0];
  if (latestNew) {
    const id = `notif-new-prod-${latestNew.id}`;
    notifications.push({
      id,
      type: 'new_product',
      title: 'محصول جدید منتشر شد',
      message: `«${latestNew.name}» به کتابخانه دانش محصول اضافه شده و آماده مطالعه و تمرین است.`,
      isoDate: latestNew.dateAdded,
      targetSection: 'products',
      targetProductId: latestNew.id,
      isRead: readSet.has(id),
    });
  }

  for (const cat of categoryMap) {
    const prevSnapshot = learningProfile.categoryAccuracySnapshots[cat.category.id];
    if (
      typeof prevSnapshot === 'number' &&
      cat.questionsAnswered >= 2 &&
      cat.accuracyPercent > prevSnapshot
    ) {
      const id = `notif-cat-up-${cat.category.id}-${cat.accuracyPercent}`;
      notifications.push({
        id,
        type: 'category_improved',
        title: `پیشرفت در دسته‌بندی «${cat.category.titleFa}»`,
        message: `دقت دانش شما در این گروه از ${formatNumber(prevSnapshot, numeralLocale)}٪ به ${formatNumber(cat.accuracyPercent, numeralLocale)}٪ افزایش یافته است.`,
        isoDate: todayIso,
        targetSection: 'learning',
        isRead: readSet.has(id),
      });
    }
  }

  return notifications;
}

export interface OverallLearningSummary {
  overallProgressPercent: number;
  studiedCount: number;
  masteredCount: number;
  needsReviewCount: number;
  overallAccuracyPercent: number;
  totalProducts: number;
  dueReviewQuestionsCount: number;
  reviewSessionsCompleted: number;
}

export function computeOverallLearningSummary(params: {
  products: Product[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  reviewQueue: ReviewQueueItem[];
  gameHistory: GameSessionResult[];
  learningProfile: LearningProfileState;
  config?: SpacedRepetitionConfig;
}): OverallLearningSummary {
  const {
    products,
    productKnowledge,
    reviewQueue,
    gameHistory,
    learningProfile,
    config = DEFAULT_SPACED_REPETITION_CONFIG,
  } = params;

  const totalProducts = products.length;
  let studiedCount = 0;
  let masteredCount = 0;
  let needsReviewCount = 0;
  let weightSum = 0;

  for (const prod of products) {
    const rec = productKnowledge[prod.id];
    if (!rec) continue;
    if (rec.studied) studiedCount += 1;
    if (rec.masteryLevel === 'mastered') masteredCount += 1;
    if (
      (rec.questionsAnswered > 0 && rec.accuracyPercent < config.weakAccuracyThreshold) ||
      reviewQueue.some(
        (rq) =>
          rq.product?.id === prod.id &&
          (rq.sourceKind === 'incorrect' || rq.sourceKind === 'overdue')
      )
    ) {
      needsReviewCount += 1;
    }
    weightSum += MASTERY_LEVEL_META[rec.masteryLevel].scoreWeight;
  }

  const totalQuestions = gameHistory.reduce((sum, s) => sum + s.totalQuestions, 0);
  const totalCorrect = gameHistory.reduce((sum, s) => sum + s.correctCount, 0);
  const overallAccuracyPercent =
    totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  const overallProgressPercent =
    totalProducts > 0 ? Math.round(weightSum / totalProducts) : 0;

  const dueReviewQuestionsCount = reviewQueue.filter(
    (item) => item.sourceKind === 'incorrect' || item.sourceKind === 'overdue' || item.sourceKind === 'weak_product' || item.sourceKind === 'stale'
  ).length;

  return {
    overallProgressPercent,
    studiedCount,
    masteredCount,
    needsReviewCount,
    overallAccuracyPercent,
    totalProducts,
    dueReviewQuestionsCount,
    reviewSessionsCompleted: learningProfile.reviewSessionsCompleted,
  };
}
