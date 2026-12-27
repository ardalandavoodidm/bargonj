import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Flame,
  GraduationCap,
  Info,
  Layers,
  Map as MapIcon,
  Play,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  GameConfig,
  GameSessionResult,
  LearningMaterial,
  LearningNotificationItem,
  LearningRecommendation,
  MissionProgressItem,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  ProductKnowledgeRecord,
  Question,
  UserProgressState,
} from '../types/domain';
import { formatDateAdded, formatNumber } from '../utils/formatters';
import {
  DEFAULT_SCORING_CONFIG,
  isQuestionPlayable,
  type GameLearningStats,
} from '../utils/gameEngine';
import {
  DEFAULT_SPACED_REPETITION_CONFIG,
  MASTERY_LEVEL_META,
  type CategoryKnowledgeMapItem,
  type LearningPathProgress,
  type OverallLearningSummary,
  type ReviewQueueItem,
} from '../utils/learningEngine';
import { GameResultsView } from '../components/games/GameResultsView';
import { GameSessionPlayer } from '../components/games/GameSessionPlayer';
import { KnowledgeMapSection } from '../components/learning/KnowledgeMapSection';
import { KnowledgeTrendChart } from '../components/learning/KnowledgeTrendChart';
import { LearningPathsSection } from '../components/learning/LearningPathsSection';
import { WeeklySummaryWidget } from '../components/learning/WeeklySummaryWidget';
import { ProgressBar } from '../components/ui/ProgressBar';

export type LearningTabId = 'overview' | 'review' | 'paths' | 'map' | 'analytics';

interface LearningPageProps {
  products: Product[];
  categories: ProductCategory[];
  eligibleQuestions: Question[];
  learningMaterials: LearningMaterial[];
  progress: UserProgressState;
  streakDays: number;
  summary: OverallLearningSummary;
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  reviewQueue: ReviewQueueItem[];
  recommendations: LearningRecommendation[];
  pathProgressList: LearningPathProgress[];
  categoryMap: CategoryKnowledgeMapItem[];
  notifications: LearningNotificationItem[];
  gameStats: GameLearningStats;
  initialTab?: LearningTabId;
  initialExpandedPathId?: string | null;
  missionProgressList?: MissionProgressItem[];
  numeralLocale: NumeralLocale;
  onCompleteGame: (result: GameSessionResult) => void;
  onOpenProduct: (product: Product) => void;
  onExploreCategory: (categoryId: ProductCategoryId) => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
}

type SessionViewState =
  | { stage: 'dashboard' }
  | { stage: 'playing'; config: GameConfig; questions: Question[]; title?: string }
  | { stage: 'results'; result: GameSessionResult; lastQuestions: Question[]; lastConfig: GameConfig };

const TABS: { id: LearningTabId; label: string; icon: typeof Sparkles }[] = [
  { id: 'overview', label: 'نمای کلی', icon: Sparkles },
  { id: 'review', label: 'مرور هوشمند', icon: RefreshCw },
  { id: 'paths', label: 'مسیرهای یادگیری', icon: Layers },
  { id: 'map', label: 'نقشه دانش', icon: MapIcon },
  { id: 'analytics', label: 'گزارش یادگیری', icon: TrendingUp },
];

