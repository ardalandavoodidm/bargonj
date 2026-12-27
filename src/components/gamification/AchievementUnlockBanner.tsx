import { Sparkles, X } from 'lucide-react';
import type { BadgeDefinition, NumeralLocale } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { BadgeIcon } from './BadgeIcon';

interface AchievementUnlockBannerProps {
  badges: BadgeDefinition[];
  numeralLocale: NumeralLocale;
  onViewAll: () => void;
  onDismiss: () => void;
}

/**
 * Pleasant animated notification celebrating newly unlocked achievements.
 */
export function AchievementUnlockBanner({
  badges,
  numeralLocale,
  onViewAll,
  onDismiss,
}: AchievementUnlockBannerProps) {
  if (badges.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-[74px] left-4 z-50 mx-auto max-w-md animate-pop-correct rounded-3xl border border-amber-warm-100 bg-surface p-4 shadow-[0_14px_38px_-10px_rgba(158,27,36,0.22)] lg:right-auto lg:bottom-6 lg:left-6"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-warm-50 text-amber-warm-600 ring-1 ring-amber-warm-100">
          <BadgeIcon name={badges[0].iconName} className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1 text-[11px] font-bold text-crimson-600">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {badges.length === 1
                ? 'دستاورد جدید باز شد!'
                : `${formatNumber(badges.length, numeralLocale)} دستاورد جدید باز شد!`}
            </span>
          </p>
          <h4 className="mt-0.5 text-sm font-extrabold text-ink-primary">{badges[0].nameFa}</h4>
          <p className="mt-0.5 text-xs leading-5 text-ink-secondary">{badges[0].description}</p>
          {badges.length > 1 ? (
            <p className="mt-1 text-[11px] font-semibold text-amber-warm-700 tabular-nums">
              و {formatNumber(badges.length - 1, numeralLocale)} نشان دیگر
            </p>
          ) : null}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onViewAll}
              className="min-h-[34px] rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-crimson-700"
            >
              مشاهده دستاوردها
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[34px] rounded-xl bg-surface-subtle px-3 text-xs font-semibold text-ink-secondary hover:bg-[#ECE7DF]"
            >
              بستن
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="بستن اعلان دستاورد"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
