import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Coins, SlidersHorizontal } from 'lucide-react';
import type { NumeralLocale, SoliCoinTransaction, TransactionType } from '../../types/domain';
import { formatDateAdded, formatNumber } from '../../utils/formatters';
import { computeWalletSummary } from '../../utils/gamificationEngine';

interface WalletLedgerSectionProps {
  transactions: SoliCoinTransaction[];
  numeralLocale: NumeralLocale;
}

const TYPE_META: Record<
  TransactionType,
  { labelFa: string; bgClass: string; textClass: string }
> = {
  earned: {
    labelFa: 'دریافتی',
    bgClass: 'bg-success-50',
    textClass: 'text-success-700',
  },
  spent: {
    labelFa: 'خرج‌شده',
    bgClass: 'bg-crimson-50',
    textClass: 'text-crimson-700',
  },
  adjustment: {
    labelFa: 'اصلاحیه',
    bgClass: 'bg-amber-warm-50',
    textClass: 'text-amber-warm-700',
  },
};

export function WalletLedgerSection({
  transactions,
  numeralLocale,
}: WalletLedgerSectionProps) {
  const [filterType, setFilterType] = useState<TransactionType | 'all'>('all');
  const summary = computeWalletSummary(transactions);

  const filtered =
    filterType === 'all'
      ? transactions
      : transactions.filter((t) => t.type === filterType);

  return (
    <div className="space-y-5">
      {/* Wallet KPI Cards */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-3xl border border-amber-warm-100 bg-amber-warm-50/70 p-4 shadow-[var(--shadow-card)] sm:p-5">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-amber-warm-700">
            <Coins className="h-4 w-4" aria-hidden="true" />
            <span>موجودی فعلی</span>
          </dt>
          <dd className="tabular-nums mt-2 text-2xl font-extrabold text-amber-warm-700">
            {formatNumber(summary.currentBalance, numeralLocale)}
          </dd>
          <p className="mt-0.5 text-[11px] text-amber-warm-700/80">سولی‌کوین قابل استفاده</p>
        </div>

        <div className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-success-700">
            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
            <span>مجموع دریافتی</span>
          </dt>
          <dd className="tabular-nums mt-2 text-2xl font-extrabold text-success-700">
            {formatNumber(summary.totalEarned, numeralLocale)}
          </dd>
          <p className="mt-0.5 text-[11px] text-ink-muted">از فعالیت‌های واقعی</p>
        </div>

        <div className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-crimson-700">
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            <span>مجموع خرج‌شده</span>
          </dt>
          <dd className="tabular-nums mt-2 text-2xl font-extrabold text-crimson-700">
            {formatNumber(summary.totalSpent, numeralLocale)}
          </dd>
          <p className="mt-0.5 text-[11px] text-ink-muted">در مرکز پاداش‌ها</p>
        </div>

        <div className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>اصلاحات و موجودی اولیه</span>
          </dt>
          <dd dir="ltr" className="tabular-nums mt-2 inline-block text-2xl font-extrabold text-ink-primary">
            {summary.totalAdjustmentsNet >= 0 ? '+' : '−'}
            {formatNumber(Math.abs(summary.totalAdjustmentsNet), numeralLocale)}
          </dd>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {formatNumber(summary.transactionCount, numeralLocale)} تراکنش ثبت‌شده
          </p>
        </div>
      </dl>

      {/* Auditable Transaction Ledger */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-extrabold text-ink-primary">دفترکل تراکنش‌های سولی‌کوین</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              هیچ تغییری بدون ثبت تراکنش یکتا و جلوگیری از پاداش تکراری روی موجودی اعمال نمی‌شود.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="فیلتر نوع تراکنش">
            {(
              [
                { id: 'all', label: 'همه' },
                { id: 'earned', label: 'دریافتی' },
                { id: 'spent', label: 'خرج‌شده' },
                { id: 'adjustment', label: 'اصلاحیه' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={filterType === opt.id}
                onClick={() => setFilterType(opt.id)}
                className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterType === opt.id
                    ? 'bg-crimson-600 text-white'
                    : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="mt-5 rounded-2xl bg-surface-subtle p-6 text-center text-xs text-ink-muted">
            تراکنشی در این فیلتر ثبت نشده است.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-right text-xs">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                  <th className="px-3 py-3 font-semibold">شناسه</th>
                  <th className="px-3 py-3 font-semibold">نوع</th>
                  <th className="px-3 py-3 font-semibold">مبلغ</th>
                  <th className="px-3 py-3 font-semibold">شرح / فعالیت مرتبط</th>
                  <th className="px-3 py-3 font-semibold">تاریخ</th>
                  <th className="px-3 py-3 font-semibold">کلید یکتا</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {filtered.map((tx) => {
                  const meta = TYPE_META[tx.type];
                  const isCredit = tx.direction === 'credit';
                  return (
                    <tr key={tx.id} className="hover:bg-surface-subtle/40">
                      <td className="px-3 py-3 ltr-inline font-mono text-[11px] font-semibold text-ink-secondary whitespace-nowrap">
                        {tx.id}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-bold ${meta.bgClass} ${meta.textClass}`}
                        >
                          {meta.labelFa}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-3 tabular-nums font-extrabold whitespace-nowrap ${
                          isCredit ? 'text-success-700' : 'text-crimson-700'
                        }`}
                      >
                        <span dir="ltr" className="inline-block">
                          {isCredit ? '+' : '−'}
                          {formatNumber(tx.amount, numeralLocale)}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-ink-primary">{tx.description}</div>
                        <div className="mt-0.5 text-[11px] text-ink-muted">
                          {tx.relatedActivity}
                          {tx.isDemoRecord ? ' · داده نمایشی' : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-ink-secondary tabular-nums">
                        <div>{formatDateAdded(tx.isoDate, numeralLocale)}</div>
                        <div className="text-[10px] text-ink-muted">{tx.timestamp}</div>
                      </td>
                      <td className="px-3 py-3 ltr-inline font-mono text-[10px] text-ink-muted whitespace-nowrap">
                        {tx.referenceId}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
