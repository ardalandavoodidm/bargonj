import {
  Award,
  Bell,
  CheckCheck,
  Flag,
  Swords,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { CompetitionNotificationItem, NumeralLocale } from '../../types/domain';
import { formatDateAdded } from '../../utils/formatters';

interface NotificationsTabProps {
  notifications: CompetitionNotificationItem[];
  numeralLocale: NumeralLocale;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenTarget: (item: CompetitionNotificationItem) => void;
}

const TYPE_ICON: Record<CompetitionNotificationItem['type'], typeof Bell> = {
  duel_received: Swords,
  duel_accepted: Swords,
  competition_soon: Trophy,
  campaign_started: Flag,
  competition_result: Award,
  league_change: TrendingUp,
  competition_reward: Award,
};

const TYPE_BADGE: Record<CompetitionNotificationItem['type'], string> = {
  duel_received: 'bg-crimson-50 text-crimson-600',
  duel_accepted: 'bg-success-50 text-success-600',
  competition_soon: 'bg-amber-warm-50 text-amber-warm-700',
  campaign_started: 'bg-amber-warm-50 text-amber-warm-700',
  competition_result: 'bg-success-50 text-success-700',
  league_change: 'bg-crimson-50 text-crimson-700',
  competition_reward: 'bg-amber-warm-50 text-amber-warm-700',
};

export function NotificationsTab({
  notifications,
  numeralLocale,
  onMarkRead,
  onMarkAllRead,
  onOpenTarget,
}: NotificationsTabProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div>
          <h2 className="text-base font-extrabold text-ink-primary">اعلان‌های رقابت، لیگ و دوئل</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            رویدادهای واقعی حاصل از فعالیت‌ها و چالش‌های نمایشی شما در فاز ۷.
          </p>
        </div>

        {unreadCount > 0 ? (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-surface-subtle px-3.5 text-xs font-bold text-ink-primary hover:bg-[#ECE7DF]"
          >
            <CheckCheck className="h-4 w-4 text-success-600" aria-hidden="true" />
            <span>علامت‌گذاری همه به عنوان خوانده‌شده</span>
          </button>
        ) : null}
      </section>

      {notifications.length === 0 ? (
        <div className="rounded-3xl border border-border-hairline bg-surface p-8 text-center text-sm text-ink-muted">
          اعلان فعالی در بخش رقابت‌ها وجود ندارد.
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((item) => {
            const Icon = TYPE_ICON[item.type] ?? Bell;
            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between gap-3 rounded-3xl border p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center ${
                  item.isRead
                    ? 'border-border-hairline bg-surface'
                    : 'border-crimson-100 bg-crimson-50/35'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${TYPE_BADGE[item.type]}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-extrabold text-ink-primary">{item.title}</h3>
                      {!item.isRead ? (
                        <span className="h-2 w-2 rounded-full bg-crimson-600" aria-label="خوانده‌نشده" />
                      ) : null}
                      {item.isDemoNotification ? (
                        <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[9px] text-ink-muted">
                          نمایشی
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs leading-6 text-ink-secondary">{item.message}</p>
                    <div className="mt-1 text-[10px] text-ink-muted tabular-nums">
                      {formatDateAdded(item.isoDate, numeralLocale)} · {item.timestamp}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {item.targetTab ? (
                    <button
                      type="button"
                      onClick={() => {
                        onMarkRead(item.id);
                        onOpenTarget(item);
                      }}
                      className="min-h-[36px] rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white hover:bg-crimson-700 whitespace-nowrap"
                    >
                      مشاهده بخش
                    </button>
                  ) : null}
                  {!item.isRead ? (
                    <button
                      type="button"
                      onClick={() => onMarkRead(item.id)}
                      className="min-h-[36px] rounded-xl border border-border-hairline px-3 text-xs font-semibold text-ink-secondary hover:bg-surface-subtle whitespace-nowrap"
                    >
                      خواندم
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
