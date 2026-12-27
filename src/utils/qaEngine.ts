import type {
  FeedbackCategory,
  FeedbackReport,
  FeedbackStatus,
  LearningAssessmentSampleRow,
  PilotConfig,
  UatScenario,
} from '../types/qa';

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  technical: 'مشکل فنی',
  product_info: 'اطلاعات نادرست محصول',
  question_answer: 'خطای سؤال یا پاسخ',
  usability: 'مشکل کاربری (UX)',
  suggestion: 'پیشنهاد بهبود',
};

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  open: 'باز',
  in_review: 'در حال بررسی',
  assigned: 'ارجاع‌شده',
  resolved: 'حل‌شده',
  wont_fix: 'بدون تغییر',
};

export function validateFeedbackInput(input: {
  category: FeedbackCategory;
  description: string;
}): { valid: boolean; error?: string } {
  const validCategories: FeedbackCategory[] = [
    'technical',
    'product_info',
    'question_answer',
    'usability',
    'suggestion',
  ];
  if (!validCategories.includes(input.category)) {
    return { valid: false, error: 'دسته‌بندی گزارش معتبر نیست.' };
  }
  const trimmed = input.description.trim();
  if (trimmed.length < 5) {
    return { valid: false, error: 'لطفاً توضیحات گزارش را با حداقل ۵ کاراکتر وارد کنید.' };
  }
  if (trimmed.length > 2000) {
    return { valid: false, error: 'متن گزارش نباید بیش از ۲۰۰۰ کاراکتر باشد.' };
  }
  return { valid: true };
}

export interface UatSummaryMetrics {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  notTested: number;
  completionPercent: number;
  passRatePercent: number;
}

export function computeUatSummary(scenarios: UatScenario[]): UatSummaryMetrics {
  const total = scenarios.length;
  if (total === 0) {
    return {
      total: 0,
      passed: 0,
      failed: 0,
      blocked: 0,
      notTested: 0,
      completionPercent: 0,
      passRatePercent: 0,
    };
  }
  const passed = scenarios.filter((s) => s.status === 'pass').length;
  const failed = scenarios.filter((s) => s.status === 'fail').length;
  const blocked = scenarios.filter((s) => s.status === 'blocked').length;
  const notTested = scenarios.filter((s) => s.status === 'not_tested').length;
  const executed = total - notTested;
  return {
    total,
    passed,
    failed,
    blocked,
    notTested,
    completionPercent: Math.round((executed / total) * 100),
    passRatePercent: executed > 0 ? Math.round((passed / executed) * 100) : 0,
  };
}

export interface PilotKpiSummary {
  invitedUsers: number;
  registeredUsers: number;
  activeUsers: number;
  weeklyActiveUsers: number;
  participationRatePercent: number;
  completedLearningActivities: number;
  averageAccuracyPercent: number;
  masteredProductsCount: number;
  openIssuesCount: number;
}

export function computePilotKpis(params: {
  pilot: PilotConfig;
  registeredUsers: number;
  activeUsers: number;
  weeklyActiveUsers: number;
  completedLearningActivities: number;
  averageAccuracyPercent: number;
  masteredProductsCount: number;
  feedbackReports: FeedbackReport[];
}): PilotKpiSummary {
  const invited = Math.max(0, params.pilot.invitedEmployeesCount);
  const participationRatePercent =
    invited > 0 ? Math.min(100, Math.round((params.activeUsers / invited) * 100)) : 0;
  const openIssuesCount = params.feedbackReports.filter(
    (r) => r.status !== 'resolved' && r.status !== 'wont_fix'
  ).length;

  return {
    invitedUsers: invited,
    registeredUsers: params.registeredUsers,
    activeUsers: params.activeUsers,
    weeklyActiveUsers: params.weeklyActiveUsers,
    participationRatePercent,
    completedLearningActivities: params.completedLearningActivities,
    averageAccuracyPercent: Math.round(Math.max(0, Math.min(100, params.averageAccuracyPercent))),
    masteredProductsCount: params.masteredProductsCount,
    openIssuesCount,
  };
}

export interface LearningGainResult {
  prePercent: number;
  postPercent: number;
  absoluteDeltaPoints: number;
  relativeGainPercent: number;
  improved: boolean;
}

export function computeLearningGain(
  preScorePercent: number,
  postScorePercent: number
): LearningGainResult {
  const pre = Math.max(0, Math.min(100, Math.round(preScorePercent)));
  const post = Math.max(0, Math.min(100, Math.round(postScorePercent)));
  const delta = post - pre;
  const relative = pre > 0 ? Math.round((delta / pre) * 100) : post;
  return {
    prePercent: pre,
    postPercent: post,
    absoluteDeltaPoints: delta,
    relativeGainPercent: relative,
    improved: delta > 0,
  };
}

export function summarizeLearningSamples(samples: LearningAssessmentSampleRow[]) {
  if (samples.length === 0) {
    return { averagePre: 0, averagePost: 0, averageDeltaPoints: 0 };
  }
  const sumPre = samples.reduce((acc, s) => acc + s.preScorePercent, 0);
  const sumPost = samples.reduce((acc, s) => acc + s.postScorePercent, 0);
  const avgPre = Math.round(sumPre / samples.length);
  const avgPost = Math.round(sumPost / samples.length);
  return {
    averagePre: avgPre,
    averagePost: avgPost,
    averageDeltaPoints: avgPost - avgPre,
  };
}

export interface ScaleEstimateRow {
  concurrentUsers: number;
  estimatedReadsPerMin: number;
  estimatedWritesPerMin: number;
  dailyReadsProjected: number;
  dailyWritesProjected: number;
  bottleneckRisk: 'low' | 'moderate' | 'high';
  noteFa: string;
}

/**
 * Analytical capacity model ONLY (NOT a live load test).
 * Assumes each active user averages ~4 doc reads/min (cached queries + precomputed leaderboard)
 * and ~0.8 doc writes/min (progress/answer submission during active sessions),
 * with 2 peak hours/day of high concurrency.
 */
export function estimateFirestoreScale(
  concurrentLevels: number[] = [100, 500, 1000, 2500]
): ScaleEstimateRow[] {
  return concurrentLevels.map((concurrentUsers) => {
    const estimatedReadsPerMin = Math.round(concurrentUsers * 4);
    const estimatedWritesPerMin = Math.round(concurrentUsers * 0.8);
    const dailyReadsProjected = estimatedReadsPerMin * 120;
    const dailyWritesProjected = estimatedWritesPerMin * 120;
    const bottleneckRisk: ScaleEstimateRow['bottleneckRisk'] =
      concurrentUsers >= 2500 ? 'high' : concurrentUsers >= 1000 ? 'moderate' : 'low';
    const noteFa =
      concurrentUsers >= 2500
        ? 'نیازمند کش CDN/لیست‌های ایستا، Snapshot لیدربرد و Cloud Functions با مقیاس خودکار'
        : concurrentUsers >= 1000
          ? 'نیازمند استقرار Indexهای مرکب، محدودسازی limit() و جلوگیری از listenerهای بدون فیلتر'
          : 'در محدوده استاندارد Firestore با رعایت کوئری‌های محدودشده';
    return {
      concurrentUsers,
      estimatedReadsPerMin,
      estimatedWritesPerMin,
      dailyReadsProjected,
      dailyWritesProjected,
      bottleneckRisk,
      noteFa,
    };
  });
}
