import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type {
  BargonjDataset,
  Campaign,
  LeaderboardEntry,
  LearningRecommendation,
  MissionProgressItem,
  NavSectionId,
  NumeralLocale,
  Product,
  ProductCategoryId,
  Question,
  UserProgressState,
} from '../types/domain';
import type { GameLearningStats } from '../utils/gameEngine';
import type { LearningTabId } from './LearningPage';
import { WeeklySummaryWidget } from '../components/learning/WeeklySummaryWidget';
import {
  type CategoryMasteryItem,
  type LevelProgress,
  formatNumber,
} from '../utils/formatters';
import { ProductVisual } from '../components/ui/ProductVisual';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ProgressRing } from '../components/ui/ProgressRing';
import { UserAvatar } from '../components/ui/UserAvatar';

interface HomePageProps {
  dataset: BargonjDataset;
  levelProgress: LevelProgress;
  soliCoins: number;
  overallMasteryPercent: number;
  reviewedCount: number;
  categoryMastery: CategoryMasteryItem[];
  recentProducts: Product[];
  reviewedIds: string[];
  isDailyCompleted: boolean;
  dailyQuestion?: Question | null;
  dailyRewardCoins?: number;
  gameStats?: GameLearningStats;
  personalizedRecommendations?: LearningRecommendation[];
  dueReviewCount?: number;
  topLeaderboard: LeaderboardEntry[];
  activeCampaign: Campaign;
  numeralLocale: NumeralLocale;
  onNavigate: (section: NavSectionId) => void;
  onOpenLearningTab?: (tab: LearningTabId, pathId?: string) => void;
  onOpenDailyChallenge: () => void;
  onOpenProduct: (product: Product) => void;
  onExploreCategory: (categoryId: ProductCategoryId) => void;
  onOpenCampaign: (campaign: Campaign) => void;
  streakDays?: number;
  userAvatarFrameClass?: string;
  unlockedBadgesCount?: number;
  totalBadgesCount?: number;
  progress?: UserProgressState;
  missionProgressList?: MissionProgressItem[];
}

