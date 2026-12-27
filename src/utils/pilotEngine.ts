import type { DifficultyLevel, Product, ProductCategoryId, Question } from '../types/domain';
import type { FeedbackReport } from '../types/qa';
import type {
  ActualCostEntry,
  AssessmentPhase,
  CostEstimateRow,
  ExtendedPilotConfig,
  IssuePriority,
  IssueTriageMeta,
  PilotAssessmentAttempt,
  PilotOutcomeClassification,
  PilotParticipant,
  PilotReadinessCheck,
  PilotRolloutDecision,
  PilotSuccessCriterion,
  PilotSurveyRatings,
  PilotSurveyResponse,
  RolloutDecisionType,
} from '../types/pilot';

export const READINESS_STATUS_LABELS = {
  verified: 'تأییدشده',
  pending: 'در انتظار',
  blocked: 'مسدود',
  not_applicable: 'غیرمرتبط',
} as const;

export const OUTCOME_CLASSIFICATION_LABELS: Record<PilotOutcomeClassification, string> = {
  successful: 'موفق (Successful)',
  successful_with_improvements: 'موفق با نیاز به بهبود',
  inconclusive: 'نامشخص / داده ناکافی (Inconclusive)',
  unsuccessful: 'ناموفق (Unsuccessful)',
};

export const ROLLOUT_DECISION_LABELS: Record<RolloutDecisionType, string> = {
  extend_pilot: 'تمدید دوره پایلوت',
  improve_and_repeat: 'بهبود محصول و تکرار پایلوت',
  expand_selected_units: 'گسترش به واحدهای منتخب',
  approve_broader_deployment: 'تأیید استقرار گسترده سازمانی',
  stop_pending_corrections: 'توقف استقرار تا رفع اصلاحات اساسی',
};

export const ISSUE_PRIORITY_LABELS: Record<IssuePriority, string> = {
  critical: 'بحرانی',
  high: 'بالا',
  medium: 'متوسط',
  low: 'کم',
};

export const SURVEY_DIMENSION_LABELS: Record<keyof PilotSurveyRatings, string> = {
  easeOfUse: 'سهولت استفاده',
  contentClarity: 'وضوح محتوای آموزشی',
  gameEnjoyment: 'جذابیت بازی‌ها',
  recommendationRelevance: 'ارتباط پیشنهادهای یادگیری',
  motivationToContinue: 'انگیزه برای ادامه',
  workplaceUsefulness: 'کاربرد عملی در کار',
  technicalReliability: 'پایداری فنی (نبود خطا)',
};

export interface ReadinessGateSummary {
  totalMandatory: number;
  verifiedMandatory: number;
  autoVerifiedCount: number;
  manualVerifiedCount: number;
  blockingChecks: PilotReadinessCheck[];
  canActivate: boolean;
}

/**
 * Evaluates mandatory readiness gates before allowing Planning -> Active.
 */
export function evaluateReadinessGate(
  checks: PilotReadinessCheck[],
  realRewardsEnabled: boolean
): ReadinessGateSummary {
  const mandatoryChecks = checks.filter(
    (c) => c.required || (Boolean(c.requiredWhenRealRewards) && realRewardsEnabled)
  );
  const blockingChecks = mandatoryChecks.filter(
    (c) => c.status !== 'verified' && c.status !== 'not_applicable'
  );
  const verifiedMandatory = mandatoryChecks.length - blockingChecks.length;
  const autoVerifiedCount = checks.filter(
    (c) => c.status === 'verified' && c.verificationSource === 'auto'
  ).length;
  const manualVerifiedCount = checks.filter(
    (c) => c.status === 'verified' && c.verificationSource === 'manual'
  ).length;

  return {
    totalMandatory: mandatoryChecks.length,
    verifiedMandatory,
    autoVerifiedCount,
    manualVerifiedCount,
    blockingChecks,
    canActivate: mandatoryChecks.length > 0 && blockingChecks.length === 0,
  };
}

