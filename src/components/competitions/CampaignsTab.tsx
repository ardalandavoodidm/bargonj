import { useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Coins,
  Flag,
  Gift,
  Users,
  X,
} from 'lucide-react';
import type {
  CampaignRecord,
  CampaignStatus,
  DuelRecord,
  GameSessionResult,
  NumeralLocale,
  TeamRecord,
} from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { computeCampaignProgress } from '../../utils/competitionEngine';

interface CampaignsTabProps {
  campaigns: CampaignRecord[];
  currentUserId: string;
  reviewedProductIds: string[];
  gameHistory: GameSessionResult[];
  duels: DuelRecord[];
  activeTeam: TeamRecord | null;
  claimedRewardKeys: string[];
  numeralLocale: NumeralLocale;
  onJoinCampaign: (campaign: CampaignRecord) => void;
  onClaimCampaignReward: (campaign: CampaignRecord) => void;
}

const STATUS_META: Record<CampaignStatus, { label: string; cls: string }> = {
  upcoming: { label: 'به‌زودی', cls: 'bg-amber-warm-50 text-amber-warm-700' },
  active: { label: 'در حال اجرا', cls: 'bg-success-50 text-success-700' },
  paused: { label: 'متوقف موقت', cls: 'bg-surface-subtle text-ink-secondary' },
  completed: { label: 'تکمیل‌شده', cls: 'bg-crimson-50 text-crimson-700' },
};

