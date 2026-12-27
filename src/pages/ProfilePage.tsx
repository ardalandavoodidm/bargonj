import { useState } from 'react';
import { Award, CheckCircle2, Coins, RotateCcw, Settings2, Trophy } from 'lucide-react';
import type {
  BargonjDataset,
  NumeralLocale,
  Product,
  UserProgressState,
  UserRole,
} from '../types/domain';
import type { GameLearningStats } from '../utils/gameEngine';
import { formatDurationSeconds } from '../utils/gameEngine';
import type { OverallLearningSummary } from '../utils/learningEngine';
import {
  type CategoryMasteryItem,
  type LevelProgress,
  formatDateAdded,
  formatNumber,
} from '../utils/formatters';
import { FRONTEND_ENV } from '../config/environment';
import { resolveIsolationFlags } from '../config/rbac';
import { RoleSwitcher } from '../components/admin/RoleSwitcher';
import { AchievementIcon } from '../components/ui/NavIcon';
import { ProgressBar } from '../components/ui/ProgressBar';
import { UserAvatar } from '../components/ui/UserAvatar';
import { AccountSelfServicePanels } from '../components/profile/AccountSelfServicePanels';
import { useAuth } from '../context/AuthContext';

interface ProfilePageProps {
  dataset: BargonjDataset;
  progress: UserProgressState;
  levelProgress: LevelProgress;
  soliCoins: number;
  categoryMastery: CategoryMasteryItem[];
  gameStats?: GameLearningStats;
  learningSummary?: OverallLearningSummary;
  onOpenLearning?: () => void;
  activeRole?: UserRole;
  onChangeRole?: (role: UserRole) => void;
  appDataMode?: 'demo' | 'production';
  onToggleNumeralLocale: (locale: NumeralLocale) => void;
  onOpenProduct: (product: Product) => void;
  onResetDemoProgress: () => void;
  userAvatarFrameClass?: string;
  unlockedBadgesCount?: number;
  totalBadgesCount?: number;
  onOpenAchievements?: () => void;
  leagueTierLabel?: string;
  onOpenCompetitions?: () => void;
}