export function validatePilotConfig(config: ExtendedPilotConfig): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (config.name.trim().length < 3) {
    errors.push('نام پایلوت باید حداقل ۳ کاراکتر باشد.');
  }
  if (!config.startDateIso || !config.endDateIso || config.endDateIso < config.startDateIso) {
    errors.push('بازه زمانی پایلوت معتبر نیست.');
  }
  if (config.objectives.filter((o) => o.trim().length > 0).length === 0) {
    errors.push('حداقل یک هدف مشخص برای پایلوت ثبت کنید.');
  }
  if (config.selectedProductIds.length === 0) {
    errors.push('حداقل یک محصول منتشرشده برای پایلوت انتخاب کنید.');
  }
  if (config.targetParticipantsCount < 1) {
    errors.push('تعداد هدف شرکت‌کنندگان باید حداقل ۱ نفر باشد.');
  } else if (config.targetParticipantsCount < 20 || config.targetParticipantsCount > 50) {
    warnings.push('پیشنهاد برای موج اول پایلوت محدود، بازه ۲۰ تا ۵۰ نفر است.');
  }
  if (config.participatingUnits.filter((u) => u.trim().length > 0).length === 0) {
    warnings.push('هنوز واحد سازمانی شرکت‌کننده مشخص نشده است.');
  }
  return { valid: errors.length === 0, errors, warnings };
}

export function updateSuccessCriterionWithAudit(params: {
  criterion: PilotSuccessCriterion;
  nextTargetValue: number;
  reason: string;
  actorName: string;
  isoDate: string;
  pilotIsActiveOrCompleted: boolean;
}): { updated?: PilotSuccessCriterion; error?: string } {
  const { criterion, nextTargetValue, reason, actorName, isoDate, pilotIsActiveOrCompleted } = params;
  if (!Number.isFinite(nextTargetValue) || nextTargetValue < 0) {
    return { error: 'مقدار هدف باید عدد نامنفی معتبر باشد.' };
  }
  if (pilotIsActiveOrCompleted && reason.trim().length < 5) {
    return { error: 'تغییر معیار موفقیت پس از شروع پایلوت نیازمند ثبت دلیل (حداقل ۵ کاراکتر) است.' };
  }
  if (nextTargetValue === criterion.targetValue) {
    return { updated: criterion };
  }
  return {
    updated: {
      ...criterion,
      targetValue: nextTargetValue,
      history: [
        {
          id: `SC-${Date.now().toString(36)}`,
          changedAtIso: isoDate,
          actorName: actorName.trim() || 'ادمین',
          previousTarget: criterion.targetValue,
          nextTarget: nextTargetValue,
          reason: reason.trim() || 'تنظیم اولیه پیش از شروع پایلوت',
        },
        ...criterion.history,
      ],
    },
  };
}

export interface BalancedAssessmentFormResult {
  formId: string;
  phase: AssessmentPhase;
  questions: Question[];
  hasSeparateQuestions: boolean;
  difficultyCounts: Record<DifficultyLevel, number>;
}

/**
 * Selects published questions aligned to selected products with balanced difficulty.
 * For post/retention phases, prefers distinct questions not used in baseline.
 */
