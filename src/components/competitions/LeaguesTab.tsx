import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Coins,
  Minus,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type {
  LeagueConfig,
  LeagueSeasonResult,
  LeagueState,
  LeagueTierId,
  NumeralLocale,
} from '../../types/domain';
import { formatDateAdded, formatNumber } from '../../utils/formatters';
import { getLeagueTierMeta, sortLeagueMembers } from '../../utils/competitionEngine';

interface LeaguesTabProps {
  league: LeagueState;
  leagueConfig: LeagueConfig;
  numeralLocale: NumeralLocale;
  onFinishLeagueSeason: () => void;
}

const OUTCOME_LABELS: Record<LeagueSeasonResult['outcome'], { label: string; cls: string }> = {
  promoted: {
    label: 'صعود به لیگ بالاتر',
    cls: 'bg-success-50 text-success-700 border-success-100',
  },
  stayed: {
    label: 'حفظ جایگاه در لیگ فعلی',
    cls: 'bg-amber-warm-50 text-amber-warm-700 border-amber-warm-100',
  },
  demoted: {
    label: 'سقوط به لیگ پایین‌تر',
    cls: 'bg-crimson-50 text-crimson-700 border-crimson-100',
  },
};

function TierIcon({ tier, className }: { tier: LeagueTierId; className?: string }) {
  if (tier === 'diamond' || tier === 'platinum') {
    return <Sparkles className={className} aria-hidden="true" />;
  }
  if (tier === 'gold') {
    return <Trophy className={className} aria-hidden="true" />;
  }
  return <Shield className={className} aria-hidden="true" />;
}

