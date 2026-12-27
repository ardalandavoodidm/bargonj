import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Coins,
  Gift,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type {
  CompetitionRecord,
  CompetitionStatus,
  NumeralLocale,
} from '../../types/domain';
import { formatNumber } from '../../utils/formatters';

interface CompetitionsListTabProps {
  competitions: CompetitionRecord[];
  joinedIds: string[];
  claimedRewardKeys: string[];
  numeralLocale: NumeralLocale;
  onJoinCompetition: (comp: CompetitionRecord) => void;
  onClaimCompetitionReward: (comp: CompetitionRecord) => void;
  onViewCompetitionRanking: (compId: string) => void;
}

type FilterKey = 'all' | 'active' | 'upcoming' | 'completed' | 'mine' | 'team' | 'individual';

const STATUS_META: Record<CompetitionStatus, { label: string; cls: string }> = {
  draft: { label: 'پیش‌نویس', cls: 'bg-surface-subtle text-ink-muted' },
  upcoming: { label: 'به‌زودی', cls: 'bg-amber-warm-50 text-amber-warm-700' },
  active: { label: 'فعال', cls: 'bg-success-50 text-success-700' },
  paused: { label: 'متوقف موقت', cls: 'bg-surface-subtle text-ink-secondary' },
  completed: { label: 'تکمیل‌شده', cls: 'bg-crimson-50 text-crimson-700' },
};

const FILTERS: Array<{ id: FilterKey; label: string }> = [
  { id: 'all', label: 'همه' },
  { id: 'active', label: 'فعال' },
  { id: 'upcoming', label: 'به‌زودی' },
  { id: 'completed', label: 'تکمیل‌شده' },
  { id: 'mine', label: 'رقابت‌های من' },
  { id: 'team', label: 'تیمی' },
  { id: 'individual', label: 'انفرادی' },
];