export function buildBalancedAssessmentQuestions(params: {
  eligibleQuestions: Question[];
  selectedProductIds: string[];
  phase: AssessmentPhase;
  excludeQuestionIds?: string[];
  maxQuestions?: number;
}): BalancedAssessmentFormResult {
  const { eligibleQuestions, selectedProductIds, phase, maxQuestions = 6 } = params;
  const excludeSet = new Set(params.excludeQuestionIds ?? []);
  const productSet = new Set(selectedProductIds);

  const inScope = eligibleQuestions.filter(
    (q) =>
      q.contentStatus === 'Published' &&
      q.sourceVerified &&
      (productSet.size === 0 || productSet.has(q.relatedProductId))
  );

  const preferredPool =
    phase !== 'baseline' && excludeSet.size > 0
      ? inScope.filter((q) => !excludeSet.has(q.id))
      : inScope;

  const hasSeparateQuestions = phase === 'baseline' || preferredPool.length >= Math.min(3, inScope.length);
  const workingPool = preferredPool.length >= 2 ? preferredPool : inScope;

  const buckets: Record<DifficultyLevel, Question[]> = {
    easy: workingPool.filter((q) => q.difficulty === 'easy'),
    medium: workingPool.filter((q) => q.difficulty === 'medium'),
    hard: workingPool.filter((q) => q.difficulty === 'hard'),
  };

  const selected: Question[] = [];
  const order: DifficultyLevel[] = ['easy', 'medium', 'hard'];
  let idx = 0;
  while (selected.length < maxQuestions) {
    const level = order[idx % order.length];
    const next = buckets[level].shift();
    if (next) {
      selected.push(next);
    } else if (buckets.easy.length === 0 && buckets.medium.length === 0 && buckets.hard.length === 0) {
      break;
    }
    idx += 1;
  }

  const difficultyCounts: Record<DifficultyLevel, number> = {
    easy: selected.filter((q) => q.difficulty === 'easy').length,
    medium: selected.filter((q) => q.difficulty === 'medium').length,
    hard: selected.filter((q) => q.difficulty === 'hard').length,
  };

  return {
    formId: `FORM-${phase.toUpperCase()}-${selected.length}`,
    phase,
    questions: selected,
    hasSeparateQuestions,
    difficultyCounts,
  };
}

export function gradeAssessmentAttempt(params: {
  questions: Question[];
  answersByQuestionId: Record<string, string>;
}): {
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  byCategory: Partial<Record<ProductCategoryId, { correct: number; total: number }>>;
  byProduct: Record<string, { correct: number; total: number }>;
} {
  let correctCount = 0;
  const byCategory: Partial<Record<ProductCategoryId, { correct: number; total: number }>> = {};
  const byProduct: Record<string, { correct: number; total: number }> = {};

  for (const q of params.questions) {
    const raw = (params.answersByQuestionId[q.id] ?? '').trim();
    let isCorrect = false;
    if (q.questionType === 'multiple_choice' || q.questionType === 'true_false') {
      isCorrect = raw === q.correctAnswer;
    } else if (q.questionType === 'fill_blank') {
      isCorrect = raw.toLowerCase() === q.correctAnswer.trim().toLowerCase();
    } else if (q.questionType === 'select_all') {
      const selected = raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .sort();
      const expected = [...(q.correctOptionIds ?? [])].sort();
      isCorrect =
        expected.length > 0 &&
        selected.length === expected.length &&
        selected.every((v, i) => v === expected[i]);
    } else if (q.questionType === 'matching') {
      isCorrect = raw === 'matched_ok';
    }

    if (isCorrect) correctCount += 1;

    const prevCat = byCategory[q.relatedCategory] ?? { correct: 0, total: 0 };
    byCategory[q.relatedCategory] = {
      correct: prevCat.correct + (isCorrect ? 1 : 0),
      total: prevCat.total + 1,
    };

    const prevProd = byProduct[q.relatedProductId] ?? { correct: 0, total: 0 };
    byProduct[q.relatedProductId] = {
      correct: prevProd.correct + (isCorrect ? 1 : 0),
      total: prevProd.total + 1,
    };
  }

  const totalQuestions = params.questions.length;
  return {
    totalQuestions,
    correctCount,
    scorePercent: totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0,
    byCategory,
    byProduct,
  };
}

/**
 * Prevents overwriting an existing locked baseline assessment for the same participant.
 */
