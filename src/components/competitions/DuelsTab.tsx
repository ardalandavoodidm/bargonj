import { Check, Handshake, Play, Swords, Trophy, X } from 'lucide-react';
import type { DuelRecord, NumeralLocale } from '../../types/domain';
import { formatDateAdded, formatNumber } from '../../utils/formatters';

interface DuelsTabProps {
  duels: DuelRecord[];
  currentUserId: string;
  wins: number;
  draws: number;
  losses: number;
  numeralLocale: NumeralLocale;
  onOpenNewDuel: () => void;
  onAcceptDuel: (duel: DuelRecord) => void;
  onRejectDuel: (duelId: string) => void;
  onPlayDuel: (duel: DuelRecord) => void;
}

export function DuelsTab({
  duels,
  currentUserId,
  wins,
  draws,
  losses,
  numeralLocale,
  onOpenNewDuel,
  onAcceptDuel,
  onRejectDuel,
  onPlayDuel,
}: DuelsTabProps) {
  const incoming = duels.filter((d) => d.status === 'pending_incoming');
  const active = duels.filter((d) => d.status === 'accepted');
  const history = duels.filter((d) => d.status === 'completed' || d.status === 'rejected');

  return (
    <div className="space-y-6">
      {/* Header + Stats */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="flex items-center gap-2 text-base font-extrabold text-ink-primary">
              <Swords className="h-5 w-5 text-crimson-600" aria-hidden="true" />
              <span>دوئل‌های یک‌به‌یک</span>
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              با همکاران روی سؤالات و زمان یکسان رقابت کنید. در محیط دمو، حریفان به‌صورت شفاف شبیه‌سازی می‌شوند.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewDuel}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-crimson-600 px-5 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
          >
            <Swords className="h-4 w-4" aria-hidden="true" />
            <span>چالش جدید</span>
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-border-hairline pt-4 text-center">
          <div className="rounded-2xl bg-success-50 p-3">
            <dt className="text-[11px] font-medium text-success-700">برد</dt>
            <dd className="tabular-nums mt-0.5 text-xl font-extrabold text-success-700">
              {formatNumber(wins, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-amber-warm-50 p-3">
            <dt className="text-[11px] font-medium text-amber-warm-700">مساوی</dt>
            <dd className="tabular-nums mt-0.5 text-xl font-extrabold text-amber-warm-700">
              {formatNumber(draws, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3">
            <dt className="text-[11px] font-medium text-ink-muted">باخت</dt>
            <dd className="tabular-nums mt-0.5 text-xl font-extrabold text-ink-primary">
              {formatNumber(losses, numeralLocale)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Incoming Duel Invitations */}
      {incoming.length > 0 ? (
        <section className="rounded-3xl border border-amber-warm-100 bg-amber-warm-50/60 p-5 sm:p-6">
          <h4 className="text-sm font-extrabold text-amber-warm-700">دعوت‌های ورودی</h4>
          <div className="mt-3 space-y-3">
            {incoming.map((duel) => (
              <div
                key={duel.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-border-hairline bg-surface p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-extrabold text-ink-primary">
                    {duel.challenger.name}{' '}
                    <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                      حریف شبیه‌سازی‌شده
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-ink-muted tabular-nums">
                    {formatNumber(duel.questionCount, numeralLocale)} سؤال · زمان هر سؤال:{' '}
                    {formatNumber(duel.timeLimitSeconds, numeralLocale)} ثانیه · {duel.createdDisplayTime}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onAcceptDuel(duel)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-success-600 px-4 text-xs font-extrabold text-white hover:bg-success-700"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>قبول و شروع</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectDuel(duel.id)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border-hairline bg-surface-subtle px-4 text-xs font-bold text-ink-secondary hover:bg-[#ECE7DF]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>رد کردن</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Accepted / Ready Duels */}
      {active.length > 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h4 className="text-sm font-extrabold text-ink-primary">دوئل‌های آماده اجرا</h4>
          <div className="mt-3 space-y-3">
            {active.map((duel) => {
              const opponent =
                duel.challenger.id === currentUserId ? duel.opponent : duel.challenger;
              return (
                <div
                  key={duel.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-subtle p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-ink-primary">
                      در برابر {opponent.name} (شبیه‌سازی‌شده)
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                      {formatNumber(duel.questionCount, numeralLocale)} سؤال ·{' '}
                      {formatNumber(duel.timeLimitSeconds, numeralLocale)} ثانیه
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayDuel(duel)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-extrabold text-white hover:bg-crimson-700"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ورود به دوئل</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* History */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <h4 className="text-base font-extrabold text-ink-primary">تاریخچه دوئل‌ها</h4>
        {history.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface-subtle p-6 text-center text-xs text-ink-muted">
            هنوز دوئلی تکمیل نشده است.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border-hairline text-xs">
            {history.map((duel) => {
              const isWin = duel.winnerId === currentUserId;
              const isDraw = duel.winnerId === 'draw';
              const isRejected = duel.status === 'rejected';
              const opponent =
                duel.challenger.id === currentUserId ? duel.opponent : duel.challenger;

              return (
                <li
                  key={duel.id}
                  className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-ink-primary">
                        {opponent.name}
                      </span>
                      <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                        شبیه‌سازی‌شده
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                          isRejected
                            ? 'bg-surface-subtle text-ink-muted'
                            : isWin
                              ? 'bg-success-50 text-success-700'
                              : isDraw
                                ? 'bg-amber-warm-50 text-amber-warm-700'
                                : 'bg-crimson-50 text-crimson-700'
                        }`}
                      >
                        {isRejected ? (
                          'رد شده'
                        ) : isWin ? (
                          <>
                            <Trophy className="h-3 w-3" aria-hidden="true" />
                            <span>پیروزی</span>
                          </>
                        ) : isDraw ? (
                          <>
                            <Handshake className="h-3 w-3" aria-hidden="true" />
                            <span>مساوی</span>
                          </>
                        ) : (
                          'شکست'
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {duel.resultNote ?? formatDateAdded(duel.createdAtIso, numeralLocale)}
                    </p>
                  </div>

                  {!isRejected ? (
                    <div dir="ltr" className="tabular-nums shrink-0 text-sm font-extrabold text-ink-primary">
                      {formatNumber(duel.challengerScore, numeralLocale)} –{' '}
                      {formatNumber(duel.opponentScore, numeralLocale)}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
