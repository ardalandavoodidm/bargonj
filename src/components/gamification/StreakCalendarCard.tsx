import { Check, Flame, Trophy } from 'lucide-react';
import type { NumeralLocale, StreakState } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import {
  buildWeeklyStreakCalendar,
  computeLearningStreak,
  getLocalIsoDate,
} from '../../utils/gamificationEngine';

interface StreakCalendarCardProps {
  streak: StreakState;
  numeralLocale: NumeralLocale;
  compact?: boolean;
}

/**
 * Displays current streak, longest streak, and local Saturday–Friday weekly calendar.
 * Strictly counts meaningful learning activities (never app opens or product browsing).
 */
export function StreakCalendarCard({
  streak,
  numeralLocale,
  compact = false,
}: StreakCalendarCardProps) {
  const todayIso = getLocalIsoDate();
  const info = computeLearningStreak(streak.activeLocalDates, todayIso);
  const longest = Math.max(streak.longestStreakDays, info.longestStreak);
  const calendarDays = buildWeeklyStreakCalendar(streak.activeLocalDates, todayIso, numeralLocale);

  return (
    <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-extrabold text-ink-primary">
            <Flame className="h-5 w-5 text-crimson-600" aria-hidden="true" />
            <span>پیوستگی یادگیری</span>
          </h3>
          {!compact ? (
            <p className="mt-1 text-xs leading-5 text-ink-muted">
              محاسبه‌شده با تاریخ محلی؛ فقط بازی آموزشی، مرور هوشمند و مطالعه ثبت‌شده شمارش می‌شوند.
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="text-center">
            <p className="text-[11px] whitespace-nowrap text-ink-muted">پیوستگی فعلی</p>
            <p className="tabular-nums mt-0.5 flex items-baseline justify-center gap-1 whitespace-nowrap text-lg font-extrabold text-crimson-700">
              <span>{formatNumber(info.currentStreak, numeralLocale)}</span>
              <span className="text-xs font-medium text-ink-muted">روز</span>
            </p>
          </div>
          <div className="h-8 w-px bg-border-hairline" aria-hidden="true" />
          <div className="text-center">
            <p className="flex items-center justify-center gap-1 text-[11px] whitespace-nowrap text-ink-muted">
              <Trophy className="h-3 w-3 text-amber-warm-600" aria-hidden="true" />
              <span>رکورد</span>
            </p>
            <p className="tabular-nums mt-0.5 flex items-baseline justify-center gap-1 whitespace-nowrap text-lg font-extrabold text-ink-primary">
              <span>{formatNumber(longest, numeralLocale)}</span>
              <span className="text-xs font-medium text-ink-muted">روز</span>
            </p>
          </div>
        </div>
      </div>

      {/* 7-Day Weekly Activity Calendar */}
      <div
        className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-2"
        role="list"
        aria-label="تقویم فعالیت یادگیری هفته جاری"
      >
        {calendarDays.map((day) => {
          const boxClass = day.isActive
            ? 'bg-success-600 text-white border-success-600'
            : day.isToday
              ? 'bg-crimson-50 text-crimson-700 border-crimson-200 border-dashed'
              : day.isFuture
                ? 'bg-surface-subtle/60 text-ink-muted border-border-hairline'
                : 'bg-surface-subtle text-ink-secondary border-border-hairline';

          return (
            <div
              key={day.isoDate}
              role="listitem"
              aria-label={`${day.labelShort} ${day.dayNumberLabel}: ${
                day.isActive ? 'تکمیل شده' : day.isToday ? 'امروز' : 'ثبت نشده'
              }`}
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-2.5 px-1 text-center transition-colors ${boxClass}`}
            >
              <span className="text-[11px] font-bold opacity-90">{day.labelShort}</span>
              <span className="tabular-nums flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold">
                {day.isActive ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.8} aria-hidden="true" />
                ) : (
                  day.dayNumberLabel
                )}
              </span>
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-[11px] text-ink-muted">
        {info.isActiveToday
          ? 'فعالیت یادگیری امروز شما ثبت شده است. فردا هم برای حفظ زنجیره برگردید!'
          : 'برای حفظ زنجیره امروز، یک بازی آموزشی، مرور هوشمند یا مطالعه محصول را تکمیل کنید.'}
      </p>
    </section>
  );
}