export function recordAssessmentSafely(
  existingAttempts: PilotAssessmentAttempt[],
  nextAttempt: PilotAssessmentAttempt
): { attempts: PilotAssessmentAttempt[]; saved: boolean; error?: string } {
  if (nextAttempt.phase === 'baseline') {
    const alreadyExists = existingAttempts.some(
      (a) =>
        a.pilotId === nextAttempt.pilotId &&
        a.participantId === nextAttempt.participantId &&
        a.phase === 'baseline' &&
        a.locked
    );
    if (alreadyExists) {
      return {
        attempts: existingAttempts,
        saved: false,
        error: 'آزمون پایه (Baseline) قبلاً برای این شرکت‌کننده قفل شده است و قابل بازنویسی نیست.',
      };
    }
  }
  return {
    attempts: [nextAttempt, ...existingAttempts],
    saved: true,
  };
}

export interface ParticipantFunnelSummary {
  total: number;
  registered: number;
  activated: number;
  dailyActive: number;
  weeklyActive: number;
  completed: number;
  withdrawn: number;
  activationRatePercent: number;
  weeklyActiveRatePercent: number;
  completionRatePercent: number;
  averageAccuracyPercent: number;
  totalQuestionsAnswered: number;
  totalGamesCompleted: number;
  totalScheduledReviews: number;
  totalLearningPathsCompleted: number;
}

export function computeParticipantFunnel(
  participants: PilotParticipant[],
  referenceIsoDate: string = new Date().toISOString().slice(0, 10)
): ParticipantFunnelSummary {
  const total = participants.length;
  const registered = participants.filter((p) => p.registrationStatus === 'registered').length;
  // Passive login/browsing alone does NOT count as activated or completed learning.
  const activated = participants.filter(
    (p) =>
      p.participationStatus === 'active' &&
      (p.questionsAnsweredCount > 0 || p.gamesCompletedCount > 0 || p.productsStudiedCount > 0)
  ).length;
  const refMs = Date.parse(referenceIsoDate);
  const dailyActive = participants.filter(
    (p) => p.lastActiveIso && Math.abs(refMs - Date.parse(p.lastActiveIso)) <= 1 * 86_400_000
  ).length;
  const weeklyActive = participants.filter(
    (p) => p.lastActiveIso && Math.abs(refMs - Date.parse(p.lastActiveIso)) <= 7 * 86_400_000
  ).length;
  const completed = participants.filter((p) => p.completionStatus === 'completed').length;
  const withdrawn = participants.filter((p) => p.participationStatus === 'withdrawn').length;

  const withAnswers = participants.filter((p) => p.questionsAnsweredCount > 0);
  const averageAccuracyPercent =
    withAnswers.length > 0
      ? Math.round(withAnswers.reduce((s, p) => s + p.accuracyPercent, 0) / withAnswers.length)
      : 0;

  return {
    total,
    registered,
    activated,
    dailyActive,
    weeklyActive,
    completed,
    withdrawn,
    activationRatePercent: registered > 0 ? Math.round((activated / registered) * 100) : 0,
    weeklyActiveRatePercent: registered > 0 ? Math.round((weeklyActive / registered) * 100) : 0,
    completionRatePercent: registered > 0 ? Math.round((completed / registered) * 100) : 0,
    averageAccuracyPercent,
    totalQuestionsAnswered: participants.reduce((s, p) => s + p.questionsAnsweredCount, 0),
    totalGamesCompleted: participants.reduce((s, p) => s + p.gamesCompletedCount, 0),
    totalScheduledReviews: participants.reduce((s, p) => s + p.scheduledReviewsCompleted, 0),
    totalLearningPathsCompleted: participants.reduce((s, p) => s + p.learningPathsCompleted, 0),
  };
}

