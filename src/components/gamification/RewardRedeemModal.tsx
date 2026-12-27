import { AlertCircle, Coins, X } from 'lucide-react';
import { REWARD_CATEGORY_LABELS } from '../../data/gamificationSeedData';
import type { NumeralLocale, RewardCatalogItem } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';

interface RewardRedeemModalProps {
  reward: RewardCatalogItem | null;
  currentBalance: number;
  alreadyClaimed: boolean;
  numeralLocale: NumeralLocale;
  onConfirm: (reward: RewardCatalogItem) => void;
  onClose: () => void;
}

/**
 * Accessible confirmation dialog enforcing balance, availability, and single-claim checks.
 */
export function RewardRedeemModal({
  reward,
  currentBalance,
  alreadyClaimed,
  numeralLocale,
  onConfirm,
  onClose,
}: RewardRedeemModalProps) {
  if (!reward) return null;

  const canAfford = currentBalance >= reward.costCoins;
  const blockedReason = !reward.available
    ? 'این پاداش در حال حاضر ناموجود است.'
    : reward.singleClaim && alreadyClaimed
      ? 'این پاداش یک‌بارمصرف قبلاً دریافت شده است.'
      : !canAfford
        ? 'موجودی سولی‌کوین شما برای دریافت این پاداش کافی نیست.'
        : null;

  const remainingAfter = Math.max(0, currentBalance - reward.costCoins);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F1C19]/45 p-4 backdrop-blur-[2px] sm:items-center"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="redeem-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md animate-sheet-up rounded-3xl border border-border-hairline bg-surface p-6 shadow-[0_24px_64px_-16px_rgba(31,28,25,0.28)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-amber-warm-700">
              {REWARD_CATEGORY_LABELS[reward.category]} · پاداش نمایشی
            </p>
            <h3 id="redeem-dialog-title" className="mt-1 text-lg font-extrabold text-ink-primary">
              تأیید دریافت پاداش
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره تأیید"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-surface-subtle text-ink-muted hover:text-ink-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 rounded-2xl bg-surface-subtle p-4">
          <h4 className="text-sm font-bold text-ink-primary">{reward.nameFa}</h4>
          <p className="mt-1 text-xs leading-6 text-ink-secondary">{reward.description}</p>
        </div>

        <dl className="mt-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-ink-muted">هزینه پاداش</dt>
            <dd className="tabular-nums inline-flex items-center gap-1 font-extrabold text-crimson-700">
              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
              {formatNumber(reward.costCoins, numeralLocale)} سولی‌کوین
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-ink-muted">موجودی فعلی شما</dt>
            <dd className="tabular-nums font-bold text-ink-primary">
              {formatNumber(currentBalance, numeralLocale)} سولی‌کوین
            </dd>
          </div>
          {!blockedReason ? (
            <div className="flex items-center justify-between border-t border-border-hairline pt-2.5">
              <dt className="font-semibold text-ink-primary">موجودی پس از دریافت</dt>
              <dd className="tabular-nums font-extrabold text-success-700">
                {formatNumber(remainingAfter, numeralLocale)} سولی‌کوین
              </dd>
            </div>
          ) : null}
        </dl>

        {blockedReason ? (
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-crimson-50 p-3 text-xs font-semibold text-crimson-700">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{blockedReason}</span>
          </div>
        ) : (
          <p className="mt-4 text-[11px] leading-5 text-ink-muted">
            این تراکنش صرفاً در محیط نمایشی بارگُنج ثبت می‌شود و هیچ پرداخت یا تبدیل نقدی واقعی انجام نمی‌گردد.
          </p>
        )}

        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            disabled={Boolean(blockedReason)}
            onClick={() => onConfirm(reward)}
            className="min-h-[44px] flex-1 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white transition-colors hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            تأیید و کسر سولی‌کوین
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-surface-subtle px-5 text-xs font-bold text-ink-primary hover:bg-[#ECE7DF]"
          >
            انصراف
          </button>
        </div>
      </div>
    </div>
  );
}
