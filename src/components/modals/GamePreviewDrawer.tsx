import { Bell, BellOff, Clock, Coins } from 'lucide-react';
import type { GameModule, NumeralLocale } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { DrawerShell } from '../ui/DrawerShell';
import { GameIcon } from '../ui/NavIcon';

interface GamePreviewDrawerProps {
  game: GameModule | null;
  isReminderSaved: boolean;
  numeralLocale: NumeralLocale;
  onClose: () => void;
  onToggleReminder: (gameId: string) => void;
}

export function GamePreviewDrawer({
  game,
  isReminderSaved,
  numeralLocale,
  onClose,
  onToggleReminder,
}: GamePreviewDrawerProps) {
  if (!game) {
    return null;
  }

  return (
    <DrawerShell
      titleId="game-drawer-title"
      eyebrow={game.phaseLabel}
      title={game.titleFa}
      closeLabel="بستن پیش‌نمایش بازی"
      maxWidthClassName="max-w-md"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={() => onToggleReminder(game.id)}
          className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors ${
            isReminderSaved
              ? 'bg-success-50 text-success-700 hover:bg-success-100'
              : 'bg-crimson-600 text-white hover:bg-crimson-700'
          }`}
        >
          {isReminderSaved ? (
            <>
              <BellOff className="h-4.5 w-4.5" aria-hidden="true" />
              <span>یادآور انتشار ثبت شد (لغو)</span>
            </>
          ) : (
            <>
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              <span>ذخیره یادآور انتشار</span>
            </>
          )}
        </button>
      }
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-warm-50 text-amber-warm-600">
        <GameIcon name={game.iconName} className="h-7 w-7" />
      </div>

      <p className="ltr-inline mt-4 text-xs font-semibold tracking-wide text-ink-muted">
        {game.titleEn}
      </p>
      <p className="mt-2 text-sm leading-7 text-ink-secondary">{game.shortDescription}</p>

      <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-border-hairline py-4 text-sm">
        <div>
          <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>زمان تقریبی</span>
          </dt>
          <dd className="mt-1 font-semibold text-ink-primary tabular-nums">
            {formatNumber(game.estimatedMinutes, numeralLocale)} دقیقه
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
            <span>پاداش پیش‌بینی‌شده</span>
          </dt>
          <dd className="mt-1 text-xs font-semibold text-amber-warm-700">
            {game.plannedRewardRange}
          </dd>
        </div>
      </dl>

      <section className="mt-6">
        <h3 className="text-sm font-bold text-ink-primary">هدف آموزشی</h3>
        <p className="mt-2 text-sm leading-7 text-ink-secondary">{game.learningObjective}</p>
      </section>

      <section className="mt-6">
        <h3 className="text-sm font-bold text-ink-primary">قواعد و ساختار در فاز ۲</h3>
        <ul className="mt-2.5 space-y-2.5">
          {game.rulesSummary.map((rule) => (
            <li key={rule} className="flex items-start gap-2.5 text-sm leading-6 text-ink-secondary">
              <span
                aria-hidden="true"
                className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-warm-600"
              />
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-6 rounded-2xl bg-surface-subtle p-4 text-xs leading-6 text-ink-secondary">
        موتور کامل بازی‌ها در فاز دوم پیاده‌سازی می‌شود. در این فاز می‌توانید یادآور انتشار را در پروفایل نمایشی خود ذخیره کنید.
      </div>
    </DrawerShell>
  );
}