export interface LearningImpactMetrics {
  baselineCount: number;
  postCount: number;
  retentionCount: number;
  pairedCount: number;
  averageBaseline: number;
  averagePost: number;
  averageRetention: number;
  absoluteImprovementPoints: number;
  percentagePointGain: number;
  retentionDropPoints: number;
  participationRatePercent: number;
  hasComparisonGroup: boolean;
  byCategory: Array<{ categoryId: ProductCategoryId; accuracyPercent: number; sampleCount: number }>;
  byProduct: Array<{ productId: string; productName: string; accuracyPercent: number; sampleCount: number }>;
}

export function computeLearningImpactMetrics(params: {
  attempts: PilotAssessmentAttempt[];
  participants: PilotParticipant[];
  products: Product[];
}): LearningImpactMetrics {
  const { attempts, participants, products } = params;
  const baseline = attempts.filter((a) => a.phase === 'baseline');
  const post = attempts.filter((a) => a.phase === 'post');
  const retention = attempts.filter((a) => a.phase === 'retention');

  const avg = (list: PilotAssessmentAttempt[]) =>
    list.length > 0 ? Math.round(list.reduce((s, a) => s + a.scorePercent, 0) / list.length) : 0;

  const baselineMap = new Map(baseline.map((a) => [a.participantId, a]));
  const paired = post.filter((p) => baselineMap.has(p.participantId));

  const averageBaseline = avg(baseline);
  const averagePost = avg(post);
  const averageRetention = avg(retention);
  const pairedGain =
    paired.length > 0
      ? Math.round(
          paired.reduce((s, p) => s + (p.scorePercent - (baselineMap.get(p.participantId)?.scorePercent ?? 0)), 0) /
            paired.length
        )
      : averagePost - averageBaseline;

  const catTotals = new Map<ProductCategoryId, { correct: number; total: number }>();
  const prodTotals = new Map<string, { correct: number; total: number }>();
  for (const a of post.length > 0 ? post : attempts) {
    for (const [cat, counts] of Object.entries(a.byCategory) as Array<
      [ProductCategoryId, { correct: number; total: number }]
    >) {
      const prev = catTotals.get(cat) ?? { correct: 0, total: 0 };
      catTotals.set(cat, { correct: prev.correct + counts.correct, total: prev.total + counts.total });
    }
    for (const [prodId, counts] of Object.entries(a.byProduct)) {
      const prev = prodTotals.get(prodId) ?? { correct: 0, total: 0 };
      prodTotals.set(prodId, { correct: prev.correct + counts.correct, total: prev.total + counts.total });
    }
  }

  const productNameById = new Map(products.map((p) => [p.id, p.name]));
  const uniqueTestedUsers = new Set(attempts.map((a) => a.participantId)).size;

  return {
    baselineCount: baseline.length,
    postCount: post.length,
    retentionCount: retention.length,
    pairedCount: paired.length,
    averageBaseline,
    averagePost,
    averageRetention,
    absoluteImprovementPoints: pairedGain,
    percentagePointGain: pairedGain,
    retentionDropPoints: retention.length > 0 && post.length > 0 ? averagePost - averageRetention : 0,
    participationRatePercent:
      participants.length > 0 ? Math.min(100, Math.round((uniqueTestedUsers / participants.length) * 100)) : 0,
    hasComparisonGroup: participants.some((p) => p.studyGroup === 'comparison'),
    byCategory: [...catTotals.entries()].map(([categoryId, c]) => ({
      categoryId,
      accuracyPercent: c.total > 0 ? Math.round((c.correct / c.total) * 100) : 0,
      sampleCount: c.total,
    })),
    byProduct: [...prodTotals.entries()].map(([productId, c]) => ({
      productId,
      productName: productNameById.get(productId) ?? productId,
      accuracyPercent: c.total > 0 ? Math.round((c.correct / c.total) * 100) : 0,
      sampleCount: c.total,
    })),
  };
}