export function ProfilePage({
  dataset,
  progress,
  levelProgress,
  soliCoins,
  categoryMastery,
  gameStats,
  learningSummary,
  onOpenLearning,
  activeRole,
  onChangeRole,
  appDataMode = 'demo',
  onToggleNumeralLocale,
  onOpenProduct,
  onResetDemoProgress,
  userAvatarFrameClass,
  unlockedBadgesCount,
  totalBadgesCount,
  onOpenAchievements,
  leagueTierLabel,
  onOpenCompetitions,
}: ProfilePageProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const { user: authUser, isApiAuthMode, openAuthModal, logout } = useAuth();
  const { profile, achievements, products } = dataset;

  const reviewedProducts = products.filter((p) => progress.reviewedProductIds.includes(p.id));
  const totalChallengesDone = progress.completedDailyChallengeIds.length;

  return (
    <div className="space-y-6">
      {/* User Identity Card */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <UserAvatar
              src={profile.avatarUrl}
              name={profile.fullName}
              size="xl"
              rounded="2xl"
              className={userAvatarFrameClass || ''}
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink-muted">
                {isApiAuthMode || appDataMode === 'production'
                  ? 'حساب سازمانی (PostgreSQL API)'
                  : 'پروفایل نمایشی'}
              </p>
              <h2 className="mt-0.5 text-xl font-extrabold text-ink-primary">{profile.fullName}</h2>
              <p className="mt-1 text-sm text-ink-secondary">
                {profile.roleTitle} · {profile.departmentLabel}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {profile.locationLabel} · کد نمایشی{' '}
                <span className="ltr-inline">{profile.employeeCode}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 border-t border-border-hairline pt-4 sm:border-t-0 sm:pt-0">
            <div>
              <p className="text-xs text-ink-muted">سطح فعلی</p>
              <p className="tabular-nums mt-1 text-lg font-extrabold text-ink-primary">
                سطح {formatNumber(levelProgress.level, progress.numeralLocale)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">موجودی سولی‌کوین</p>
              <p className="tabular-nums mt-1 inline-flex items-center gap-1.5 text-lg font-extrabold text-amber-warm-700">
                <Coins className="h-4.5 w-4.5 text-amber-warm-600" aria-hidden="true" />
                {formatNumber(soliCoins, progress.numeralLocale)}
              </p>
            </div>
          </div>
        </div>

        {/* XP Bar */}
        <div className="mt-6 border-t border-border-hairline pt-4">
          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <span className="font-semibold text-ink-primary">{levelProgress.levelTitle}</span>
            <span className="tabular-nums text-ink-muted">
              {formatNumber(levelProgress.currentLevelXp, progress.numeralLocale)} از{' '}
              {formatNumber(levelProgress.xpForNextLevel, progress.numeralLocale)} امتیاز سطح فعلی
            </span>
          </div>
          <div className="mt-2">
            <ProgressBar
              value={levelProgress.percent}
              ariaLabel="پیشرفت امتیاز سطح فعلی"
              barClassName="bg-crimson-600"
              heightClassName="h-2.5"
              minVisiblePercent={4}
            />
          </div>
        </div>
      </section>

      {/* Authenticated Enterprise Account Panel */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-bold text-ink-primary">حساب کاربری سازمانی</h3>
            <p className="mt-1 text-xs leading-6 text-ink-secondary">
              {authUser
                ? `متصل با ${authUser.email || authUser.employeeCode || authUser.displayName} · نقش: ${authUser.role}`
                : 'برای دسترسی به داده‌های واقعی و همگام‌سازی سمت سرور، وارد حساب سازمانی خود شوید.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={openAuthModal}
              className="min-h-[40px] rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 whitespace-nowrap"
            >
              {authUser ? 'مدیریت حساب' : 'ورود به حساب سازمانی'}
            </button>
            {authUser ? (
              <button
                type="button"
                onClick={() => void logout()}
                className="min-h-[40px] rounded-xl bg-surface-subtle px-4 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF] whitespace-nowrap"
              >
                خروج
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <AccountSelfServicePanels />

      {/* Personalized Learning & Gamification Quick Summary */}
      {learningSummary || onOpenAchievements ? (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {learningSummary ? (
            <div className="flex flex-col justify-between gap-4 rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:p-6">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-ink-primary">یادگیری شخصی و مرور هوشمند</h3>
                <p className="text-xs text-ink-secondary tabular-nums">
                  {formatNumber(learningSummary.masteredCount, progress.numeralLocale)} مسلط ·{' '}
                  {formatNumber(learningSummary.needsReviewCount, progress.numeralLocale)} نیازمند مرور ·{' '}
                  {formatNumber(learningSummary.reviewSessionsCompleted, progress.numeralLocale)} مرور هوشمند
                </p>
              </div>
              {onOpenLearning ? (
                <button
                  type="button"
                  onClick={onOpenLearning}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 whitespace-nowrap"
                >
                  یادگیری من
                </button>
              ) : null}
            </div>
          ) : null}

          {onOpenAchievements ? (
            <div className="flex flex-col justify-between gap-4 rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:p-6">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-ink-primary">دستاوردها و کیف پول سولی‌کوین</h3>
                <p className="text-xs text-ink-secondary tabular-nums">
                  {formatNumber(unlockedBadgesCount ?? 0, progress.numeralLocale)} از{' '}
                  {formatNumber(totalBadgesCount ?? 0, progress.numeralLocale)} نشان بازشده ·{' '}
                  {formatNumber(soliCoins, progress.numeralLocale)} سولی‌کوین
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAchievements}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl bg-amber-warm-600 px-4 text-xs font-bold text-white hover:bg-amber-warm-700 whitespace-nowrap"
              >
                دستاوردهای من
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Phase 7 League & Earned Digital Certificates */}
      {(leagueTierLabel || progress.competitions.earnedCertificates.length > 0) ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-warm-600" aria-hidden="true" />
              <div>
                <h3 className="text-base font-bold text-ink-primary">لیگ هفتگی و گواهی‌های رقابت</h3>
                <p className="text-xs text-ink-muted">
                  لیگ فعلی: <strong>{leagueTierLabel ?? '—'}</strong> · برد دوئل:{' '}
                  <span className="tabular-nums">
                    {formatNumber(progress.competitions.duelWins, progress.numeralLocale)}
                  </span>{' '}
                  · گواهی دیجیتال نمایشی:{' '}
                  <span className="tabular-nums">
                    {formatNumber(progress.competitions.earnedCertificates.length, progress.numeralLocale)}
                  </span>
                </p>
              </div>
            </div>
            {onOpenCompetitions ? (
              <button
                type="button"
                onClick={onOpenCompetitions}
                className="min-h-[40px] rounded-xl bg-crimson-50 px-4 text-xs font-bold text-crimson-700 hover:bg-crimson-100 whitespace-nowrap"
              >
                مرکز رقابت‌ها
              </button>
            ) : null}
          </div>

          {progress.competitions.earnedCertificates.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {progress.competitions.earnedCertificates.map((cert) => (
                <div
                  key={cert.id}
                  className="rounded-2xl border border-amber-warm-100 bg-amber-warm-50/60 p-3.5 text-xs"
                >
                  <div className="font-extrabold text-ink-primary">{cert.titleFa}</div>
                  <div className="mt-1 text-[11px] text-ink-secondary">{cert.sourceTitleFa}</div>
                  <div className="mt-1 text-[10px] text-ink-muted tabular-nums">
                    {formatDateAdded(cert.isoDate, progress.numeralLocale)} · گواهی آموزشی نمایشی
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Mastery & Achievements */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Achievements */}
        <div className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-7">
          <h3 className="text-base font-bold text-ink-primary">نشان‌ها و دستاوردها</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            بر اساس پیشرفت نمایشی فعلی شما در این مرورگر به‌روزرسانی می‌شوند
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {achievements.map((ach) => {
              let value = 0;
              if (ach.metric === 'reviewed') value = reviewedProducts.length;
              else if (ach.metric === 'coins') value = soliCoins;
              else value = totalChallengesDone;
              const unlocked = value >= ach.unlockThreshold;

              return (
                <div
                  key={ach.id}
                  className={`flex items-start gap-3 rounded-2xl p-4 ${
                    unlocked ? 'bg-success-50/75' : 'bg-surface-subtle'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      unlocked
                        ? 'bg-success-600 text-white'
                        : 'bg-surface text-ink-muted ring-1 ring-border-hairline'
                    }`}
                  >
                    <AchievementIcon name={ach.iconName} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-ink-primary">{ach.title}</h4>
                    <p className="mt-0.5 text-xs leading-5 text-ink-secondary">{ach.description}</p>
                    <p
                      className={`mt-1.5 text-[11px] font-semibold tabular-nums ${
                        unlocked ? 'text-success-700' : 'text-ink-muted'
                      }`}
                    >
                      {unlocked
                        ? 'دریافت شده'
                        : `هدف: ${formatNumber(ach.unlockThreshold, progress.numeralLocale)} ${
                            ach.metric === 'reviewed'
                              ? 'محصول'
                              : ach.metric === 'coins'
                                ? 'سولی‌کوین'
                                : 'چالش روزانه'
                          }`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Summary */}
        <div className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-5">
          <h3 className="text-base font-bold text-ink-primary">خلاصه دسته‌بندی‌ها</h3>
          <div className="mt-4 space-y-4">
            {categoryMastery.map(({ category, reviewed, total, percent }) => (
              <div key={category.id}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink-primary">{category.titleFa}</span>
                  <span className="tabular-nums text-ink-muted">
                    {formatNumber(reviewed, progress.numeralLocale)} /{' '}
                    {formatNumber(total, progress.numeralLocale)} ({formatNumber(percent, progress.numeralLocale)}٪)
                  </span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar
                    value={percent}
                    ariaLabel={`پیشرفت ${category.titleFa}`}
                    barClassName="bg-success-600"
                    heightClassName="h-2"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Game Engine Learning Analytics */}
      {gameStats ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4.5 w-4.5 text-amber-warm-600" aria-hidden="true" />
              <h3 className="text-base font-bold text-ink-primary">عملکرد در بازی‌های آموزشی</h3>
            </div>
            <span className="text-xs text-ink-muted">محاسبه‌شده فقط از بازی‌های تکمیل‌شده</span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-surface-subtle p-3.5 text-center">
              <dt className="text-[11px] text-ink-muted">بازی‌های انجام‌شده</dt>
              <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
                {formatNumber(gameStats.gamesPlayed, progress.numeralLocale)}
              </dd>
            </div>
            <div className="rounded-2xl bg-surface-subtle p-3.5 text-center">
              <dt className="text-[11px] text-ink-muted">کل سؤالات پاسخ‌داده‌شده</dt>
              <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
                {formatNumber(gameStats.totalQuestionsAnswered, progress.numeralLocale)}
              </dd>
            </div>
            <div className="rounded-2xl bg-success-50 p-3.5 text-center">
              <dt className="text-[11px] text-success-700">دقت کلی</dt>
              <dd className="tabular-nums mt-1 text-xl font-extrabold text-success-700">
                {formatNumber(gameStats.overallAccuracy, progress.numeralLocale)}٪
              </dd>
            </div>
            <div className="rounded-2xl bg-amber-warm-50 p-3.5 text-center">
              <dt className="text-[11px] text-amber-warm-700">مجموع امتیاز بازی‌ها</dt>
              <dd className="tabular-nums mt-1 text-xl font-extrabold text-amber-warm-700">
                {formatNumber(gameStats.totalPointsEarned, progress.numeralLocale)}
              </dd>
            </div>
          </dl>

          {gameStats.gamesPlayed === 0 ? (
            <p className="mt-4 rounded-2xl bg-surface-subtle p-4 text-center text-xs text-ink-muted">
              با تکمیل اولین بازی در بخش «بازی‌ها»، نمودار دقت به تفکیک دسته‌بندی، محصول و مباحث نیازمند مرور اینجا نمایش داده می‌شود.
            </p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-ink-primary">دقت به تفکیک دسته‌بندی</h4>
                  <div className="mt-2.5 space-y-2.5">
                    {gameStats.accuracyByCategory.map((item) => (
                      <div key={item.id}>
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-ink-primary">{item.label}</span>
                          <span className="tabular-nums text-ink-muted">
                            {formatNumber(item.correct, progress.numeralLocale)} /{' '}
                            {formatNumber(item.answered, progress.numeralLocale)} ({formatNumber(item.accuracyPercent, progress.numeralLocale)}٪)
                          </span>
                        </div>
                        <div className="mt-1">
                          <ProgressBar
                            value={item.accuracyPercent}
                            ariaLabel={`دقت ${item.label}`}
                            barClassName={item.accuracyPercent >= 70 ? 'bg-success-600' : 'bg-amber-warm-500'}
                            heightClassName="h-2"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {gameStats.accuracyByProduct.length > 0 ? (
                  <div className="border-t border-border-hairline pt-4">
                    <h4 className="text-xs font-bold text-ink-primary">دقت به تفکیک محصول</h4>
                    <ul className="mt-2 divide-y divide-border-hairline text-xs">
                      {gameStats.accuracyByProduct.slice(0, 5).map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                          <span className="truncate font-medium text-ink-primary">{item.label}</span>
                          <span className="tabular-nums shrink-0 font-bold text-ink-secondary">
                            {formatNumber(item.accuracyPercent, progress.numeralLocale)}٪
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-ink-primary">مباحث نیازمند مرور بیشتر</h4>
                  {gameStats.frequentlyMissedTopics.length === 0 ? (
                    <p className="mt-2 rounded-xl bg-success-50 p-3 text-xs text-success-700">
                      عالی! در بازی‌های ثبت‌شده پاسخ اشتباهی وجود ندارد.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {gameStats.frequentlyMissedTopics.map((topic) => (
                        <li key={topic.questionId} className="rounded-xl bg-crimson-50/70 p-3 text-xs">
                          <p className="font-bold text-crimson-700">{topic.label}</p>
                          <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                            {topic.productName} · {topic.questionTypeLabel} ·{' '}
                            {formatNumber(topic.missCount, progress.numeralLocale)} بار اشتباه
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-t border-border-hairline pt-4">
                  <h4 className="text-xs font-bold text-ink-primary">آخرین بازی‌ها</h4>
                  <ul className="mt-2 divide-y divide-border-hairline text-xs">
                    {gameStats.recentGames.slice(0, 4).map((g) => (
                      <li key={g.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <span className="font-semibold text-ink-primary">{g.modeLabelFa}</span>
                          <span className="mr-2 text-[11px] text-ink-muted tabular-nums">
                            {formatDurationSeconds(g.totalTimeSpentSeconds, progress.numeralLocale)}
                          </span>
                        </div>
                        <span className="tabular-nums shrink-0 font-bold text-success-700">
                          {formatNumber(g.accuracyPercent, progress.numeralLocale)}٪
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Reviewed Products History */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-ink-primary">تاریخچه محصولات مرور شده</h3>
          <span className="tabular-nums text-xs text-ink-muted">
            {formatNumber(reviewedProducts.length, progress.numeralLocale)} مورد
          </span>
        </div>

        {reviewedProducts.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface-subtle p-5 text-center text-sm text-ink-muted">
            هنوز محصولی به عنوان «مرور شده» ثبت نشده است. از بخش «محصولات» مطالعه را آغاز کنید.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border-hairline">
            {reviewedProducts.map((product) => (
              <li key={product.id} className="py-3 first:pt-2 last:pb-1">
                <button
                  type="button"
                  onClick={() => onOpenProduct(product)}
                  className="flex w-full items-center justify-between gap-3 text-right transition-colors hover:text-crimson-700"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-success-600" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-ink-primary">
                        {product.name}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {product.brandFa} · <span className="ltr-inline">{product.skuCode}</span>
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-ink-muted">مشاهده</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Display Preferences & Demo Reset */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center gap-2">
          <Settings2 className="h-4.5 w-4.5 text-ink-secondary" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">تنظیمات نمایش</h3>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-4 divide-y divide-border-hairline">
          {(() => {
            const iso = resolveIsolationFlags({
              isProduction: FRONTEND_ENV.isProduction,
              dataSource: FRONTEND_ENV.dataSource,
            });
            const allowDemoControls =
              iso.allowDemoRoleSwitcher && appDataMode !== 'production';
            return (
              <>
                {allowDemoControls && activeRole && onChangeRole ? (
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-sm font-semibold text-ink-primary">نقش کاربری نمایشی (قابلیت دمو)</p>
                      <p className="text-xs text-ink-muted">
                        برای آزمایش دسترسی‌ها در محیط توسعه (در محیط عملیاتی غیرفعال است)
                      </p>
                    </div>
                    <RoleSwitcher activeRole={activeRole} onChangeRole={onChangeRole} />
                  </div>
                ) : null}

                <div className={`flex flex-wrap items-center justify-between gap-3 ${allowDemoControls && activeRole && onChangeRole ? 'pt-4' : ''}`}>
                  <div>
                    <p className="text-sm font-semibold text-ink-primary">قالب نمایش اعداد</p>
                    <p className="text-xs text-ink-muted">انتخاب بین ارقام فارسی و انگلیسی در جداول و آمار</p>
                  </div>
                  <div className="inline-flex rounded-xl bg-surface-subtle p-1" role="group" aria-label="قالب اعداد">
                    <button
                      type="button"
                      onClick={() => onToggleNumeralLocale('fa')}
                      aria-pressed={progress.numeralLocale === 'fa'}
                      className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        progress.numeralLocale === 'fa'
                          ? 'bg-surface text-ink-primary shadow-xs'
                          : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      فارسی (۱۲۳)
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleNumeralLocale('en')}
                      aria-pressed={progress.numeralLocale === 'en'}
                      className={`ltr-inline min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        progress.numeralLocale === 'en'
                          ? 'bg-surface text-ink-primary shadow-xs'
                          : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      English (123)
                    </button>
                  </div>
                </div>

                {allowDemoControls && iso.allowDemoReset ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                    <div>
                      <p className="text-sm font-semibold text-ink-primary">بازنشانی داده‌های نمایشی</p>
                      <p className="text-xs text-ink-muted">
                        پاک کردن تغییرات آزمایشی ذخیره‌شده در این مرورگر و بازگشت به حالت اولیه
                      </p>
                    </div>
                    {confirmReset ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onResetDemoProgress();
                            setConfirmReset(false);
                          }}
                          className="min-h-[38px] rounded-xl bg-crimson-600 px-3.5 text-xs font-semibold text-white hover:bg-crimson-700 whitespace-nowrap"
                        >
                          تأیید بازنشانی
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="min-h-[38px] rounded-xl bg-surface-subtle px-3.5 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF] whitespace-nowrap"
                        >
                          انصراف
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border-hairline bg-surface-subtle px-3.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-[#ECE7DF] whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>بازنشانی حالت نمایشی</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </>
            );
          })()}
        </div>
      </section>
    </div>
  );
}
