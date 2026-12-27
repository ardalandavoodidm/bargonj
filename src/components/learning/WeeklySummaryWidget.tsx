import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { MissionProgressItem, NumeralLocale, UserProgressState } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { getLocalIsoDate } from '../../utils/gamificationEngine';
import {
  computeWeeklyLearningSummary,
  formatDaySummaryLine,
} from '../../utils/weeklySummary';
import { ProgressBar } from '../ui/ProgressBar';

interface WeeklySummaryWidgetProps {
  progress: UserProgressState;
  missionProgressList?: MissionProgressItem[];
  numeralLocale: NumeralLocale;
  onOpenLearning?: () => void;
  onOpenAchievements?: () => void;
  onStartDailyChallenge?: () => void;
  streakCtaLabel?: string;
  title?: string;
}

function DeltaIndicator({
  current,
  previous,
  numeralLocale,
  unitLabel = '',
}: {
  current: number;
  previous: number;
  numeralLocale: NumeralLocale;
  unitLabel?: string;
}) {
  const diff = current - previous;
  if (previous === 0 && current === 0) return null;
  if (diff === 0) {
    return (
      <span className="tabular-nums text-[11px] font-medium text-ink-muted">
        هم‌سطح هفته قبل
      </span>
    );
  }
  const isUp = diff > 0;
  return (
    <span
      className={`tabular-nums inline-flex items-center gap-0.5 text-[11px] font-semibold ${
        isUp ? 'text-success-700' : 'text-amber-warm-700'
      }`}
    >
      {isUp ? (
        <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      <span>
        {isUp ? '+' : '−'}
        {formatNumber(Math.abs(diff), numeralLocale)}
        {unitLabel ? ` ${unitLabel}` : ''}
      </span>
    </span>
  );
}

/**
 * Weekly employee learning summary widget displaying:
 * - Active learning streak & consecutive-correct answer streak counters with milestone progress
 * - Real Saturday–Friday weekly learning KPIs (active days, studied products, accuracy, coins/time)
 * - Interactive 7-day activity breakdown chart with click/focus day inspection
 * - Seamless switch between current week and previous week
 */
export function WeeklySummaryWidget({
  progress,
  missionProgressList,
  numeralLocale,
  onOpenLearning,
  onOpenAchievements,
  onStartDailyChallenge,
  streakCtaLabel = 'تکمیل چالش امروز برای حفظ زنجیره',
  title = 'خلاصه هفته و پیوستگی یادگیری',
}: WeeklySummaryWidgetProps) {
  const [weekOffset, setWeekOffset] = useState<0 | -1>(0);
  const todayIso = getLocalIsoDate();

  const summary = useMemo(
    () =>
      computeWeeklyLearningSummary({
        progress,
        missionProgressList,
        weekOffset,
        todayIso,
        numeralLocale,
      }),
    [missionProgressList, numeralLocale, progress, todayIso, weekOffset]
  );

  const defaultSelectedIso = useMemo(() => {
    const todayInWeek = summary.dailyBreakdown.find((d) => d.isToday);
    if (todayInWeek) return todayInWeek.isoDate;
    const lastActive = [...summary.dailyBreakdown].reverse().find((d) => d.isActive);
    return lastActive?.isoDate ?? summary.dailyBreakdown[0]?.isoDate ?? '';
  }, [summary.dailyBreakdown]);

  const [selectedIsoByOffset, setSelectedIsoByOffset] = useState<Record<number, string>>({});
  const selectedIso = selectedIsoByOffset[weekOffset] ?? defaultSelectedIso;
  const selectedDay =
    summary.dailyBreakdown.find((d) => d.isoDate === selectedIso) ??
    summary.dailyBreakdown[0];

  const handleSelectWeek = (nextOffset: 0 | -1) => {
    setWeekOffset(nextOffset);
  };

  return (
    <section
      aria-label={title}
      className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      {/* Header Row: Title + Date Range + Week Switcher */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink-primary">
              <CalendarDays className="h-4.5 w-4.5 shrink-0 text-crimson-600" aria-hidden="true" />
              <span>{title}</span>
            </h2>
            <span aria-hidden="true" className="hidden text-ink-muted sm:inline">
              ·
            </span>
            <span className="tabular-nums text-xs font-medium text-ink-muted">
              {summary.weekRangeLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            مبتنی بر فعالیت‌های ثبت‌شده واقعی (مطالعه محصول، بازی آموزشی و مرور هوشمند)
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {/* Interactive segmented week control */}
          <div
            role="group"
            aria-label="انتخاب هفته"
            className="inline-flex items-center gap-1 rounded-xl bg-surface-subtle p-1"
          >
            <button
              type="button"
              aria-pressed={weekOffset === 0}
              onClick={() => handleSelectWeek(0)}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                weekOffset === 0
                  ? 'bg-surface text-crimson-700 shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              این هفته
            </button>
            <button
              type="button"
              aria-pressed={weekOffset === -1}
              onClick={() => handleSelectWeek(-1)}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                weekOffset === -1
                  ? 'bg-surface text-crimson-700 shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              هفته گذشته
            </button>
          </div>

          {onOpenLearning ? (
            <button
              type="button"
              onClick={onOpenLearning}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-bold text-crimson-600 transition-colors hover:text-crimson-700 whitespace-nowrap shrink-0"
            >
              <span>گزارش کامل</span>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Main Split Grid: Active Streak Counters | Weekly Statistics & 7-Day Strip */}
      <div className="mt-5 grid grid-cols-1 gap-6 border-t border-border-hairline pt-5 lg:grid-cols-12 lg:items-stretch lg:gap-0">
        {/* Column 1: Active Streak Counters */}
        <div className="flex flex-col justify-between lg:col-span-4 lg:pl-6 lg:border-l lg:border-border-hairline">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-ink-muted">پیوستگی فعال یادگیری</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="tabular-nums text-4xl font-extrabold leading-none tracking-tight text-ink-primary">
                    {formatNumber(summary.currentStreakDays, numeralLocale)}
                  </span>
                  <span className="text-sm font-semibold text-ink-secondary">روز متوالی</span>
                </div>
              </div>
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  summary.isActiveToday
                    ? 'bg-crimson-50 text-crimson-600'
                    : 'bg-amber-warm-50 text-amber-warm-600'
                }`}
                aria-hidden="true"
              >
                <Flame className="h-6 w-6" />
              </div>
            </div>

            {/* Explicit non-hue-only status line */}
            <p
              className={`mt-3 flex items-center gap-1.5 text-xs font-semibold ${
                summary.isActiveToday ? 'text-success-700' : 'text-amber-warm-700'
              }`}
            >
              {summary.isActiveToday ? (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>فعالیت امروز ثبت شده است</span>
                </>
              ) : (
                <>
                  <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>امروز هنوز فعالیتی ثبت نشده است</span>
                </>
              )}
            </p>

            {/* Next Milestone Progress */}
            <div className="mt-5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink-secondary">
                  {summary.nextMilestone.isAllAchieved
                    ? 'تمام نقاط عطف پیوستگی تکمیل شد'
                    : `هدف بعدی: ${formatNumber(summary.nextMilestone.targetDays, numeralLocale)} روز`}
                </span>
                <span className="tabular-nums text-ink-muted">
                  {summary.nextMilestone.isAllAchieved
                    ? `${formatNumber(100, numeralLocale)}٪`
                    : `${formatNumber(summary.nextMilestone.remainingDays, numeralLocale)} روز باقی‌مانده`}
                </span>
              </div>
              <div className="mt-2">
                <ProgressBar
                  value={summary.nextMilestone.percent}
                  ariaLabel="پیشرفت به سمت نقطه عطف بعدی پیوستگی"
                  barClassName={summary.isActiveToday ? 'bg-crimson-600' : 'bg-amber-warm-500'}
                  heightClassName="h-2"
                  minVisiblePercent={summary.currentStreakDays > 0 ? 5 : 0}
                />
              </div>
            </div>
          </div>

          {/* Secondary Streak Counters (hairline divider, no nested cards) */}
          <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border-hairline pt-4">
            <div>
              <dt className="flex items-center gap-1 text-[11px] text-ink-muted">
                <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-warm-600" aria-hidden="true" />
                <span className="truncate">بهترین رکورد روزانه</span>
              </dt>
              <dd className="tabular-nums mt-1 text-base font-extrabold text-ink-primary">
                {formatNumber(summary.longestStreakDays, numeralLocale)}{' '}
                <span className="text-xs font-medium text-ink-muted">روز</span>
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-[11px] text-ink-muted">
                <Target className="h-3.5 w-3.5 shrink-0 text-success-600" aria-hidden="true" />
                <span className="truncate">پاسخ صحیح متوالی</span>
              </dt>
              <dd className="tabular-nums mt-1 text-base font-extrabold text-ink-primary">
                {formatNumber(summary.currentCorrectAnswerStreak, numeralLocale)}
                <span className="mr-1.5 text-[11px] font-medium text-ink-muted">
                  (رکورد {formatNumber(summary.bestCorrectAnswerStreak, numeralLocale)})
                </span>
              </dd>
            </div>
          </dl>

          {!summary.isActiveToday && onStartDailyChallenge ? (
            <button
              type="button"
              onClick={onStartDailyChallenge}
              className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-crimson-50 px-4 py-2 text-xs font-bold text-crimson-700 transition-colors hover:bg-crimson-600 hover:text-white whitespace-nowrap"
            >
              <span>{streakCtaLabel}</span>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : onOpenAchievements ? (
            <button
              type="button"
              onClick={onOpenAchievements}
              className="mt-4 inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-ink-secondary transition-colors hover:text-crimson-700 whitespace-nowrap"
            >
              <span>مشاهده تقویم پیوستگی و نشان‌ها</span>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Column 2: Weekly Statistics KPIs + Interactive 7-Day Activity Strip */}
        <div className="flex flex-col justify-between border-t border-border-hairline pt-5 lg:col-span-8 lg:border-t-0 lg:pt-0 lg:pr-6">
          {/* Flat 4-KPI Row */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
            <div>
              <dt className="text-[11px] font-medium text-ink-muted">روزهای فعال هفته</dt>
              <dd className="tabular-nums mt-1 text-2xl font-extrabold text-ink-primary">
                {formatNumber(summary.activeDaysCount, numeralLocale)}
                <span className="mr-1 text-xs font-medium text-ink-muted">
                  / {formatNumber(7, numeralLocale)}
                </span>
              </dd>
              <div className="mt-1">
                <DeltaIndicator
                  current={summary.activeDaysCount}
                  previous={summary.previousActiveDaysCount}
                  numeralLocale={numeralLocale}
                  unitLabel="روز"
                />
              </div>
            </div>

            <div>
              <dt className="text-[11px] font-medium text-ink-muted">جلسات و تمرین‌ها</dt>
              <dd className="tabular-nums mt-1 text-2xl font-extrabold text-ink-primary">
                {formatNumber(summary.sessionsCount, numeralLocale)}
              </dd>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted tabular-nums">
                {summary.minutesSpent > 0 ? (
                  <span>حدود {formatNumber(summary.minutesSpent, numeralLocale)} دقیقه</span>
                ) : (
                  <DeltaIndicator
                    current={summary.sessionsCount}
                    previous={summary.previousSessionsCount}
                    numeralLocale={numeralLocale}
                  />
                )}
              </div>
            </div>

            <div>
              <dt className="text-[11px] font-medium text-ink-muted">دقت پاسخ‌گویی</dt>
              <dd className="tabular-nums mt-1 text-2xl font-extrabold text-ink-primary">
                {summary.accuracyPercent !== null
                  ? `${formatNumber(summary.accuracyPercent, numeralLocale)}٪`
                  : '—'}
              </dd>
              <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
                {summary.questionsAnswered > 0
                  ? `${formatNumber(summary.correctAnswers, numeralLocale)} از ${formatNumber(summary.questionsAnswered, numeralLocale)} سؤال`
                  : 'هنوز سؤالی پاسخ داده نشده'}
              </p>
            </div>

            <div>
              <dt className="text-[11px] font-medium text-ink-muted">مطالعه و پاداش</dt>
              <dd className="tabular-nums mt-1 text-2xl font-extrabold text-ink-primary">
                {formatNumber(summary.productsStudiedCount, numeralLocale)}
                <span className="mr-1 text-xs font-medium text-ink-muted">محصول</span>
              </dd>
              <p className="mt-1 text-[11px] font-semibold text-amber-warm-700 tabular-nums">
                {summary.coinsEarned > 0
                  ? `+${formatNumber(summary.coinsEarned, numeralLocale)} سولی‌کوین`
                  : 'سولی‌کوین جدید: ۰'}
              </p>
            </div>
          </dl>

          {/* Interactive 7-Day Activity Bar & Streak Strip */}
          <div className="mt-6 border-t border-border-hairline pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-ink-primary">روند روزانه (شنبه تا جمعه)</span>
              {summary.weeklyMissionsTotal > 0 && weekOffset === 0 ? (
                <span className="tabular-nums text-[11px] text-ink-muted">
                  مأموریت‌های هفتگی:{' '}
                  <strong className="font-bold text-ink-primary">
                    {formatNumber(summary.weeklyMissionsCompleted, numeralLocale)} از{' '}
                    {formatNumber(summary.weeklyMissionsTotal, numeralLocale)}
                  </strong>{' '}
                  تکمیل‌شده
                </span>
              ) : null}
            </div>

            <div
              className="mt-4 grid grid-cols-7 gap-2"
              role="group"
              aria-label="نمودار فعالیت هفتگی روز به روز"
            >
              {summary.dailyBreakdown.map((day) => {
                const isSelected = selectedDay?.isoDate === day.isoDate;
                const barRatio = day.isActive
                  ? Math.max(0.24, day.activityUnits / summary.maxDailyUnits)
                  : 0.08;

                return (
                  <button
                    key={day.isoDate}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={formatDaySummaryLine(day, numeralLocale)}
                    onClick={() =>
                      setSelectedIsoByOffset((prev) => ({
                        ...prev,
                        [weekOffset]: day.isoDate,
                      }))
                    }
                    className={`group flex min-h-[104px] flex-col items-center justify-end gap-2 rounded-2xl px-1 py-2.5 transition-colors ${
                      isSelected
                        ? 'bg-crimson-50/75 ring-1 ring-crimson-200'
                        : 'hover:bg-surface-subtle'
                    }`}
                  >
                    {/* Proportional activity bar (compositor-safe transform scaleY) */}
                    <div className="flex h-12 w-full max-w-[30px] items-end justify-center">
                      <div
                        className={`h-full w-full origin-bottom rounded-t-lg rounded-b-sm transition-transform duration-200 ease-out ${
                          day.isActive
                            ? day.isToday
                              ? 'bg-crimson-600'
                              : 'bg-success-600'
                            : day.isToday
                              ? 'bg-amber-warm-100'
                              : 'bg-border-hairline/80'
                        }`}
                        style={{ transform: `scaleY(${barRatio.toFixed(2)})` }}
                        aria-hidden="true"
                      />
                    </div>

                    {/* Active checkmark or day number */}
                    <div className="flex flex-col items-center gap-0.5">
                      <span
                        className={`tabular-nums flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                          day.isActive
                            ? 'bg-success-600 text-white'
                            : day.isToday
                              ? 'bg-crimson-600 text-white'
                              : 'text-ink-secondary'
                        }`}
                        aria-hidden="true"
                      >
                        {day.isActive ? (
                          <Check className="h-3 w-3" strokeWidth={3} />
                        ) : (
                          day.dayNumberLabel
                        )}
                      </span>
                      <span
                        className={`text-[11px] font-semibold leading-none ${
                          isSelected || day.isToday ? 'text-ink-primary' : 'text-ink-muted'
                        }`}
                      >
                        {day.labelShort}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected day concise inline readout */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-3 text-xs">
              <p className="tabular-nums text-ink-secondary">
                {selectedDay ? formatDaySummaryLine(selectedDay, numeralLocale) : ''}
              </p>
              {!summary.hasAnyActivity ? (
                <span className="text-[11px] font-medium text-ink-muted">
                  در این هفته هنوز فعالیتی ثبت نشده است
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