export function summarizeSurveyResponses(
  responses: PilotSurveyResponse[],
  participantsCount: number
) {
  const count = responses.length;
  const dims: Array<keyof PilotSurveyRatings> = [
    'easeOfUse',
    'contentClarity',
    'gameEnjoyment',
    'recommendationRelevance',
    'motivationToContinue',
    'workplaceUsefulness',
    'technicalReliability',
  ];

  const averages = {} as Record<keyof PilotSurveyRatings, number>;
  for (const key of dims) {
    averages[key] =
      count > 0
        ? Math.round((responses.reduce((s, r) => s + r.ratings[key], 0) / count) * 10) / 10
        : 0;
  }

  const overallScore =
    count > 0
      ? Math.round((dims.reduce((s, key) => s + averages[key], 0) / dims.length) * 10) / 10
      : 0;

  return {
    count,
    anonymousCount: responses.filter((r) => r.isAnonymous).length,
    technicalIssueCount: responses.filter((r) => r.technicalProblemReported).length,
    responseRatePercent:
      participantsCount > 0 ? Math.min(100, Math.round((count / participantsCount) * 100)) : 0,
    averages,
    overallScore,
  };
}

export function computeWeeklyIssueSummary(
  reports: FeedbackReport[],
  metaByReportId: Record<string, IssueTriageMeta>
) {
  const openCount = reports.filter((r) => r.status !== 'resolved' && r.status !== 'wont_fix').length;
  const resolved = reports.filter((r) => r.status === 'resolved');
  const criticalUnresolved = reports.filter(
    (r) =>
      r.status !== 'resolved' &&
      r.status !== 'wont_fix' &&
      metaByReportId[r.id]?.priority === 'critical'
  ).length;

  const categoryCounts: Record<string, number> = {};
  for (const r of reports) {
    categoryCounts[r.category] = (categoryCounts[r.category] ?? 0) + 1;
  }
  const recurringCategories = Object.entries(categoryCounts)
    .filter(([, n]) => n >= 2)
    .map(([category, count]) => ({ category, count }));

  let avgResolutionDays: number | null = null;
  const durations: number[] = [];
  for (const r of resolved) {
    const resolvedIso = metaByReportId[r.id]?.resolvedAtIso;
    if (resolvedIso) {
      const diffDays = Math.max(
        0,
        (Date.parse(resolvedIso) - Date.parse(r.createdAtIso)) / 86_400_000
      );
      durations.push(diffDays);
    }
  }
  if (durations.length > 0) {
    avgResolutionDays = Math.round((durations.reduce((s, d) => s + d, 0) / durations.length) * 10) / 10;
  }

  return {
    total: reports.length,
    openCount,
    resolvedCount: resolved.length,
    criticalUnresolved,
    recurringCategories,
    avgResolutionDays,
  };
}

export function sumActualBillingCosts(entries: ActualCostEntry[]) {
  const totalUsd = entries.reduce(
    (s, e) => s + e.authCostUsd + e.firestoreCostUsd + e.storageCostUsd + e.functionsCostUsd + e.hostingCostUsd,
    0
  );
  return {
    entryCount: entries.length,
    totalUsd: Math.round(totalUsd * 100) / 100,
  };
}

/**
 * Analytical cost estimate ONLY (NOT actual Firebase billing data).
 * Based on approximate Blaze unit assumptions assuming 35% monthly active users.
 */