export function HomePage({
  dataset,
  levelProgress,
  soliCoins,
  overallMasteryPercent,
  reviewedCount,
  categoryMastery,
  recentProducts,
  reviewedIds,
  isDailyCompleted,
  dailyQuestion,
  dailyRewardCoins,
  gameStats,
  personalizedRecommendations,
  dueReviewCount = 0,
  topLeaderboard,
  activeCampaign,
  numeralLocale,
  onNavigate,
  onOpenLearningTab,
  onOpenDailyChallenge,
  onOpenProduct,
  onExploreCategory,
  onOpenCampaign,
  streakDays,
  userAvatarFrameClass,
  unlockedBadgesCount,
  totalBadgesCount,
  progress,
  missionProgressList,
}: HomePageProps) {
  const { profile, dailyChallenge, recommendedActivities, products } = dataset;
  const reviewedSet = new Set(reviewedIds);

  return (
    <div className="space-y-6 lg:space-y-7">
      {/* Row 1: Welcome Summary + Daily Challenge Focal Anchor */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
        {/* Welcome & Core Metrics Card */}
        <div className="flex flex-col justify-between rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-7">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <UserAvatar
                  src={profile.avatarUrl}
                  name={profile.fullName}
                  size="lg"
                  rounded="2xl"
                  className={`sm:h-16 sm:w-16 ${userAvatarFrameClass || ''}`}
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink-muted">
                    خوش آمدید · {profile.departmentLabel}
                  </p>
                  <h2 className="mt-0.5 truncate text-xl font-extrabold text-ink-primary sm:text-2xl">
                    سلام، {profile.fullName}
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-ink-secondary">
                    اول یادگیری، دوم بازی، سوم رقابت
                  </p>
                </div>
              </div>
              <span className="hidden shrink-0 text-[11px] text-ink-muted sm:inline whitespace-nowrap">
                پروفایل نمایشی
              </span>
            </div>

            {/* Level XP Progress Bar */}
            <div className="mt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-ink-primary tabular-nums">
                  سطح {formatNumber(levelProgress.level, numeralLocale)} · {levelProgress.levelTitle}
                </span>
                <span className="text-ink-muted tabular-nums">
                  {formatNumber(levelProgress.remainingXp, numeralLocale)} امتیاز تا سطح بعدی
                </span>
              </div>
              <div className="mt-2">
                <ProgressBar
                  value={levelProgress.percent}
                  ariaLabel="پیشرفت به سمت سطح بعدی"
                  barClassName="bg-crimson-600"
                  heightClassName="h-2.5"
                  minVisiblePercent={4}
                />
              </div>
            </div>
          </div>

          {/* Flat Key Metrics Strip (hairline divider, no nested cards) */}
          <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-border-hairline pt-4">
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                <Coins className="h-3.5 w-3.5 text-amber-warm-600" aria-hidden="true" />
                <span className="truncate">سولی‌کوین</span>
              </dt>
              <dd className="tabular-nums mt-1 text-lg font-extrabold text-ink-primary sm:text-xl">
                {formatNumber(soliCoins, numeralLocale)}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                <CheckCircle2 className="h-3.5 w-3.5 text-success-600" aria-hidden="true" />
                <span className="truncate">مرور شده</span>
              </dt>
              <dd className="tabular-nums mt-1 text-lg font-extrabold text-ink-primary sm:text-xl">
                {formatNumber(reviewedCount, numeralLocale)}
                <span className="mr-1 text-xs font-medium text-ink-muted">
                  / {formatNumber(products.length, numeralLocale)}
                </span>
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                <Flame className="h-3.5 w-3.5 text-crimson-600" aria-hidden="true" />
                <span className="truncate">پیوستگی</span>
              </dt>
              <dd className="tabular-nums mt-1 text-lg font-extrabold text-ink-primary sm:text-xl">
                {formatNumber(streakDays ?? profile.currentStreakDays, numeralLocale)}{' '}
                <span className="text-xs font-medium text-ink-muted">روز</span>
              </dd>
            </div>
          </dl>

          {typeof unlockedBadgesCount === 'number' ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-3 text-xs">
              <span className="text-ink-muted tabular-nums">
                نشان‌های دریافت‌شده:{' '}
                <strong className="font-bold text-ink-primary">
                  {formatNumber(unlockedBadgesCount, numeralLocale)} از{' '}
                  {formatNumber(totalBadgesCount ?? unlockedBadgesCount, numeralLocale)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="inline-flex items-center gap-1 font-bold text-crimson-600 hover:text-crimson-700"
              >
                <span>دستاوردهای من و مرکز پاداش‌ها</span>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>

        {/* Daily Challenge Card — Single Dominant Focal Action */}
        <div
          className={`flex flex-col justify-between rounded-3xl p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-5 ${
            isDailyCompleted
              ? 'border border-success-100 bg-success-50 text-ink-primary'
              : 'bg-crimson-600 text-white'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  isDailyCompleted ? 'text-success-700' : 'text-[#FCE7D2]'
                }`}
              >
                {isDailyCompleted ? (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{isDailyCompleted ? 'چالش امروز تکمیل شد' : 'چالش روزانه'}</span>
              </span>
              <span
                className={`tabular-nums ${
                  isDailyCompleted ? 'text-success-700/80' : 'text-white/80'
                }`}
              >
                {formatNumber(dailyChallenge.estimatedMinutes, numeralLocale)} دقیقه
              </span>
            </div>

            <h3
              className={`mt-4 text-lg font-extrabold leading-snug sm:text-xl ${
                isDailyCompleted ? 'text-ink-primary' : 'text-white'
              }`}
            >
              {dailyQuestion ? dailyQuestion.educationalObjective : dailyChallenge.title}
            </h3>
            <p
              className={`mt-2 text-sm leading-6 ${
                isDailyCompleted ? 'text-ink-secondary' : 'text-white/85'
              }`}
            >
              {isDailyCompleted
                ? 'پاسخ امروز ثبت شده و پاداش نمایشی فقط یک‌بار به حساب تمرینی شما افزوده شده است.'
                : 'سؤال منتخب امروز از بانک سؤال منتشرشده و تأییدشده برای تثبیت دانش محصول.'}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <span
              className={`tabular-nums text-xs font-semibold ${
                isDailyCompleted ? 'text-success-700' : 'text-[#FCE7D2]'
              }`}
            >
              پاداش نمایشی:{' '}
              {formatNumber(dailyRewardCoins ?? dailyChallenge.rewardCoins, numeralLocale)} سولی‌کوین
            </span>
            <button
              type="button"
              onClick={onOpenDailyChallenge}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                isDailyCompleted
                  ? 'bg-success-600 text-white hover:bg-success-700'
                  : 'bg-surface text-crimson-700 hover:bg-amber-warm-50'
              }`}
            >
              <span>{isDailyCompleted ? 'مرور توضیح علمی' : 'شروع چالش'}</span>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Row 1.5: Weekly Learning Summary & Active Streak Counters */}
      {progress ? (
        <WeeklySummaryWidget
          progress={progress}
          missionProgressList={missionProgressList}
          numeralLocale={numeralLocale}
          onOpenLearning={() =>
            onOpenLearningTab ? onOpenLearningTab('analytics') : onNavigate('learning')
          }
          onOpenAchievements={() => onNavigate('achievements')}
          onStartDailyChallenge={onOpenDailyChallenge}
        />
      ) : null}

      {/* Row 2: Learning Progress + Recently Viewed Products */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
        {/* Learning Progress */}
        <div className="flex flex-col justify-between rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink-primary">پیشرفت یادگیری</h2>
              <span className="text-xs text-ink-muted">آمار نمایشی</span>
            </div>

            <div className="mt-5 flex items-center gap-5">
              <ProgressRing
                percent={overallMasteryPercent}
                size={84}
                strokeWidth={8}
                label={`${formatNumber(overallMasteryPercent, numeralLocale)}٪`}
              />
              <div>
                <p className="text-sm font-semibold text-ink-primary">
                  {formatNumber(reviewedCount, numeralLocale)} از{' '}
                  {formatNumber(products.length, numeralLocale)} محصول مرور شده
                </p>
                <p className="mt-1 text-xs leading-6 text-ink-muted">
                  برای افزایش درصد تسلط، کارت‌های محصول را مرور کنید و در بازی‌های آموزشی شرکت نمایید.
                </p>
                {gameStats ? (
                  <p className="tabular-nums mt-2 text-xs font-semibold text-crimson-700">
                    {formatNumber(gameStats.gamesPlayed, numeralLocale)} بازی تکمیل‌شده · دقت کلی:{' '}
                    {formatNumber(gameStats.overallAccuracy, numeralLocale)}٪
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-3 border-t border-border-hairline pt-4">
            {categoryMastery.slice(0, 4).map(({ category, reviewed, total, percent }) => (
              <button
                key={category.id}
                type="button"
                onClick={() => onExploreCategory(category.id)}
                className="group block w-full rounded-xl py-1 text-right transition-colors hover:opacity-90"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink-primary group-hover:text-crimson-700">
                    {category.titleFa}
                  </span>
                  <span className="tabular-nums text-ink-muted">
                    {formatNumber(reviewed, numeralLocale)} / {formatNumber(total, numeralLocale)}
                  </span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar
                    value={percent}
                    ariaLabel={`پیشرفت ${category.titleFa}`}
                    barClassName="bg-amber-warm-500"
                    heightClassName="h-2"
                  />
                </div>
              </button>
            ))}
            {categoryMastery.length > 4 ? (
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700"
              >
                <span>
                  مشاهده همه {formatNumber(categoryMastery.length, numeralLocale)} دسته‌بندی
                </span>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Recently Viewed Products */}
        <div className="flex flex-col rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-ink-primary">محصولات اخیراً مشاهده‌شده</h2>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 transition-colors hover:text-crimson-700 whitespace-nowrap shrink-0"
            >
              <span>همه محصولات</span>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
            {recentProducts.map((product) => {
              const isReviewed = reviewedSet.has(product.id);
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onOpenProduct(product)}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border-hairline bg-surface-subtle text-right transition-shadow hover:shadow-[var(--shadow-card-hover)]"
                >
                  <ProductVisual product={product} aspectClassName="aspect-[4/3]" />
                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <p className="text-[11px] text-ink-muted">
                        {product.brandFa} · <span className="ltr-inline">{product.brandEn}</span>
                      </p>
                      <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-ink-primary group-hover:text-crimson-700">
                        {product.name}
                      </h3>
                    </div>
                    <p
                      className={`mt-2.5 text-[11px] font-semibold ${
                        isReviewed ? 'text-success-700' : 'text-amber-warm-700'
                      }`}
                    >
                      {isReviewed ? 'مرور شده' : 'آماده مطالعه'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Row 3: Personalized Learning Recommendations (پیشنهاد یادگیری برای من) */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink-primary">پیشنهاد یادگیری برای من</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              تولیدشده بر اساس سابقه پاسخ‌ها، نقاط ضعف و مسیرهای یادگیری شما
            </p>
          </div>
          <div className="flex items-center gap-2">
            {dueReviewCount > 0 ? (
              <button
                type="button"
                onClick={() =>
                  onOpenLearningTab ? onOpenLearningTab('review') : onNavigate('learning')
                }
                className="tabular-nums rounded-xl bg-amber-warm-50 px-3 py-1.5 text-[11px] font-bold text-amber-warm-700 hover:bg-amber-warm-100"
              >
                {formatNumber(dueReviewCount, numeralLocale)} سؤال آماده مرور
              </button>
            ) : null}
            <button
              type="button"
              onClick={() =>
                onOpenLearningTab ? onOpenLearningTab('overview') : onNavigate('learning')
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700 whitespace-nowrap"
            >
              <span>یادگیری من</span>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-4 divide-y divide-border-hairline">
          {personalizedRecommendations && personalizedRecommendations.length > 0
            ? personalizedRecommendations.slice(0, 4).map((rec, index) => (
                <div
                  key={rec.id}
                  className="flex flex-col justify-between gap-3 py-4 first:pt-2 last:pb-1 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span className="tabular-nums mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-crimson-50 text-xs font-bold text-crimson-700">
                      {formatNumber(index + 1, numeralLocale)}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-ink-primary">{rec.title}</h3>
                      <p className="mt-0.5 text-xs leading-6 text-ink-secondary">{rec.reason}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (rec.type === 'practice_missed_questions') {
                        if (onOpenLearningTab) onOpenLearningTab('review');
                        else onNavigate('learning');
                        return;
                      }
                      if (rec.type === 'continue_learning_path') {
                        if (onOpenLearningTab) onOpenLearningTab('paths', rec.targetPathId);
                        else onNavigate('learning');
                        return;
                      }
                      if (rec.targetProductId) {
                        const target = products.find((p) => p.id === rec.targetProductId);
                        if (target) {
                          onOpenProduct(target);
                          return;
                        }
                      }
                      if (rec.targetCategoryId) {
                        onExploreCategory(rec.targetCategoryId);
                        return;
                      }
                      onNavigate(rec.targetSection);
                    }}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink-primary transition-colors hover:bg-crimson-50 hover:text-crimson-700 whitespace-nowrap"
                  >
                    <span>{rec.actionLabel}</span>
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            : recommendedActivities.map((activity, index) => (
                <div
                  key={activity.id}
                  className="flex flex-col justify-between gap-3 py-4 first:pt-2 last:pb-1 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span className="tabular-nums mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-xs font-bold text-ink-secondary">
                      {formatNumber(index + 1, numeralLocale)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
                        <span>{activity.categoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatNumber(activity.durationMinutes, numeralLocale)} دقیقه
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-ink-primary">{activity.title}</h3>
                      <p className="mt-0.5 text-xs leading-6 text-ink-secondary">
                        {activity.description}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (activity.targetProductId) {
                        const target = products.find((p) => p.id === activity.targetProductId);
                        if (target) {
                          onOpenProduct(target);
                          return;
                        }
                      }
                      onNavigate(activity.targetSection);
                    }}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink-primary transition-colors hover:bg-crimson-50 hover:text-crimson-700 whitespace-nowrap"
                  >
                    <span>{activity.actionLabel}</span>
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
        </div>
      </section>

      {/* Row 4: Active Campaign Preview + Top 5 Leaderboard Preview */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
        {/* Active Campaign Preview */}
        <div className="group relative flex min-h-[300px] flex-col justify-end overflow-hidden rounded-3xl border border-border-hairline bg-ink-primary shadow-[var(--shadow-card)] lg:col-span-6">
          {activeCampaign.imageUrl ? (
            <img
              src={activeCampaign.imageUrl}
              alt={activeCampaign.titleFa}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : null}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#1F1C19]/92 via-[#1F1C19]/50 to-[#1F1C19]/15"
          />
          <div className="relative p-5 text-white sm:p-6">
            <p className="text-xs font-medium text-[#FCE7D2]">
              کمپین فعال · {activeCampaign.timeframeLabel}
            </p>
            <h2 className="mt-1.5 text-xl font-extrabold leading-snug">{activeCampaign.titleFa}</h2>
            <p className="mt-2 max-w-md text-xs leading-6 text-white/85">{activeCampaign.subtitle}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenCampaign(activeCampaign)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-surface px-4 py-2 text-xs font-bold text-ink-primary transition-colors hover:bg-amber-warm-50 whitespace-nowrap"
              >
                <span>جزئیات کمپین</span>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('competitions')}
                className="inline-flex min-h-[42px] items-center px-2 text-xs font-semibold text-white/90 underline-offset-4 hover:underline whitespace-nowrap"
              >
                مشاهده همه رقابت‌ها
              </button>
            </div>
          </div>
        </div>

        {/* Top 5 Leaderboard Preview */}
        <div className="flex flex-col justify-between rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4.5 w-4.5 text-amber-warm-600" aria-hidden="true" />
                <h2 className="text-base font-bold text-ink-primary">پنج نفر برتر</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('competitions')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700 whitespace-nowrap shrink-0"
              >
                <span>جدول کامل</span>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1 text-xs text-ink-muted">رتبه‌بندی نمایشی · صرفاً جهت پیش‌نمایش</p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="border-b border-border-hairline text-[11px] font-medium text-ink-muted">
                    <th className="pb-2 pl-2 font-medium">رتبه</th>
                    <th className="pb-2 px-2 font-medium">همکار</th>
                    <th className="pb-2 px-2 font-medium">واحد</th>
                    <th className="pb-2 pr-2 text-left font-medium">امتیاز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {topLeaderboard.map((entry) => (
                    <tr
                      key={entry.id}
                      className={entry.isCurrentUser ? 'bg-crimson-50/60 font-semibold' : ''}
                    >
                      <td className="tabular-nums py-3 pl-2 text-xs font-bold text-ink-secondary">
                        {formatNumber(entry.rank, numeralLocale)}
                      </td>
                      <td className="py-3 px-2 text-ink-primary">
                        <span>{entry.name}</span>
                        {entry.isCurrentUser ? (
                          <span className="mr-1.5 text-[11px] font-medium text-crimson-700"> (شما)</span>
                        ) : null}
                      </td>
                      <td className="py-3 px-2 text-xs text-ink-muted">{entry.departmentLabel}</td>
                      <td className="tabular-nums py-3 pr-2 text-left text-xs font-bold text-ink-primary">
                        {formatNumber(entry.points, numeralLocale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Transparent Demo Notice Footer */}
      <p className="text-center text-xs text-ink-muted">{dataset.demoNoticeText}</p>
    </div>
  );
}