export function LeaguesTab({
  league,
  leagueConfig,
  numeralLocale,
  onFinishLeagueSeason,
}: LeaguesTabProps) {
  const sortedTiers = [...leagueConfig.tiers].sort((a, b) => a.order - b.order);
  const currentMeta = getLeagueTierMeta(leagueConfig, league.currentTier);
  const rankedMembers = sortLeagueMembers(league.members);
  const total = rankedMembers.length;
  const promotionCutoff = leagueConfig.promotionCount;
  const demotionStart = Math.max(promotionCutoff + 1, total - leagueConfig.demotionCount + 1);
  const userRow = rankedMembers.find((m) => m.isCurrentUser) ?? null;

  return (
    <div className="space-y-5">
      {/* Division Ladder */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-extrabold text-ink-primary">
              لیگ هفتگی بارگُنج — فصل {formatNumber(league.seasonNumber, numeralLocale)}
            </h2>
            <p className="mt-1 text-xs leading-6 text-ink-secondary">
              بر اساس امتیاز یادگیری معتبر هفتگی، {formatNumber(promotionCutoff, numeralLocale)} نفر برتر صعود می‌کنند و{' '}
              {formatNumber(leagueConfig.demotionCount, numeralLocale)} نفر انتهای جدول در صورت وجود لیگ پایین‌تر سقوط می‌کنند.
            </p>
          </div>

          <button
            type="button"
            onClick={onFinishLeagueSeason}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
          >
            <Award className="h-4 w-4" aria-hidden="true" />
            <span>پایان دوره هفتگی و محاسبه صعود/سقوط</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {sortedTiers.map((tier) => {
            const isCurrent = tier.id === league.currentTier;
            const isPassed = tier.order < currentMeta.order;
            return (
              <div
                key={tier.id}
                className={`rounded-2xl border p-3 text-center transition-all ${
                  isCurrent
                    ? `${tier.bgClass} ${tier.borderClass} ring-2 ring-crimson-500/30`
                    : isPassed
                      ? 'border-border-hairline bg-surface-subtle/60 opacity-85'
                      : 'border-border-hairline bg-surface'
                }`}
              >
                <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-white/80">
                  <TierIcon tier={tier.id} className={`h-4 w-4 ${tier.colorClass}`} />
                </div>
                <div className="mt-2 text-xs font-extrabold text-ink-primary">{tier.nameFa}</div>
                <div dir="ltr" className="text-[10px] font-semibold text-ink-muted">
                  {tier.nameEn}
                </div>
                <div className="mt-1.5 text-[10px] font-semibold text-ink-secondary tabular-nums">
                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1 text-crimson-700">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      لیگ فعلی
                    </span>
                  ) : (
                    <span>
                      پاداش صعود:{' '}
                      <span dir="ltr" className="inline-block">
                        +{formatNumber(tier.promotionRewardCoins, numeralLocale)}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Last Season Result Banner */}
      {league.lastSeasonResult ? (
        <section
          className={`rounded-3xl border p-5 shadow-[var(--shadow-card)] ${OUTCOME_LABELS[league.lastSeasonResult.outcome].cls}`}
          role="status"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-white/80 px-2.5 py-0.5 text-[11px] font-extrabold text-ink-primary">
                  نتیجه فصل {formatNumber(league.lastSeasonResult.seasonNumber, numeralLocale)}
                </span>
                <span className="text-sm font-extrabold">
                  {OUTCOME_LABELS[league.lastSeasonResult.outcome].label}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-6 text-ink-primary">
                جایگاه نهایی:{' '}
                <strong className="tabular-nums">
                  {formatNumber(league.lastSeasonResult.finalRank, numeralLocale)}
                </strong>{' '}
                از{' '}
                <strong className="tabular-nums">
                  {formatNumber(league.lastSeasonResult.totalInDivision, numeralLocale)}
                </strong>{' '}
                · از لیگ{' '}
                <strong>{getLeagueTierMeta(leagueConfig, league.lastSeasonResult.previousTier).nameFa}</strong> به{' '}
                <strong>{getLeagueTierMeta(leagueConfig, league.lastSeasonResult.nextTier).nameFa}</strong>
              </p>
            </div>
            {(league.lastSeasonResult.rewardCoins > 0 || league.lastSeasonResult.rewardXp > 0) ? (
              <div className="inline-flex items-center gap-1.5 rounded-2xl bg-white/85 px-3.5 py-2 text-xs font-extrabold text-ink-primary tabular-nums whitespace-nowrap">
                <Coins className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
                <span dir="ltr" className="inline-block">
                  +{formatNumber(league.lastSeasonResult.rewardCoins, numeralLocale)}
                </span>
                <span>سولی‌کوین ·</span>
                <span dir="ltr" className="inline-block">
                  +{formatNumber(league.lastSeasonResult.rewardXp, numeralLocale)}
                </span>
                <span>XP</span>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Current Weekly Division Leaderboard */}
      <section className="overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline px-5 py-4">
          <div className="flex items-center gap-2">
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${currentMeta.bgClass}`}>
              <TierIcon tier={currentMeta.id} className={`h-4 w-4 ${currentMeta.colorClass}`} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-ink-primary">
                جدول لیگ {currentMeta.nameFa}
              </h3>
              <p className="text-[11px] text-ink-muted">
                همکاران رقیب شبیه‌سازی‌شده (داده نمایشی فاز ۷)
              </p>
            </div>
          </div>

          {userRow ? (
            <div className="rounded-xl bg-crimson-50 px-3 py-1.5 text-xs font-bold text-crimson-700 tabular-nums">
              جایگاه شما: رتبه {formatNumber(userRow.rank, numeralLocale)} ·{' '}
              {formatNumber(userRow.weeklyScore, numeralLocale)} امتیاز
            </div>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                <th className="px-4 py-3 font-semibold">رتبه</th>
                <th className="px-3 py-3 font-semibold">کارمند</th>
                <th className="px-3 py-3 font-semibold">وضعیت منطقه</th>
                <th className="px-3 py-3 font-semibold">دقت</th>
                <th className="px-4 py-3 font-semibold">امتیاز هفتگی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {rankedMembers.map((member) => {
                const isPromotionZone =
                  member.rank <= promotionCutoff && currentMeta.order < sortedTiers[sortedTiers.length - 1].order;
                const isDemotionZone =
                  member.rank >= demotionStart && currentMeta.order > sortedTiers[0].order;

                return (
                  <tr
                    key={member.userId}
                    className={
                      member.isCurrentUser
                        ? 'bg-crimson-50/55 font-semibold'
                        : 'hover:bg-surface-subtle/40'
                    }
                  >
                    <td className="px-4 py-3 font-extrabold text-ink-primary tabular-nums">
                      {formatNumber(member.rank, numeralLocale)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 rounded-full border border-border-hairline object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-subtle text-[11px] font-bold text-ink-secondary">
                            {member.name.slice(0, 1)}
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-ink-primary">
                            <span>{member.name}</span>
                            {member.isCurrentUser ? (
                              <span className="rounded bg-crimson-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                شما
                              </span>
                            ) : (
                              <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[9px] font-medium text-ink-muted">
                                نمایشی
                              </span>
                            )}
                          </div>
                          {member.departmentLabel ? (
                            <div className="text-[10px] text-ink-muted">{member.departmentLabel}</div>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {isPromotionZone ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-success-50 px-2 py-0.5 text-[11px] font-bold text-success-700">
                          <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          منطقه صعود
                        </span>
                      ) : isDemotionZone ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-crimson-50 px-2 py-0.5 text-[11px] font-bold text-crimson-700">
                          <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          منطقه سقوط
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle px-2 py-0.5 text-[11px] font-semibold text-ink-secondary">
                          <Minus className="h-3 w-3" aria-hidden="true" />
                          ماندگاری
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-ink-secondary">
                      {formatNumber(member.accuracyPercent, numeralLocale)}٪
                    </td>
                    <td className="px-4 py-3 font-extrabold text-ink-primary tabular-nums">
                      {formatNumber(member.weeklyScore, numeralLocale)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Season History */}
      {league.history.length > 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
          <h3 className="text-sm font-extrabold text-ink-primary">تاریخچه فصل‌های لیگ</h3>
          <div className="mt-3 space-y-2.5">
            {league.history.map((item) => (
              <div
                key={`${item.seasonNumber}-${item.completedAtIso}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-hairline bg-surface-subtle/50 px-4 py-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-ink-primary tabular-nums">
                    فصل {formatNumber(item.seasonNumber, numeralLocale)}
                  </span>
                  <span className="text-ink-muted">
                    {formatDateAdded(item.completedAtIso, numeralLocale)}
                  </span>
                  <span className="text-ink-secondary">
                    {getLeagueTierMeta(leagueConfig, item.previousTier).nameFa} ←{' '}
                    {getLeagueTierMeta(leagueConfig, item.nextTier).nameFa}
                  </span>
                </div>
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="font-bold text-ink-primary">
                    رتبه {formatNumber(item.finalRank, numeralLocale)}
                  </span>
                  <span className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${OUTCOME_LABELS[item.outcome].cls}`}>
                    {OUTCOME_LABELS[item.outcome].label}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