export function CompetitionsListTab({
  competitions,
  joinedIds,
  claimedRewardKeys,
  numeralLocale,
  onJoinCompetition,
  onClaimCompetitionReward,
  onViewCompetitionRanking,
}: CompetitionsListTabProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selected, setSelected] = useState<CompetitionRecord | null>(null);
  const joinedSet = new Set(joinedIds);

  const visible = competitions
    .filter((c) => c.status !== 'draft')
    .filter((c) => {
      if (filter === 'all') return true;
      if (filter === 'mine') return joinedSet.has(c.id);
      if (filter === 'team' || filter === 'individual') return c.type === filter;
      return c.status === filter;
    });

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="فیلتر رقابت‌ها">
          {FILTERS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={filter === opt.id}
              onClick={() => setFilter(opt.id)}
              className={`min-h-[36px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === opt.id
                  ? 'bg-crimson-600 text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {visible.length === 0 ? (
        <div className="rounded-3xl border border-border-hairline bg-surface p-8 text-center text-sm text-ink-muted">
          رقابتی در این فیلتر یافت نشد.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {visible.map((comp) => {
            const isJoined = joinedSet.has(comp.id);
            const statusMeta = STATUS_META[comp.status];
            const rewardKey = `comp-reward:${comp.id}`;
            const rewardClaimed = claimedRewardKeys.includes(rewardKey);
            const canClaimReward = comp.status === 'completed' && isJoined && !rewardClaimed;

            return (
              <article
                key={comp.id}
                className="flex flex-col justify-between overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]"
              >
                {comp.bannerImageUrl ? (
                  <div className="relative aspect-[16/8] overflow-hidden bg-surface-subtle">
                    <img
                      src={comp.bannerImageUrl}
                      alt={comp.titleFa}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-lg px-2 py-0.5 font-bold ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        <span className="rounded-lg bg-surface-subtle px-2 py-0.5 font-semibold text-ink-secondary">
                          {comp.type === 'team' ? 'رقابت تیمی' : 'رقابت فردی'}
                        </span>
                      </div>
                      <span className="text-ink-muted">داده نمایشی</span>
                    </div>

                    <h3 className="mt-2.5 text-base font-extrabold text-ink-primary">
                      {comp.titleFa}
                    </h3>
                    <p className="mt-1 text-xs leading-6 text-ink-secondary">{comp.description}</p>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-ink-muted">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {comp.timeframeLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span dir="ltr" className="inline-block">
                          {formatNumber(comp.joinedUserIds.length, numeralLocale)} /{' '}
                          {formatNumber(comp.maxParticipants, numeralLocale)}
                        </span>{' '}
                        شرکت‌کننده
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-warm-50/75 px-3 py-2 text-[11px] font-bold text-amber-warm-700 tabular-nums">
                      <Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        پاداش:{' '}
                        <span dir="ltr" className="inline-block">
                          +{formatNumber(comp.reward.soliCoins, numeralLocale)}
                        </span>{' '}
                        سولی‌کوین ·{' '}
                        <span dir="ltr" className="inline-block">
                          +{formatNumber(comp.reward.xp, numeralLocale)}
                        </span>{' '}
                        <span dir="ltr" className="inline-block">XP</span>
                        {comp.reward.exclusiveBadgeLabel ? ` · ${comp.reward.exclusiveBadgeLabel}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-border-hairline pt-4">
                    {canClaimReward ? (
                      <button
                        type="button"
                        onClick={() => onClaimCompetitionReward(comp)}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-success-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-success-700 whitespace-nowrap"
                      >
                        <Gift className="h-4 w-4" aria-hidden="true" />
                        <span>دریافت پاداش پایان رقابت</span>
                      </button>
                    ) : !isJoined && (comp.status === 'active' || comp.status === 'upcoming') ? (
                      <button
                        type="button"
                        onClick={() => onJoinCompetition(comp)}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
                      >
                        <Trophy className="h-4 w-4" aria-hidden="true" />
                        <span>{comp.status === 'upcoming' ? 'پیش‌ثبت‌نام' : 'عضویت در رقابت'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onViewCompetitionRanking(comp.id)}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-surface-subtle px-4 text-xs font-bold text-ink-primary transition-colors hover:bg-[#ECE7DF] whitespace-nowrap"
                      >
                        {rewardClaimed ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 text-success-600" aria-hidden="true" />
                            <span>پاداش دریافت شده · جدول</span>
                          </>
                        ) : (
                          <span>مشاهده جدول رقابت</span>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelected(comp)}
                      className="min-h-[42px] rounded-xl border border-border-hairline px-4 text-xs font-semibold text-ink-secondary hover:bg-surface-subtle whitespace-nowrap"
                    >
                      جزئیات
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="comp-detail-title"
        >
          <div className="animate-panel-in max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-border-hairline bg-surface p-6 shadow-[var(--shadow-floating)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 id="comp-detail-title" className="text-base font-extrabold text-ink-primary">
                  {selected.titleFa}
                </h3>
                <p className="mt-1 text-xs text-ink-muted">{selected.timeframeLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="بستن جزئیات رقابت"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-subtle text-ink-secondary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-6 text-ink-secondary">{selected.description}</p>
            <h4 className="mt-4 text-xs font-extrabold text-ink-primary">قوانین و شرایط شرکت</h4>
            <ul className="mt-2 list-disc space-y-1.5 pr-4 text-xs text-ink-secondary">
              {selected.rulesSummary.map((rule, i) => (
                <li key={i}>{rule}</li>
              ))}
            </ul>
            <p className="mt-4 rounded-xl bg-surface-subtle p-3 text-[11px] text-ink-muted">
              شرکت‌کنندگان شبیه‌سازی‌شده صرفاً برای نمایش تجربه رقابتی فاز ۷ درج شده‌اند.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = selected.id;
                  setSelected(null);
                  onViewCompetitionRanking(id);
                }}
                className="min-h-[42px] rounded-xl bg-crimson-600 px-5 text-xs font-extrabold text-white"
              >
                مشاهده رتبه‌بندی
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="min-h-[42px] rounded-xl border border-border-hairline px-4 text-xs font-semibold text-ink-secondary"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