export function CampaignsTab({
  campaigns,
  currentUserId,
  reviewedProductIds,
  gameHistory,
  duels,
  activeTeam,
  claimedRewardKeys,
  numeralLocale,
  onJoinCampaign,
  onClaimCampaignReward,
}: CampaignsTabProps) {
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);

  const computedList = campaigns.map((campaign) =>
    computeCampaignProgress({
      campaign,
      userId: currentUserId,
      reviewedProductIds,
      gameHistory,
      duels,
      activeTeam,
    })
  );

  const selectedComputed =
    computedList.find((c) => c.campaign.id === selectedCampaignId) ?? null;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <h2 className="text-base font-extrabold text-ink-primary">کمپین‌های یادگیری سازمانی</h2>
        <p className="mt-1 text-xs leading-6 text-ink-secondary">
          پیشرفت در هر کمپین فقط بر اساس فعالیت‌های واقعی تکمیل‌شده (مطالعه محصول، بازی آموزشی و دوئل) محاسبه می‌شود و صرفاً بازدید از صفحات امتیازی ثبت نمی‌کند.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {computedList.map((item) => {
          const { campaign } = item;
          const statusMeta = STATUS_META[campaign.status];
          const rewardKey = `campaign-reward:${campaign.id}`;
          const rewardClaimed = claimedRewardKeys.includes(rewardKey);
          const canClaim =
            !rewardClaimed &&
            (campaign.status === 'completed' || (item.isJoined && item.individualCompleted));

          return (
            <article
              key={campaign.id}
              className="flex flex-col justify-between overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]"
            >
              {campaign.bannerImageUrl ? (
                <div className="relative aspect-[16/8] overflow-hidden bg-surface-subtle">
                  <img
                    src={campaign.bannerImageUrl}
                    alt={campaign.titleFa}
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
                      {campaign.isTeamCampaign ? (
                        <span className="rounded-lg bg-surface-subtle px-2 py-0.5 font-semibold text-ink-secondary">
                          فردی + تیمی
                        </span>
                      ) : null}
                    </div>
                    <span className="text-ink-muted">کمپین نمایشی</span>
                  </div>

                  <h3 className="mt-2.5 text-base font-extrabold text-ink-primary">
                    {campaign.titleFa}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-semibold text-amber-warm-700">
                    {campaign.subtitle}
                  </p>
                  <p className="mt-2 text-xs leading-6 text-ink-secondary">{campaign.description}</p>

                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {campaign.timeframeLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatNumber(item.totalParticipants, numeralLocale)} شرکت‌کننده
                    </span>
                  </div>

                  {/* Verified Real-Activity Progress Bar */}
                  <div className="mt-4 rounded-2xl bg-surface-subtle/75 p-3">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-ink-primary">پیشرفت فعالیت‌های واقعی شما</span>
                      <span className="text-crimson-700 tabular-nums">
                        {formatNumber(item.individualPercent, numeralLocale)}٪ (
                        <span dir="ltr" className="inline-block">
                          {formatNumber(item.userCompletedActivities, numeralLocale)} /{' '}
                          {formatNumber(item.individualGoal, numeralLocale)}
                        </span>
                        )
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-crimson-600 transition-all duration-300"
                        style={{ width: `${item.individualPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-warm-50/75 px-3 py-2 text-[11px] font-bold text-amber-warm-700 tabular-nums">
                    <Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      پاداش: +{formatNumber(campaign.reward.soliCoins, numeralLocale)} سولی‌کوین · +
                      {formatNumber(campaign.reward.xp, numeralLocale)} XP
                      {campaign.reward.certificateTitle ? ' · گواهی دیجیتال' : ''}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-border-hairline pt-4">
                  {canClaim ? (
                    <button
                      type="button"
                      onClick={() => onClaimCampaignReward(campaign)}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-success-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-success-700 whitespace-nowrap"
                    >
                      <Gift className="h-4 w-4" aria-hidden="true" />
                      <span>دریافت پاداش و گواهی</span>
                    </button>
                  ) : !item.isJoined && (campaign.status === 'active' || campaign.status === 'upcoming') ? (
                    <button
                      type="button"
                      onClick={() => onJoinCampaign(campaign)}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
                    >
                      <Flag className="h-4 w-4" aria-hidden="true" />
                      <span>عضویت در کمپین</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedCampaignId(campaign.id)}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-surface-subtle px-4 text-xs font-bold text-ink-primary hover:bg-[#ECE7DF] whitespace-nowrap"
                    >
                      {rewardClaimed ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-success-600" aria-hidden="true" />
                          <span>پاداش دریافت شده · نتایج</span>
                        </>
                      ) : (
                        <span>مشاهده اهداف و نتایج</span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedCampaignId(campaign.id)}
                    className="min-h-[42px] rounded-xl border border-border-hairline px-4 text-xs font-semibold text-ink-secondary hover:bg-surface-subtle whitespace-nowrap"
                  >
                    جزئیات و نتایج
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Campaign Detail & Results Modal */}
      {selectedComputed ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="campaign-detail-title"
        >
          <div className="animate-panel-in max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-border-hairline bg-surface p-6 shadow-[var(--shadow-floating)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className={`inline-block rounded-lg px-2 py-0.5 text-[10px] font-bold ${STATUS_META[selectedComputed.campaign.status].cls}`}>
                  {STATUS_META[selectedComputed.campaign.status].label}
                </span>
                <h3 id="campaign-detail-title" className="mt-2 text-base font-extrabold text-ink-primary">
                  {selectedComputed.campaign.titleFa}
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {selectedComputed.campaign.timeframeLabel} · مخاطبان: {selectedComputed.campaign.eligibleAudienceLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCampaignId(null)}
                aria-label="بستن جزئیات کمپین"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-subtle text-ink-secondary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* KPI Summary */}
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-surface-subtle p-3 text-center">
                <div className="text-[10px] text-ink-muted">شرکت‌کنندگان</div>
                <div className="mt-1 text-base font-extrabold text-ink-primary tabular-nums">
                  {formatNumber(selectedComputed.totalParticipants, numeralLocale)}
                </div>
              </div>
              <div className="rounded-2xl bg-surface-subtle p-3 text-center">
                <div className="text-[10px] text-ink-muted">فعالیت‌های تکمیل‌شده</div>
                <div className="mt-1 text-base font-extrabold text-ink-primary tabular-nums">
                  {formatNumber(selectedComputed.totalCompletedActivities, numeralLocale)}
                </div>
              </div>
              <div className="rounded-2xl bg-surface-subtle p-3 text-center">
                <div className="text-[10px] text-ink-muted">میانگین دقت</div>
                <div className="mt-1 text-base font-extrabold text-success-700 tabular-nums">
                  {formatNumber(selectedComputed.averageAccuracy, numeralLocale)}٪
                </div>
              </div>
            </div>

            {/* Required Activities Checklist */}
            <div className="mt-4">
              <h4 className="text-xs font-extrabold text-ink-primary">اهداف فردی کمپین</h4>
              <div className="mt-2 space-y-2">
                {selectedComputed.activityBreakdown.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border-hairline px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 font-semibold text-ink-primary">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${act.completed ? 'text-success-600' : 'text-ink-muted/40'}`}
                        aria-hidden="true"
                      />
                      {act.labelFa}
                    </span>
                    <span dir="ltr" className="inline-block font-bold text-ink-secondary tabular-nums whitespace-nowrap">
                      {formatNumber(act.current, numeralLocale)} / {formatNumber(act.target, numeralLocale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Team Goal */}
            {selectedComputed.campaign.isTeamCampaign ? (
              <div className="mt-4 rounded-2xl border border-border-hairline bg-surface-subtle/50 p-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-ink-primary">هدف تیمی</span>
                  <span className="text-amber-warm-700 tabular-nums">
                    <span dir="ltr" className="inline-block">
                      {formatNumber(selectedComputed.teamCompletedActivities, numeralLocale)} /{' '}
                      {formatNumber(selectedComputed.teamGoal, numeralLocale)}
                    </span>{' '}
                    فعالیت
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-amber-warm-500"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((selectedComputed.teamCompletedActivities / Math.max(1, selectedComputed.teamGoal)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}

            {/* Winners / Top Performers */}
            {selectedComputed.campaign.baseTopPerformers.length > 0 ? (
              <div className="mt-5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-ink-primary">
                  <Award className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
                  <span>برگزیدگان و عملکردهای برتر (داده نمایشی)</span>
                </div>
                <div className="mt-2 space-y-2">
                  {selectedComputed.campaign.baseTopPerformers.map((winner) => (
                    <div
                      key={`${winner.rank}-${winner.name}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-hairline bg-surface-subtle/40 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-warm-100 text-[11px] font-extrabold text-amber-warm-700 tabular-nums">
                          {formatNumber(winner.rank, numeralLocale)}
                        </span>
                        <div>
                          <div className="font-bold text-ink-primary">{winner.name}</div>
                          <div className="text-[10px] text-ink-muted">
                            {winner.achievementTitle}
                            {winner.departmentLabel ? ` · ${winner.departmentLabel}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="text-left tabular-nums">
                        <div className="font-extrabold text-ink-primary">
                          {formatNumber(winner.score, numeralLocale)} امتیاز
                        </div>
                        <div className="text-[10px] text-success-700">
                          {formatNumber(winner.accuracyPercent, numeralLocale)}٪ دقت
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {selectedComputed.campaign.reward.certificateTitle ? (
              <div className="mt-4 rounded-2xl border border-amber-warm-100 bg-amber-warm-50/70 p-3 text-xs text-amber-warm-700">
                <strong>گواهی دیجیتال پایان کمپین:</strong> {selectedComputed.campaign.reward.certificateTitle} (گواهی آموزشی نمایشی داخل برنامه)
              </div>
            ) : null}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedCampaignId(null)}
                className="min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-extrabold text-white"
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
