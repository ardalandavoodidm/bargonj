import { useState } from 'react';
import { Award, CheckCircle2, Coins, Gift, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { REWARD_CATEGORY_LABELS } from '../../data/gamificationSeedData';
import type {
  NumeralLocale,
  RewardCatalogItem,
  RewardCategoryId,
  RewardRedemptionRecord,
} from '../../types/domain';
import { formatDateAdded, formatNumber } from '../../utils/formatters';
import { RewardRedeemModal } from './RewardRedeemModal';

interface RewardsCenterSectionProps {
  catalog: RewardCatalogItem[];
  redemptions: RewardRedemptionRecord[];
  currentBalance: number;
  equippedFrameId: string | null | undefined;
  numeralLocale: NumeralLocale;
  onRedeem: (reward: RewardCatalogItem) => void;
  onEquipFrame: (rewardId: string | null) => void;
}

function RewardIcon({ name }: { name: RewardCatalogItem['iconName'] }) {
  switch (name) {
    case 'award':
      return <Award className="h-6 w-6" aria-hidden="true" />;
    case 'frame':
      return <Sparkles className="h-6 w-6" aria-hidden="true" />;
    case 'badge':
      return <ShieldCheck className="h-6 w-6" aria-hidden="true" />;
    case 'gift':
      return <Gift className="h-6 w-6" aria-hidden="true" />;
  }
}

export function RewardsCenterSection({
  catalog,
  redemptions,
  currentBalance,
  equippedFrameId,
  numeralLocale,
  onRedeem,
  onEquipFrame,
}: RewardsCenterSectionProps) {
  const [categoryFilter, setCategoryFilter] = useState<RewardCategoryId | 'all'>('all');
  const [selectedReward, setSelectedReward] = useState<RewardCatalogItem | null>(null);

  const redeemedIdSet = new Set(redemptions.map((r) => r.rewardId));
  const filteredCatalog =
    categoryFilter === 'all'
      ? catalog
      : catalog.filter((item) => item.category === categoryFilter);

  return (
    <div className="space-y-6">
      {/* Demo Transparency Banner & Filter */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-extrabold text-ink-primary">مرکز پاداش‌های نمایشی</h3>
            <p className="mt-1 max-w-2xl text-xs leading-6 text-ink-secondary">
              تمام پاداش‌های زیر صرفاً نمایشی هستند (گواهینامه دیجیتال، قاب پروفایل و آیتم مجازی). هیچ پرداخت واقعی، تبدیل نقدی یا ارسال فیزیکی در این فاز انجام نمی‌شود.
            </p>
          </div>
          <div className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-amber-warm-50 px-4 py-2.5 text-amber-warm-700">
            <Coins className="h-4.5 w-4.5 text-amber-warm-600" aria-hidden="true" />
            <div className="text-xs">
              <span className="text-amber-warm-700/80">موجودی: </span>
              <strong className="tabular-nums text-sm font-extrabold">
                {formatNumber(currentBalance, numeralLocale)} سولی‌کوین
              </strong>
            </div>
          </div>
        </div>

        <div
          className="mt-4 flex flex-wrap gap-1.5 border-t border-border-hairline pt-4"
          role="group"
          aria-label="فیلتر دسته‌بندی پاداش‌ها"
        >
          {(
            [
              { id: 'all', label: 'همه پاداش‌ها' },
              { id: 'profile_frame', label: 'قاب پروفایل' },
              { id: 'certificate', label: 'گواهینامه دیجیتال' },
              { id: 'exclusive_badge', label: 'نشان اختصاصی' },
              { id: 'virtual_item', label: 'آیتم یادگیری' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={categoryFilter === tab.id}
              onClick={() => setCategoryFilter(tab.id)}
              className={`min-h-[36px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === tab.id
                  ? 'bg-crimson-600 text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Catalog Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filteredCatalog.map((reward) => {
          const isOwned = redeemedIdSet.has(reward.id);
          const isSingleClaimed = reward.singleClaim && isOwned;
          const canAfford = currentBalance >= reward.costCoins;
          const isEquipped = equippedFrameId === reward.id;
          const disabled = !reward.available || isSingleClaimed;

          return (
            <article
              key={reward.id}
              className={`flex flex-col justify-between rounded-3xl border p-5 shadow-[var(--shadow-card)] transition-shadow ${
                !reward.available
                  ? 'border-border-hairline bg-surface-subtle/70 opacity-85'
                  : isSingleClaimed
                    ? 'border-success-100 bg-success-50/40'
                    : 'border-border-hairline bg-surface hover:shadow-[var(--shadow-card-hover)]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                      !reward.available
                        ? 'bg-[#ECE9E4] text-ink-muted'
                        : isSingleClaimed
                          ? 'bg-success-600 text-white'
                          : 'bg-crimson-50 text-crimson-600'
                    }`}
                  >
                    <RewardIcon name={reward.iconName} />
                  </div>

                  <span
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      !reward.available
                        ? 'bg-[#ECE9E4] text-ink-muted'
                        : isSingleClaimed
                          ? 'bg-success-50 text-success-700'
                          : 'bg-amber-warm-50 text-amber-warm-700'
                    }`}
                  >
                    {!reward.available
                      ? 'ناموجود'
                      : isSingleClaimed
                        ? 'دریافت‌شده'
                        : 'موجود (نمایشی)'}
                  </span>
                </div>

                <p className="mt-3 text-[11px] font-semibold text-ink-muted">
                  {REWARD_CATEGORY_LABELS[reward.category]}
                </p>
                <h4 className="mt-1 text-sm font-extrabold leading-snug text-ink-primary">
                  {reward.nameFa}
                </h4>
                <p className="mt-1.5 text-xs leading-6 text-ink-secondary">{reward.description}</p>
              </div>

              <div className="mt-5 space-y-3 border-t border-border-hairline pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted">هزینه:</span>
                  <span className="tabular-nums inline-flex items-center gap-1 font-extrabold text-amber-warm-700">
                    <Coins className="h-3.5 w-3.5 text-amber-warm-600" aria-hidden="true" />
                    {formatNumber(reward.costCoins, numeralLocale)} سولی‌کوین
                  </span>
                </div>

                {isSingleClaimed && reward.category === 'profile_frame' ? (
                  <button
                    type="button"
                    onClick={() => onEquipFrame(isEquipped ? null : reward.id)}
                    className={`inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
                      isEquipped
                        ? 'bg-success-600 text-white hover:bg-success-700'
                        : 'bg-surface-subtle text-ink-primary hover:bg-[#ECE7DF]'
                    }`}
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{isEquipped ? 'فعال روی پروفایل (برداشتن)' : 'اعمال روی پروفایل'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedReward(reward)}
                    className={`inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
                      disabled
                        ? 'cursor-not-allowed bg-[#ECE9E4] text-ink-muted'
                        : canAfford
                          ? 'bg-crimson-600 text-white hover:bg-crimson-700'
                          : 'bg-surface-subtle text-ink-secondary hover:bg-amber-warm-50 hover:text-amber-warm-700'
                    }`}
                  >
                    {!reward.available
                      ? 'ناموجود در حال حاضر'
                      : isSingleClaimed
                        ? 'قبلاً دریافت شده'
                        : canAfford
                          ? 'دریافت پاداش'
                          : 'موجودی ناکافی (مشاهده)'}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* Redemption History */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-ink-primary">تاریخچه دریافت پاداش‌ها</h3>
          <span className="tabular-nums text-xs text-ink-muted">
            {formatNumber(redemptions.length, numeralLocale)} مورد
          </span>
        </div>

        {redemptions.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface-subtle p-5 text-center text-xs text-ink-muted">
            هنوز پاداشی از مرکز پاداش‌ها دریافت نکرده‌اید.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border-hairline text-xs">
            {redemptions.map((rec) => (
              <li
                key={rec.id}
                className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-600" aria-hidden="true" />
                  <div>
                    <p className="font-bold text-ink-primary">{rec.rewardNameFa}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                      {formatDateAdded(rec.isoDate, numeralLocale)} · تراکنش:{' '}
                      <span className="ltr-inline font-mono">{rec.transactionId}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-lg bg-success-50 px-2.5 py-0.5 text-[11px] font-bold text-success-700">
                    {rec.statusLabel}
                  </span>
                  <span className="tabular-nums font-extrabold text-crimson-700">
                    −{formatNumber(rec.costCoins, numeralLocale)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <RewardRedeemModal
        reward={selectedReward}
        currentBalance={currentBalance}
        alreadyClaimed={selectedReward ? redeemedIdSet.has(selectedReward.id) : false}
        numeralLocale={numeralLocale}
        onClose={() => setSelectedReward(null)}
        onConfirm={(reward) => {
          onRedeem(reward);
          setSelectedReward(null);
        }}
      />
    </div>
  );
}