export function LearningPage({
  products,
  categories,
  eligibleQuestions,
  learningMaterials,
  progress,
  streakDays,
  summary,
  productKnowledge,
  reviewQueue,
  recommendations,
  pathProgressList,
  categoryMap,
  notifications,
  gameStats,
  initialTab = 'overview',
  initialExpandedPathId = null,
  missionProgressList,
  numeralLocale,
  onCompleteGame,
  onOpenProduct,
  onExploreCategory,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}: LearningPageProps) {
  const [activeTab, setActiveTab] = useState<LearningTabId>(initialTab);
  const [expandedPathId, setExpandedPathId] = useState<string | null>(initialExpandedPathId);
  const [sessionView, setSessionView] = useState<SessionViewState>({ stage: 'dashboard' });

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const playableCountByProduct = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of eligibleQuestions) {
      if (isQuestionPlayable(q)) {
        counts[q.relatedProductId] = (counts[q.relatedProductId] ?? 0) + 1;
      }
    }
    return counts;
  }, [eligibleQuestions]);

  const startQuestionSession = (questions: Question[], config: GameConfig) => {
    const verifiedOnly = questions.filter(isQuestionPlayable);
    if (verifiedOnly.length === 0) return;
    setSessionView({ stage: 'playing', config, questions: verifiedOnly });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartSmartReview = (subsetIds?: string[]) => {
    const candidates = subsetIds && subsetIds.length > 0
      ? subsetIds
          .map((id) => eligibleQuestions.find((q) => q.id === id))
          .filter((q): q is Question => Boolean(q && isQuestionPlayable(q)))
      : reviewQueue.slice(0, 5).map((item) => item.question).filter(isQuestionPlayable);

    if (candidates.length === 0) return;
    const countVal = candidates.length >= 10 ? 10 : 5;
    startQuestionSession(candidates, {
      mode: 'smart_review',
      categoryId: 'all',
      productId: 'all',
      difficulty: 'all',
      questionCount: countVal,
    });
  };

  const handlePracticeProduct = (product: Product) => {
    const matched = eligibleQuestions.filter(
      (q) => isQuestionPlayable(q) && q.relatedProductId === product.id
    );
    if (matched.length === 0) return;
    startQuestionSession(matched.slice(0, 5), {
      mode: 'smart_review',
      categoryId: product.category,
      productId: product.id,
      difficulty: 'all',
      questionCount: 5,
    });
  };

  const handleStartPathQuiz = (lp: LearningPathProgress) => {
    const prodSet = new Set(lp.path.productIds);
    const catSet = new Set(lp.path.categoryIds);
    const matched = eligibleQuestions.filter(
      (q) =>
        isQuestionPlayable(q) &&
        (prodSet.has(q.relatedProductId) || catSet.has(q.relatedCategory))
    );
    if (matched.length === 0) return;
    const picked = matched.slice(0, Math.min(5, matched.length));
    startQuestionSession(picked, {
      mode: 'smart_review',
      categoryId: lp.path.categoryIds[0] ?? 'all',
      productId: 'all',
      difficulty: 'all',
      questionCount: 5,
    });
  };

  const handleRecommendationAction = (rec: LearningRecommendation) => {
    if (rec.type === 'practice_missed_questions') {
      if (rec.questionIds && rec.questionIds.length > 0) {
        handleStartSmartReview(rec.questionIds);
      } else {
        setActiveTab('review');
      }
      return;
    }
    if (rec.type === 'continue_learning_path' && rec.targetPathId) {
      setExpandedPathId(rec.targetPathId);
      setActiveTab('paths');
      return;
    }
    if (rec.targetProductId) {
      const prod = products.find((p) => p.id === rec.targetProductId);
      if (prod) {
        onOpenProduct(prod);
        return;
      }
    }
    if (rec.targetCategoryId) {
      onExploreCategory(rec.targetCategoryId);
      return;
    }
    setActiveTab('review');
  };

  // ---------- Active Smart Review / Path Assessment Session ----------
  if (sessionView.stage === 'playing') {
    return (
      <GameSessionPlayer
        config={sessionView.config}
        questions={sessionView.questions}
        products={products}
        numeralLocale={numeralLocale}
        scoringConfig={DEFAULT_SCORING_CONFIG}
        onComplete={(result) => {
          onCompleteGame(result);
          setSessionView({
            stage: 'results',
            result,
            lastQuestions: sessionView.questions,
            lastConfig: sessionView.config,
          });
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onExit={() => setSessionView({ stage: 'dashboard' })}
      />
    );
  }

  if (sessionView.stage === 'results') {
    return (
      <GameResultsView
        result={sessionView.result}
        products={products}
        numeralLocale={numeralLocale}
        onPlayAgain={() => startQuestionSession(sessionView.lastQuestions, sessionView.lastConfig)}
        onBackToCenter={() => setSessionView({ stage: 'dashboard' })}
        onOpenProduct={onOpenProduct}
        backLabel="بازگشت به یادگیری من"
      />
    );
  }

  const masteredProducts = products.filter(
    (p) => productKnowledge[p.id]?.masteryLevel === 'mastered'
  );
  const attentionProducts = products.filter((p) => {
    const rec = productKnowledge[p.id];
    return rec && rec.questionsAnswered > 0 && rec.accuracyPercent < DEFAULT_SPACED_REPETITION_CONFIG.weakAccuracyThreshold;
  });
  const scheduledUpcomingCount = Object.values(progress.learningProfile.reviewSchedule).filter(
    (s) => s.lastResult === 'correct'
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-ink-primary sm:text-xl">
                یادگیری من و مرور هوشمند
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-6 text-ink-secondary sm:text-sm">
                بر اساس عملکرد واقعی شما در مطالعه محصولات و بازی‌های آموزشی: چه چیزهایی را بلدید، چه مباحثی نیاز به تقویت دارند و گام بعدی شما چیست.
              </p>
            </div>
          </div>

          {reviewQueue.length > 0 ? (
            <button
              type="button"
              onClick={() => handleStartSmartReview()}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-crimson-600 px-5 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>
                شروع مرور هوشمند ({formatNumber(Math.min(5, reviewQueue.length), numeralLocale)} سؤال)
              </span>
            </button>
          ) : null}
        </div>

        {/* Summary KPI Grid */}
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border-hairline pt-5 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl bg-crimson-50/70 p-3.5">
            <dt className="text-[11px] font-medium text-crimson-700">پیشرفت کلی دانش</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-crimson-700">
              {formatNumber(summary.overallProgressPercent, numeralLocale)}٪
            </dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3.5">
            <dt className="text-[11px] font-medium text-ink-muted">محصولات مطالعه‌شده</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
              {formatNumber(summary.studiedCount, numeralLocale)}
              <span className="mr-1 text-xs font-medium text-ink-muted">
                / {formatNumber(summary.totalProducts, numeralLocale)}
              </span>
            </dd>
          </div>
          <div className="rounded-2xl bg-success-50 p-3.5">
            <dt className="text-[11px] font-medium text-success-700">محصولات مسلط</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-success-700">
              {formatNumber(summary.masteredCount, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-amber-warm-50 p-3.5">
            <dt className="text-[11px] font-medium text-amber-warm-700">نیازمند مرور</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-amber-warm-700">
              {formatNumber(summary.needsReviewCount, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3.5">
            <dt className="text-[11px] font-medium text-ink-muted">دقت کلی دانش</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
              {formatNumber(summary.overallAccuracyPercent, numeralLocale)}٪
            </dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3.5">
            <dt className="flex items-center gap-1 text-[11px] font-medium text-ink-muted">
              <Flame className="h-3.5 w-3.5 text-crimson-600" aria-hidden="true" />
              <span>پیوستگی یادگیری</span>
            </dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
              {formatNumber(streakDays, numeralLocale)}{' '}
              <span className="text-xs font-medium text-ink-muted">روز</span>
            </dd>
          </div>
        </dl>
      </section>

      {/* Clean Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="بخش‌های یادگیری من"
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-border-hairline bg-surface p-1.5 shadow-[var(--shadow-card)]"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const showBadge = tab.id === 'review' && summary.dueReviewQuestionsCount > 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-crimson-600 text-white'
                  : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
              {showBadge ? (
                <span
                  className={`tabular-nums rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                    isActive ? 'bg-white/25 text-white' : 'bg-amber-warm-100 text-amber-warm-700'
                  }`}
                >
                  {formatNumber(summary.dueReviewQuestionsCount, numeralLocale)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* ---------- TAB 1: OVERVIEW ---------- */}
      {activeTab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Personalized Recommendations */}
            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-ink-primary">پیشنهاد یادگیری برای من</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    اولویت‌بندی‌شده بر اساس تاریخچه واقعی پاسخ‌ها، نقاط ضعف و مسیرهای ناتمام شما
                  </p>
                </div>
              </div>

              {recommendations.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-success-50 p-5 text-center text-xs text-success-700">
                  در حال حاضر پیشنهاد فوری ندارید؛ روند یادگیری خود را با بازی‌های جدید ادامه دهید.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {recommendations.map((rec) => {
                    const toneBg =
                      rec.accentTone === 'crimson'
                        ? 'bg-crimson-50/70 border-[#F0CDD0]'
                        : rec.accentTone === 'orange'
                          ? 'bg-amber-warm-50/70 border-[#F2DEC5]'
                          : 'bg-surface-subtle border-border-hairline';
                    return (
                      <div
                        key={rec.id}
                        className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${toneBg}`}
                      >
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-bold text-ink-primary">{rec.title}</h4>
                          <p className="mt-1 text-xs leading-6 text-ink-secondary">{rec.reason}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRecommendationAction(rec)}
                          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-surface px-4 text-xs font-bold text-ink-primary shadow-xs hover:bg-crimson-600 hover:text-white transition-colors whitespace-nowrap"
                        >
                          <span>{rec.actionLabel}</span>
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* In-App Learning Notifications */}
            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="h-4.5 w-4.5 text-amber-warm-600" aria-hidden="true" />
                  <h3 className="text-base font-extrabold text-ink-primary">یادآورهای یادگیری</h3>
                </div>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="text-[11px] font-bold text-crimson-600 hover:underline"
                  >
                    خواندن همه ({formatNumber(unreadCount, numeralLocale)})
                  </button>
                ) : null}
              </div>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                اعلان‌های درون‌برنامه‌ای بر اساس داده‌های نمایشی فعلی (بدون پیام‌رسانی خارجی)
              </p>

              {notifications.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-surface-subtle p-5 text-center text-xs text-ink-muted">
                  اعلان جدیدی ثبت نشده است.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {notifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`rounded-2xl border p-3.5 text-xs transition-colors ${
                        notif.isRead
                          ? 'border-border-hairline bg-surface-subtle/70 opacity-80'
                          : 'border-[#F2DEC5] bg-amber-warm-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-ink-primary">{notif.title}</p>
                        {!notif.isRead ? (
                          <button
                            type="button"
                            onClick={() => onMarkNotificationRead(notif.id)}
                            className="shrink-0 text-[10px] font-bold text-crimson-600 hover:underline"
                          >
                            خواندم
                          </button>
                        ) : null}
                      </div>
                      <p className="mt-1 leading-5 text-ink-secondary">{notif.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Recent Learning Activities + Mastery Rules */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-7">
              <h3 className="text-base font-bold text-ink-primary">فعالیت‌های یادگیری اخیر</h3>
              {progress.learningProfile.recentActivities.length === 0 ? (
                <p className="mt-3 rounded-2xl bg-surface-subtle p-4 text-center text-xs text-ink-muted">
                  هنوز فعالیتی ثبت نشده است.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-border-hairline">
                  {progress.learningProfile.recentActivities.slice(0, 6).map((act) => (
                    <li key={act.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-ink-primary">{act.title}</p>
                        <p className="mt-0.5 leading-5 text-ink-secondary">{act.description}</p>
                      </div>
                      <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
                        {act.timestamp}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Info className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
                <h3 className="text-base font-bold text-ink-primary">قواعد شفاف سطح تسلط</h3>
              </div>
              <p className="mt-1 text-xs leading-6 text-ink-muted">
                باز کردن صفحه یک محصول به‌تنهایی آن را «مسلط» نمی‌کند؛ تسلط واقعی نیازمند عملکرد موفق در چند سؤال و تلاش‌های مجزا است.
              </p>
              <ul className="mt-4 space-y-2.5 text-xs">
                {(Object.keys(MASTERY_LEVEL_META) as (keyof typeof MASTERY_LEVEL_META)[]).map((lvl) => {
                  const meta = MASTERY_LEVEL_META[lvl];
                  return (
                    <li
                      key={lvl}
                      className="flex items-start gap-2.5 rounded-xl bg-surface-subtle p-2.5"
                    >
                      <span className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold ${meta.bgClass} ${meta.textClass}`}>
                        {meta.labelFa}
                      </span>
                      <span className="leading-5 text-ink-secondary">{meta.description}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </div>
      ) : null}

      {/* ---------- TAB 2: SMART REVIEW QUEUE ---------- */}
      {activeTab === 'review' ? (
        <div className="space-y-5">
          {/* Spaced Repetition Legend */}
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="flex items-center gap-2 text-base font-extrabold text-ink-primary">
                  <CalendarClock className="h-5 w-5 text-crimson-600" aria-hidden="true" />
                  <span>صف مرور هوشمند (تکرار فاصله‌دار)</span>
                </h3>
                <p className="mt-1 text-xs leading-6 text-ink-secondary">
                  فاصله‌های مرور قابل تنظیم:{' '}
                  <strong className="font-bold text-ink-primary tabular-nums">
                    {DEFAULT_SPACED_REPETITION_CONFIG.intervalDays
                      .map((d) => `${formatNumber(d, numeralLocale)} روز`)
                      .join(' ← ')}
                  </strong>
                  . در صورت پاسخ اشتباه، مرور زودهنگام زمان‌بندی می‌شود.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-xl bg-surface-subtle px-3 py-2 text-xs font-semibold text-ink-secondary tabular-nums">
                  {formatNumber(scheduledUpcomingCount, numeralLocale)} سؤال زمان‌بندی‌شده برای آینده
                </span>
                <button
                  type="button"
                  disabled={reviewQueue.length === 0}
                  onClick={() => handleStartSmartReview()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>شروع جلسه مرور</span>
                </button>
              </div>
            </div>
          </section>

          {/* Review Queue List */}
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-ink-primary">
                سؤالات پیشنهادی برای مرور ({formatNumber(reviewQueue.length, numeralLocale)} سؤال منتشرشده)
              </h4>
              <span className="text-[11px] text-ink-muted">بدون تولید سؤال جعلی</span>
            </div>

            {reviewQueue.length === 0 ? (
              <div className="mt-4 rounded-2xl bg-success-50 p-6 text-center text-xs leading-6 text-success-700">
                <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-success-600" aria-hidden="true" />
                <p className="font-bold">عالی! در حال حاضر سؤال معوقی در صف مرور شما نیست.</p>
                <p className="mt-0.5">با شرکت در بازی‌های جدید یا مرور کارت محصولات، دانش خود را گسترش دهید.</p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-border-hairline">
                {reviewQueue.slice(0, 12).map((item) => {
                  const badgeClass =
                    item.sourceKind === 'incorrect'
                      ? 'bg-crimson-50 text-crimson-700'
                      : item.sourceKind === 'overdue' || item.sourceKind === 'weak_product'
                        ? 'bg-amber-warm-50 text-amber-warm-700'
                        : 'bg-surface-subtle text-ink-secondary';
                  const badgeLabel =
                    item.sourceKind === 'incorrect'
                      ? 'مرور فوری (اشتباه قبلی)'
                      : item.sourceKind === 'overdue'
                        ? 'سررسید تکرار'
                        : item.sourceKind === 'weak_product'
                          ? 'نیاز به تقویت'
                          : item.sourceKind === 'stale'
                            ? 'بدون مرور طولانی'
                            : 'یادگیری ناتمام';

                  return (
                    <div
                      key={item.question.id}
                      className="flex flex-col justify-between gap-3 py-4 first:pt-2 last:pb-1 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className={`rounded-lg px-2 py-0.5 font-bold ${badgeClass}`}>
                            {badgeLabel}
                          </span>
                          <span className="ltr-inline text-ink-muted">{item.question.id}</span>
                          {item.product ? (
                            <span className="font-semibold text-ink-primary">
                              {item.product.name}
                            </span>
                          ) : null}
                          {item.schedule ? (
                            <span className="text-ink-muted tabular-nums">
                              · سررسید: {formatDateAdded(item.schedule.nextReviewDate, numeralLocale)}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm font-bold leading-6 text-ink-primary">
                          {item.question.questionText}
                        </p>
                        <p className="text-xs text-ink-muted">{item.reason}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {item.product ? (
                          <button
                            type="button"
                            onClick={() => onOpenProduct(item.product!)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-surface-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                          >
                            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>کارت محصول</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleStartSmartReview([item.question.id])}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-crimson-50 px-3.5 text-xs font-bold text-crimson-700 hover:bg-crimson-600 hover:text-white transition-colors"
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>تمرین</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* ---------- TAB 3: LEARNING PATHS ---------- */}
      {activeTab === 'paths' ? (
        <LearningPathsSection
          pathProgressList={pathProgressList}
          products={products}
          categories={categories}
          learningMaterials={learningMaterials}
          productKnowledge={productKnowledge}
          initialExpandedPathId={expandedPathId}
          numeralLocale={numeralLocale}
          onOpenProduct={onOpenProduct}
          onStartPathQuiz={handleStartPathQuiz}
        />
      ) : null}

      {/* ---------- TAB 4: PRODUCT KNOWLEDGE MAP ---------- */}
      {activeTab === 'map' ? (
        <KnowledgeMapSection
          categoryMap={categoryMap}
          productKnowledge={productKnowledge}
          playableCountByProduct={playableCountByProduct}
          numeralLocale={numeralLocale}
          onOpenProduct={onOpenProduct}
          onPracticeProduct={handlePracticeProduct}
        />
      ) : null}

      {/* ---------- TAB 5: LEARNING ANALYTICS ---------- */}
      {activeTab === 'analytics' ? (
        <div className="space-y-6">
          {/* Weekly Learning Summary & Active Streak Counters */}
          <WeeklySummaryWidget
            progress={progress}
            missionProgressList={missionProgressList}
            numeralLocale={numeralLocale}
            onStartDailyChallenge={
              reviewQueue.length > 0 ? () => handleStartSmartReview() : undefined
            }
            streakCtaLabel="شروع مرور هوشمند برای حفظ زنجیره"
          />

          {/* Knowledge Improvement Over Time */}
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-ink-primary">
                  روند بهبود دانش در طول زمان
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  تغییر دقت تجمعی شما پس از هر بازی و جلسه مرور هوشمند تکمیل‌شده
                </p>
              </div>
              <span className="rounded-xl bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-ink-secondary tabular-nums">
                {formatNumber(summary.reviewSessionsCompleted, numeralLocale)} جلسه مرور هوشمند تکمیل‌شده
              </span>
            </div>

            <div className="mt-4">
              <KnowledgeTrendChart
                points={progress.learningProfile.knowledgeTrend}
                numeralLocale={numeralLocale}
              />
            </div>
          </section>

          {/* Accuracy by Category & Product */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <h3 className="text-base font-bold text-ink-primary">دقت به تفکیک دسته‌بندی</h3>
              {gameStats.accuracyByCategory.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-surface-subtle p-5 text-center text-xs text-ink-muted">
                  پس از اولین جلسه بازی یا مرور، دقت دسته‌بندی‌ها محاسبه و نمایش داده می‌شود.
                </p>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {gameStats.accuracyByCategory.map((item) => (
                    <div key={item.id}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink-primary">{item.label}</span>
                        <span className="tabular-nums text-ink-muted">
                          {formatNumber(item.correct, numeralLocale)} /{' '}
                          {formatNumber(item.answered, numeralLocale)} (
                          {formatNumber(item.accuracyPercent, numeralLocale)}٪)
                        </span>
                      </div>
                      <div className="mt-1.5">
                        <ProgressBar
                          value={item.accuracyPercent}
                          ariaLabel={`دقت ${item.label}`}
                          barClassName={
                            item.accuracyPercent >= 80
                              ? 'bg-success-600'
                              : item.accuracyPercent >= 60
                                ? 'bg-amber-warm-500'
                                : 'bg-crimson-600'
                          }
                          heightClassName="h-2.5"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <h3 className="text-base font-bold text-ink-primary">دقت به تفکیک محصول</h3>
              {gameStats.accuracyByProduct.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-surface-subtle p-5 text-center text-xs text-ink-muted">
                  هنوز پاسخی در سطح محصول ثبت نشده است.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-border-hairline text-xs">
                  {gameStats.accuracyByProduct.slice(0, 6).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-3">
                      <span className="truncate font-semibold text-ink-primary">{item.label}</span>
                      <span
                        className={`tabular-nums shrink-0 rounded-lg px-2 py-0.5 font-bold ${
                          item.accuracyPercent >= 80
                            ? 'bg-success-50 text-success-700'
                            : item.accuracyPercent >= 60
                              ? 'bg-amber-warm-50 text-amber-warm-700'
                              : 'bg-crimson-50 text-crimson-700'
                        }`}
                      >
                        {formatNumber(item.accuracyPercent, numeralLocale)}٪
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Mastered / Attention / Frequently Missed */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
              <h3 className="text-sm font-bold text-success-700">
                محصولات مسلط ({formatNumber(masteredProducts.length, numeralLocale)})
              </h3>
              {masteredProducts.length === 0 ? (
                <p className="mt-3 text-xs leading-6 text-ink-muted">
                  برای رسیدن به سطح «مسلط»، محصول را مطالعه کرده و حداقل ۴ سؤال را با دقت ۸۵٪ یا بیشتر در حداقل ۲ تلاش پاسخ دهید.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {masteredProducts.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => onOpenProduct(p)}
                        className="flex w-full items-center justify-between rounded-xl bg-success-50 px-3 py-2 text-right font-semibold text-success-700 hover:bg-success-100"
                      >
                        <span className="truncate">{p.name}</span>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
              <h3 className="text-sm font-bold text-crimson-700">
                محصولات نیازمند توجه ({formatNumber(attentionProducts.length, numeralLocale)})
              </h3>
              {attentionProducts.length === 0 ? (
                <p className="mt-3 text-xs leading-6 text-ink-muted">
                  فعلاً محصولی با دقت پایین‌تر از ۷۰٪ ثبت نشده است.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {attentionProducts.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => onOpenProduct(p)}
                        className="flex w-full items-center justify-between rounded-xl bg-crimson-50 px-3 py-2 text-right font-semibold text-crimson-700 hover:bg-crimson-100 tabular-nums"
                      >
                        <span className="truncate">{p.name}</span>
                        <span>
                          {formatNumber(productKnowledge[p.id]?.accuracyPercent ?? 0, numeralLocale)}٪
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
              <h3 className="text-sm font-bold text-ink-primary">مباحث پرتکرار در اشتباهات</h3>
              {gameStats.frequentlyMissedTopics.length === 0 ? (
                <p className="mt-3 text-xs leading-6 text-ink-muted">
                  هنوز مبحث اشتباهی ثبت نشده است.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {gameStats.frequentlyMissedTopics.map((t) => (
                    <li key={t.questionId} className="rounded-xl bg-surface-subtle p-3">
                      <p className="font-bold text-ink-primary">{t.label}</p>
                      <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                        {t.productName} · {formatNumber(t.missCount, numeralLocale)} بار اشتباه
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
