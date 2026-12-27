import { useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Coins,
  Flag,
  Flame,
  Gift,
  Lock,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { BADGE_CATEGORY_META } from '../data/gamificationSeedData';
import type {
  BadgeCategoryId,
  GamificationConfig,
  GamificationUserState,
  MissionProgressItem,
  NumeralLocale,
  RewardCatalogItem,
} from '../types/domain';
import { formatDateAdded, formatNumber } from '../utils/formatters';
import {
  computeLearningStreak,
  computeWalletSummary,
  type BadgeProgressItem,
  type GamifiedLevelProgress,
} from '../utils/gamificationEngine';
import { BadgeIcon } from '../components/gamification/BadgeIcon';
import { RewardsCenterSection } from '../components/gamification/RewardsCenterSection';
import { StreakCalendarCard } from '../components/gamification/StreakCalendarCard';
import { WalletLedgerSection } from '../components/gamification/WalletLedgerSection';
import { ProgressBar } from '../components/ui/ProgressBar';

export type AchievementsTabId = 'overview' | 'wallet' | 'badges' | 'missions' | 'rewards';

interface AchievementsPageProps {
  config: GamificationConfig;
  gamification: GamificationUserState;
  levelProgress: GamifiedLevelProgress;
  badgeProgressList: BadgeProgressItem[];
  missionProgressList: MissionProgressItem[];
  initialTab?: AchievementsTabId;
  numeralLocale: NumeralLocale;
  onSelectTab: (tab: AchievementsTabId) => void;
  onRedeemReward: (reward: RewardCatalogItem) => void;
  onEquipFrame: (rewardId: string | null) => void;
}

const TABS: { id: AchievementsTabId; label: string; icon: typeof Award }[] = [
  { id: 'overview', label: 'نمای کلی', icon: Sparkles },
  { id: 'wallet', label: 'کیف پول سولی‌کوین', icon: Wallet },
  { id: 'badges', label: 'نشان‌ها و دستاوردها', icon: Award },
  { id: 'missions', label: 'مأموریت‌ها', icon: Flag },
  { id: 'rewards', label: 'مرکز پاداش‌ها', icon: Gift },
];

export function AchievementsPage({
  config,
  gamification,
  levelProgress,
  badgeProgressList,
  missionProgressList,
  initialTab = 'overview',
  numeralLocale,
  onSelectTab,
  onRedeemReward,
  onEquipFrame,
}: AchievementsPageProps) {
  const [activeTab, setActiveTab] = useState<AchievementsTabId>(initialTab);
  const [badgeCategoryFilter, setBadgeCategoryFilter] = useState<BadgeCategoryId | 'all'>('all');

  const handleTabChange = (tab: AchievementsTabId) => {
    setActiveTab(tab);
    onSelectTab(tab);
  };

  const wallet = computeWalletSummary(gamification.transactions);
  const streakInfo = computeLearningStreak(gamification.streak.activeLocalDates);
  const unlockedBadges = badgeProgressList.filter((b) => b.unlocked);
  const lockedBadges = badgeProgressList.filter((b) => !b.unlocked);
  const dailyMissions = missionProgressList.filter((m) => m.mission.period === 'daily');
  const weeklyMissions = missionProgressList.filter((m) => m.mission.period === 'weekly');
  const completedMissionsCount = missionProgressList.filter((m) => m.completed).length;

  const sortedLevels = [...config.levels].sort((a, b) => a.requiredXp - b.requiredXp);
  const filteredBadges =
    badgeCategoryFilter === 'all'
      ? badgeProgressList
      : badgeProgressList.filter((b) => b.badge.category === badgeCategoryFilter);

  return (
    <div className="space-y-6">
      {/* Hero Summary Card */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-warm-50 text-amber-warm-600">
              <Award className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-ink-primary sm:text-xl">
                دستاوردهای من، کیف پول و پاداش‌ها
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-6 text-ink-secondary sm:text-sm">
                تجربه یادگیری (<span className="ltr-inline font-semibold">XP</span>) سطح دانش شما را تعیین می‌کند و سولی‌کوین ارز پاداش برای دریافت آیتم‌های نمایشی است.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleTabChange('rewards')}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-crimson-600 px-5 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
          >
            <Gift className="h-4 w-4" aria-hidden="true" />
            <span>ورود به مرکز پاداش‌ها</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border-hairline pt-5 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl bg-crimson-50/70 p-3.5">
            <dt className="text-[11px] font-medium text-crimson-700">سطح فعلی</dt>
            <dd className="mt-1 text-base font-extrabold text-crimson-700 tabular-nums">
              سطح {formatNumber(levelProgress.level, numeralLocale)} · {levelProgress.levelTitle}
            </dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3.5">
            <dt className="text-[11px] font-medium text-ink-muted">امتیاز تجربه (XP)</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
              {formatNumber(levelProgress.totalXp, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-amber-warm-50 p-3.5">
            <dt className="flex items-center gap-1 text-[11px] font-medium text-amber-warm-700">
              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
              <span>سولی‌کوین</span>
            </dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-amber-warm-700">
              {formatNumber(wallet.currentBalance, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-success-50 p-3.5">
            <dt className="text-[11px] font-medium text-success-700">نشان‌های بازشده</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-success-700">
              {formatNumber(unlockedBadges.length, numeralLocale)}
              <span className="mr-1 text-xs font-medium text-success-700/75">
                / {formatNumber(badgeProgressList.length, numeralLocale)}
              </span>
            </dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3.5">
            <dt className="flex items-center gap-1 text-[11px] font-medium text-ink-muted">
              <Flame className="h-3.5 w-3.5 text-crimson-600" aria-hidden="true" />
              <span>پیوستگی</span>
            </dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
              {formatNumber(streakInfo.currentStreak, numeralLocale)}{' '}
              <span className="text-xs font-medium text-ink-muted">روز</span>
            </dd>
          </div>
        </dl>
      </section>

      {/* Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="بخش‌های دستاوردهای من"
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-border-hairline bg-surface p-1.5 shadow-[var(--shadow-card)]"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleTabChange(tab.id)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-crimson-600 text-white'
                  : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.id === 'missions' && completedMissionsCount > 0 ? (
                <span
                  className={`tabular-nums rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                    isActive ? 'bg-white/25 text-white' : 'bg-success-50 text-success-700'
                  }`}
                >
                  {formatNumber(completedMissionsCount, numeralLocale)}/
                  {formatNumber(missionProgressList.length, numeralLocale)}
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
            {/* XP Progression Ladder */}
            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-ink-primary">مسیر سطوح و تجربه (XP)</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {levelProgress.isMaxLevel
                      ? 'تبریک! به بالاترین سطح دانش بارگُنج رسیده‌اید.'
                      : `${formatNumber(levelProgress.remainingXp, numeralLocale)} امتیاز تجربه تا سطح «${levelProgress.nextLevelTitle}»`}
                  </p>
                </div>
                <span dir="ltr" className="tabular-nums inline-block rounded-xl bg-crimson-50 px-3 py-1.5 text-xs font-extrabold text-crimson-700">
                  {formatNumber(levelProgress.totalXp, numeralLocale)} XP
                </span>
              </div>

              <div className="mt-4">
                <ProgressBar
                  value={levelProgress.percent}
                  ariaLabel="پیشرفت به سمت سطح بعدی"
                  barClassName="bg-crimson-600"
                  heightClassName="h-3"
                  minVisiblePercent={5}
                />
              </div>

              <ol className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {sortedLevels.map((lvl, idx) => {
                  const reached = levelProgress.totalXp >= lvl.requiredXp;
                  const isCurrent = lvl.level === levelProgress.level;
                  const isLastOdd =
                    sortedLevels.length % 2 === 1 && idx === sortedLevels.length - 1;
                  return (
                    <li
                      key={lvl.level}
                      className={`flex items-start gap-3 rounded-2xl border p-3 text-xs ${
                        isLastOdd ? 'sm:col-span-2' : ''
                      } ${
                        isCurrent
                          ? 'border-crimson-200 bg-crimson-50/70'
                          : reached
                            ? 'border-success-100 bg-success-50/50'
                            : 'border-border-hairline bg-surface-subtle/60 opacity-80'
                      }`}
                    >
                      <span
                        className={`tabular-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                          isCurrent
                            ? 'bg-crimson-600 text-white'
                            : reached
                              ? 'bg-success-600 text-white'
                              : 'bg-surface text-ink-muted ring-1 ring-border-hairline'
                        }`}
                      >
                        {formatNumber(lvl.level, numeralLocale)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-ink-primary">{lvl.nameFa}</span>
                          {isCurrent ? (
                            <span className="rounded bg-crimson-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              فعلی
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                          از {formatNumber(lvl.requiredXp, numeralLocale)} XP · {lvl.description}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* Streak Calendar */}
            <div className="space-y-6 lg:col-span-5">
              <StreakCalendarCard streak={gamification.streak} numeralLocale={numeralLocale} />

              {/* Recent Rewards / Transactions */}
              <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-ink-primary">آخرین تراکنش‌های پاداش</h3>
                  <button
                    type="button"
                    onClick={() => handleTabChange('wallet')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700"
                  >
                    <span>دفترکل کامل</span>
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <ul className="mt-3 divide-y divide-border-hairline text-xs">
                  {gamification.transactions.slice(0, 4).map((tx) => {
                    const isCredit = tx.direction === 'credit';
                    return (
                      <li key={tx.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink-primary">{tx.description}</p>
                          <p className="mt-0.5 text-[10px] text-ink-muted tabular-nums">
                            {formatDateAdded(tx.isoDate, numeralLocale)}
                          </p>
                        </div>
                        <span
                          dir="ltr"
                          className={`tabular-nums inline-block shrink-0 font-extrabold ${
                            isCredit ? 'text-success-700' : 'text-crimson-700'
                          }`}
                        >
                          {isCredit ? '+' : '−'}
                          {formatNumber(tx.amount, numeralLocale)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          </div>

          {/* Quick Missions & Badges Preview */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-ink-primary">مأموریت‌های امروز</h3>
                <button
                  type="button"
                  onClick={() => handleTabChange('missions')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700"
                >
                  <span>همه مأموریت‌ها</span>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {dailyMissions.slice(0, 3).map((item) => (
                  <div key={item.mission.id} className="rounded-2xl bg-surface-subtle p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-ink-primary">{item.mission.titleFa}</span>
                      <span className="tabular-nums font-bold text-amber-warm-700">
                        +{formatNumber(item.mission.rewardCoins, numeralLocale)} سولی‌کوین
                      </span>
                    </div>
                    <div className="mt-2">
                      <ProgressBar
                        value={item.percent}
                        ariaLabel={item.mission.titleFa}
                        barClassName={item.completed ? 'bg-success-600' : 'bg-amber-warm-500'}
                        heightClassName="h-2"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-ink-muted tabular-nums">
                      پیشرفت: {formatNumber(Math.min(item.current, item.target), numeralLocale)} /{' '}
                      {formatNumber(item.target, numeralLocale)}
                      {item.completed ? ' · تکمیل شد' : ''}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-ink-primary">نشان‌های منتخب</h3>
                <button
                  type="button"
                  onClick={() => handleTabChange('badges')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700"
                >
                  <span>همه {formatNumber(badgeProgressList.length, numeralLocale)} نشان</span>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[...unlockedBadges, ...lockedBadges].slice(0, 4).map((item) => (
                  <div
                    key={item.badge.id}
                    className={`flex items-start gap-3 rounded-2xl border p-3.5 ${
                      item.unlocked
                        ? 'border-success-100 bg-success-50/60'
                        : 'border-border-hairline bg-surface-subtle'
                    }`}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        item.unlocked
                          ? 'bg-success-600 text-white'
                          : 'bg-surface text-ink-muted ring-1 ring-border-hairline'
                      }`}
                    >
                      <BadgeIcon name={item.badge.iconName} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink-primary">
                        {item.badge.nameFa}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {item.unlocked ? 'دریافت‌شده' : item.badge.conditionLabel}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {/* ---------- TAB 2: SOLICOIN WALLET & LEDGER ---------- */}
      {activeTab === 'wallet' ? (
        <WalletLedgerSection
          transactions={gamification.transactions}
          numeralLocale={numeralLocale}
        />
      ) : null}

      {/* ---------- TAB 3: BADGES & ACHIEVEMENTS ---------- */}
      {activeTab === 'badges' ? (
        <div className="space-y-5">
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-ink-primary">
                  نشان‌ها و دستاوردها ({formatNumber(unlockedBadges.length, numeralLocale)} از{' '}
                  {formatNumber(badgeProgressList.length, numeralLocale)})
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  نشان‌ها به‌صورت خودکار پس از تحقق شرایط واقعی یادگیری، دقت، پیوستگی و کاوش باز می‌شوند.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="فیلتر دسته نشان‌ها">
                <button
                  type="button"
                  aria-pressed={badgeCategoryFilter === 'all'}
                  onClick={() => setBadgeCategoryFilter('all')}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap ${
                    badgeCategoryFilter === 'all'
                      ? 'bg-crimson-600 text-white'
                      : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
                  }`}
                >
                  همه
                </button>
                {(Object.keys(BADGE_CATEGORY_META) as BadgeCategoryId[]).map((catId) => (
                  <button
                    key={catId}
                    type="button"
                    aria-pressed={badgeCategoryFilter === catId}
                    onClick={() => setBadgeCategoryFilter(catId)}
                    className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap ${
                      badgeCategoryFilter === catId
                        ? 'bg-crimson-600 text-white'
                        : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
                    }`}
                  >
                    {BADGE_CATEGORY_META[catId].labelFa}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBadges.map((item) => (
              <article
                key={item.badge.id}
                className={`flex flex-col justify-between rounded-3xl border p-5 shadow-[var(--shadow-card)] ${
                  item.unlocked
                    ? 'border-success-100 bg-success-50/45'
                    : 'border-border-hairline bg-surface'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                        item.unlocked
                          ? 'bg-success-600 text-white'
                          : 'bg-surface-subtle text-ink-muted ring-1 ring-border-hairline'
                      }`}
                    >
                      <BadgeIcon name={item.badge.iconName} className="h-6 w-6" />
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        item.unlocked
                          ? 'bg-success-50 text-success-700'
                          : 'bg-surface-subtle text-ink-muted'
                      }`}
                    >
                      {item.unlocked ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>بازشده</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>قفل</span>
                        </>
                      )}
                    </span>
                  </div>

                  <p className="mt-3 text-[11px] font-semibold text-ink-muted">
                    {BADGE_CATEGORY_META[item.badge.category].labelFa}
                  </p>
                  <h4 className="mt-1 text-sm font-extrabold text-ink-primary">
                    {item.badge.nameFa}
                  </h4>
                  <p className="mt-1 text-xs leading-6 text-ink-secondary">
                    {item.badge.description}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-border-hairline pt-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-ink-muted">{item.badge.conditionLabel}</span>
                    <span className="tabular-nums font-bold text-ink-primary">
                      {formatNumber(Math.min(item.currentValue, item.threshold), numeralLocale)} /{' '}
                      {formatNumber(item.threshold, numeralLocale)}
                    </span>
                  </div>
                  <ProgressBar
                    value={item.percent}
                    ariaLabel={item.badge.nameFa}
                    barClassName={item.unlocked ? 'bg-success-600' : 'bg-amber-warm-500'}
                    heightClassName="h-2"
                  />
                  {item.unlocked && item.unlockedRecord ? (
                    <p className="text-[11px] font-semibold text-success-700 tabular-nums">
                      تاریخ دریافت: {formatDateAdded(item.unlockedRecord.unlockedAtIso, numeralLocale)}
                    </p>
                  ) : null}
                </div>
              </article>
            ))}
          </section>
        </div>
      ) : null}

      {/* ---------- TAB 4: MISSIONS ---------- */}
      {activeTab === 'missions' ? (
        <div className="space-y-6">
          {[
            { title: 'مأموریت‌های روزانه', subtitle: 'مبنای محاسبه: فعالیت‌های واقعی امروز (تاریخ محلی)', items: dailyMissions },
            { title: 'مأموریت‌های هفتگی', subtitle: 'مبنای محاسبه: پیشرفت هفته جاری (شنبه تا جمعه)', items: weeklyMissions },
          ].map((group) => (
            <section
              key={group.title}
              className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-ink-primary">{group.title}</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">{group.subtitle}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {group.items.map((item) => (
                  <article
                    key={item.mission.id}
                    className={`rounded-2xl border p-4 ${
                      item.completed
                        ? 'border-success-100 bg-success-50/55'
                        : 'border-border-hairline bg-surface-subtle'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-extrabold text-ink-primary">
                          {item.mission.titleFa}
                        </h4>
                        <p className="mt-1 text-xs leading-5 text-ink-secondary">
                          {item.mission.description}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                          item.completed
                            ? 'bg-success-600 text-white'
                            : 'bg-surface text-ink-muted ring-1 ring-border-hairline'
                        }`}
                      >
                        {item.completed ? 'تکمیل شد' : 'در حال انجام'}
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-[11px] tabular-nums">
                        <span className="font-semibold text-ink-secondary">
                          پیشرفت:{' '}
                          {formatNumber(Math.min(item.current, item.target), numeralLocale)} /{' '}
                          {formatNumber(item.target, numeralLocale)}
                          {item.mission.metric === 'accuracy_percent' ? '٪' : ''}
                        </span>
                        <span className="text-ink-muted">
                          مهلت: {formatDateAdded(item.deadlineIso, numeralLocale)}
                        </span>
                      </div>
                      <ProgressBar
                        value={item.percent}
                        ariaLabel={item.mission.titleFa}
                        barClassName={item.completed ? 'bg-success-600' : 'bg-crimson-600'}
                        heightClassName="h-2"
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2.5 text-[11px]">
                      <span className="tabular-nums font-bold text-amber-warm-700">
                        پاداش: +{formatNumber(item.mission.rewardCoins, numeralLocale)} سولی‌کوین · +
                        {formatNumber(item.mission.rewardXp, numeralLocale)} XP
                      </span>
                      {item.rewardClaimed ? (
                        <span className="font-semibold text-success-700">در دفترکل ثبت شد</span>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : null}

      {/* ---------- TAB 5: REWARDS CENTER ---------- */}
      {activeTab === 'rewards' ? (
        <RewardsCenterSection
          catalog={config.rewardCatalog}
          redemptions={gamification.redemptions}
          currentBalance={wallet.currentBalance}
          equippedFrameId={gamification.equippedProfileFrameRewardId}
          numeralLocale={numeralLocale}
          onRedeem={onRedeemReward}
          onEquipFrame={onEquipFrame}
        />
      ) : null}
    </div>
  );
}
