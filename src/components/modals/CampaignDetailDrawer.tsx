import { BookmarkCheck, BookmarkPlus, Calendar, Trophy } from 'lucide-react';
import type { Campaign, NumeralLocale, ProductCategoryId } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { DrawerShell } from '../ui/DrawerShell';

interface CampaignDetailDrawerProps {
  campaign: Campaign | null;
  isInterested: boolean;
  numeralLocale: NumeralLocale;
  onClose: () => void;
  onToggleInterest: (campaignId: string) => void;
  onExploreCategory: (categoryId: ProductCategoryId) => void;
}

export function CampaignDetailDrawer({
  campaign,
  isInterested,
  numeralLocale,
  onClose,
  onToggleInterest,
  onExploreCategory,
}: CampaignDetailDrawerProps) {
  if (!campaign) {
    return null;
  }

  return (
    <DrawerShell
      titleId="campaign-drawer-title"
      eyebrow={campaign.statusLabel}
      title={campaign.titleFa}
      closeLabel="بستن جزئیات کمپین"
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => onToggleInterest(campaign.id)}
            className={`flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              isInterested
                ? 'bg-success-50 text-success-700 hover:bg-success-100'
                : 'bg-crimson-600 text-white hover:bg-crimson-700'
            }`}
          >
            {isInterested ? (
              <>
                <BookmarkCheck className="h-4.5 w-4.5" aria-hidden="true" />
                <span>علاقه‌مندی ثبت شد</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="h-4.5 w-4.5" aria-hidden="true" />
                <span>ثبت علاقه‌مندی</span>
              </>
            )}
          </button>

          {campaign.targetCategoryId ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onExploreCategory(campaign.targetCategoryId!);
              }}
              className="flex min-h-[46px] items-center justify-center rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle whitespace-nowrap"
            >
              مطالعه محصولات مرتبط
            </button>
          ) : null}
        </div>
      }
    >
      {campaign.imageUrl ? (
        <div className="mb-5 overflow-hidden rounded-2xl bg-surface-subtle aspect-[16/9]">
          <img
            src={campaign.imageUrl}
            alt={campaign.titleFa}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{campaign.timeframeLabel}</span>
        </span>
      </div>

      <p className="mt-3 text-sm leading-7 text-ink-secondary">{campaign.description}</p>

      <div className="mt-5 flex items-start gap-3 rounded-2xl bg-amber-warm-50 p-4 text-sm text-amber-warm-700">
        <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-amber-warm-600" aria-hidden="true" />
        <div>
          <div className="font-bold">پاداش پیش‌بینی‌شده</div>
          <p className="mt-0.5 text-xs leading-6 text-ink-primary">{campaign.rewardSummary}</p>
        </div>
      </div>

      <section className="mt-6">
        <h3 className="text-sm font-bold text-ink-primary">مراحل مسیر یادگیری</h3>
        <ol className="mt-3 space-y-2.5">
          {campaign.milestones.map((step, index) => (
            <li
              key={step}
              className="flex items-center gap-3 rounded-xl bg-surface-subtle px-3.5 py-2.5 text-sm text-ink-primary"
            >
              <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-bold text-crimson-700">
                {formatNumber(index + 1, numeralLocale)}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-6">
        <h3 className="text-sm font-bold text-ink-primary">شرایط مشارکت در نسخه نمایشی</h3>
        <ul className="mt-2.5 space-y-2">
          {campaign.participationRules.map((rule) => (
            <li key={rule} className="flex items-start gap-2.5 text-sm leading-6 text-ink-secondary">
              <span
                aria-hidden="true"
                className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-crimson-600"
              />
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </section>
    </DrawerShell>
  );
}