export function estimateScaleCosts(
  tiers: number[] = [200, 1000, 5000, 24000],
  monthlyActiveRatio = 0.35
): CostEstimateRow[] {
  return tiers.map((registeredEmployees) => {
    const estimatedActiveMonthly = Math.max(1, Math.round(registeredEmployees * monthlyActiveRatio));
    // Analytical estimates: ~150 reads & ~35 writes per active user/month + static assets & triggers
    const readsMillions = (estimatedActiveMonthly * 150) / 1_000_000;
    const writesMillions = (estimatedActiveMonthly * 35) / 1_000_000;
    const firestoreUsd = Math.round((readsMillions * 0.6 + writesMillions * 1.8) * 100) / 100;
    const authUsd = registeredEmployees > 50000 ? 50 : 0; // Standard Auth tier covers <50k MAU
    const storageUsd = Math.round((0.5 + registeredEmployees * 0.0004) * 100) / 100;
    const functionsUsd = Math.round((0.4 + estimatedActiveMonthly * 0.0018) * 100) / 100;
    const hostingUsd = Math.round((0.5 + registeredEmployees * 0.0003) * 100) / 100;
    const totalEstimatedMonthlyUsd =
      Math.round((authUsd + firestoreUsd + storageUsd + functionsUsd + hostingUsd) * 100) / 100;

    return {
      registeredEmployees,
      estimatedActiveMonthly,
      authUsd,
      firestoreUsd,
      storageUsd,
      functionsUsd,
      hostingUsd,
      totalEstimatedMonthlyUsd,
      costPerActiveParticipantUsd:
        Math.round((totalEstimatedMonthlyUsd / estimatedActiveMonthly) * 1000) / 1000,
    };
  });
}

export function evaluatePilotOutcome(params: {
  funnel: ParticipantFunnelSummary;
  impact: LearningImpactMetrics;
  criticalSecurityIssues: number;
  criteria: PilotSuccessCriterion[];
}): {
  classification: PilotOutcomeClassification;
  metCount: number;
  totalCount: number;
  checks: Array<{ criterion: PilotSuccessCriterion; actualValue: number; met: boolean }>;
} {
  const { funnel, impact, criticalSecurityIssues, criteria } = params;
  if (funnel.total < 3 || impact.baselineCount < 2 || impact.postCount < 2) {
    return {
      classification: 'inconclusive',
      metCount: 0,
      totalCount: criteria.length,
      checks: criteria.map((c) => ({ criterion: c, actualValue: 0, met: false })),
    };
  }

  const valueFor = (id: string): number => {
    switch (id) {
      case 'sc-activation':
        return funnel.activationRatePercent;
      case 'sc-wau':
        return funnel.weeklyActiveRatePercent;
      case 'sc-gain':
        return impact.percentagePointGain;
      case 'sc-completion':
        return funnel.completionRatePercent;
      case 'sc-critical-sec':
        return criticalSecurityIssues;
      default:
        return 0;
    }
  };

  const checks = criteria.map((criterion) => {
    const actualValue = valueFor(criterion.id);
    const met =
      criterion.comparator === 'gte'
        ? actualValue >= criterion.targetValue
        : actualValue <= criterion.targetValue;
    return { criterion, actualValue, met };
  });

  const metCount = checks.filter((c) => c.met).length;
  const criticalFailed = checks.some((c) => c.criterion.id === 'sc-critical-sec' && !c.met);

  let classification: PilotOutcomeClassification;
  if (criticalFailed || metCount <= 1) {
    classification = 'unsuccessful';
  } else if (metCount === checks.length) {
    classification = 'successful';
  } else {
    classification = 'successful_with_improvements';
  }

  return { classification, metCount, totalCount: checks.length, checks };
}

export function validateRolloutDecision(decision: Partial<PilotRolloutDecision>): {
  valid: boolean;
  error?: string;
} {
  if (!decision.decision) {
    return { valid: false, error: 'لطفاً تصمیم نهایی استقرار را انتخاب کنید.' };
  }
  if (!decision.approvedByName || decision.approvedByName.trim().length < 3) {
    return { valid: false, error: 'نام مدیر تأییدکننده الزامی است.' };
  }
  if (!decision.rationale || decision.rationale.trim().length < 10) {
    return { valid: false, error: 'ثبت دلیل مستند (حداقل ۱۰ کاراکتر) الزامی است.' };
  }
  if (!decision.explicitlyConfirmed) {
    return { valid: false, error: 'تأیید آگاهانه و صریح مدیر برای ثبت تصمیم نهایی الزامی است.' };
  }
  return { valid: true };
}
