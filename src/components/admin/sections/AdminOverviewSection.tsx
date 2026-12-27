import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileEdit,
  HelpCircle,
  Package,
  Plus,
  Settings,
} from 'lucide-react';
import type {
  AdminTabId,
  ContentStoreState,
  NumeralLocale,
  UserRole,
} from '../../../types/domain';
import {
  ACTIVITY_ACTION_LABELS,
  ACTIVITY_ENTITY_LABELS,
  canManageSettings,
  computeAdminKpis,
} from '../../../utils/adminLogic';
import { formatNumber } from '../../../utils/formatters';

interface AdminOverviewSectionProps {
  store: ContentStoreState;
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  onSelectTab: (tab: AdminTabId) => void;
  onOpenNewProduct: () => void;
  onOpenNewQuestion: () => void;
  onOpenNewLearning: () => void;
  onToggleSourceRequirement: (value: boolean) => void;
}

export function AdminOverviewSection({
  store,
  activeRole,
  numeralLocale,
  onSelectTab,
  onOpenNewProduct,
  onOpenNewQuestion,
  onOpenNewLearning,
  onToggleSourceRequirement,
}: AdminOverviewSectionProps) {
  const kpis = computeAdminKpis(store);
  const isAdmin = canManageSettings(activeRole);

  const metricCards = [
    {
      label: 'کل محصولات',
      value: kpis.totalProducts,
      sub: `${formatNumber(kpis.draftProducts, numeralLocale)} پیش‌نویس`,
      icon: Package,
      tone: 'bg-surface-subtle text-ink-primary',
      tab: 'products' as AdminTabId,
    },
    {
      label: 'محصولات منتشرشده',
      value: kpis.publishedProducts,
      sub: 'قابل نمایش برای کارمندان',
      icon: CheckCircle2,
      tone: 'bg-success-50 text-success-600',
      tab: 'products' as AdminTabId,
    },
    {
      label: 'پیش‌نویس محصولات',
      value: kpis.draftProducts,
      sub: 'منتظر تکمیل یا ارسال',
      icon: FileEdit,
      tone: 'bg-surface-subtle text-ink-secondary',
      tab: 'products' as AdminTabId,
    },
    {
      label: 'در انتظار تأیید',
      value: kpis.totalPendingQueue,
      sub: `${formatNumber(kpis.pendingProducts, numeralLocale)} محصول، ${formatNumber(
        kpis.totalPendingQueue - kpis.pendingProducts - kpis.pendingLearning,
        numeralLocale
      )} سؤال، ${formatNumber(kpis.pendingLearning, numeralLocale)} درسنامه`,
      icon: ClipboardCheck,
      tone: 'bg-amber-warm-50 text-amber-warm-600',
      tab: 'review' as AdminTabId,
    },
    {
      label: 'کل سؤالات بانک',
      value: kpis.totalQuestions,
      sub: `${formatNumber(kpis.publishedQuestions, numeralLocale)} مجاز برای بازی`,
      icon: HelpCircle,
      tone: 'bg-crimson-50 text-crimson-600',
      tab: 'questions' as AdminTabId,
    },
    {
      label: 'سؤالات تأییدشده',
      value: kpis.approvedQuestions,
      sub: 'شامل تأییدشده و منتشرشده',
      icon: CheckCircle2,
      tone: 'bg-success-50 text-success-600',
      tab: 'questions' as AdminTabId,
    },
    {
      label: 'سؤالات نیازمند بازبینی',
      value: kpis.questionsNeedingReview,
      sub: 'در انتظار بررسی یا اصلاح',
      icon: BookOpen,
      tone: 'bg-amber-warm-50 text-amber-warm-600',
      tab: 'review' as AdminTabId,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="آمار کلیدی مدیریت محتوا">
        {metricCards.map((card, index) => {
          const Icon = card.icon;
          const isLastCard = index === metricCards.length - 1;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onSelectTab(card.tab)}
              className={`flex flex-col justify-between rounded-2xl border border-border-hairline bg-surface p-4 text-right shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)] ${
                isLastCard ? 'col-span-2 lg:col-span-2' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-muted">{card.label}</span>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${card.tone}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="tabular-nums mt-3 text-2xl font-extrabold text-ink-primary">
                {formatNumber(card.value, numeralLocale)}
              </div>
              <p className="mt-1 text-[11px] text-ink-muted">{card.sub}</p>
            </button>
          );
        })}
      </section>

      {/* Quick Actions */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-ink-primary">عملیات سریع تولید محتوا</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              محتوای جدید ابتدا به‌صورت «پیش‌نویس» ذخیره می‌شود و پس از تأیید مدیر ارشد منتشر می‌گردد.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenNewProduct}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white hover:bg-crimson-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>محصول جدید</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewQuestion}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-surface-subtle px-3.5 text-xs font-bold text-ink-primary hover:bg-[#ECE7DF] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>سؤال جدید</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewLearning}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-surface-subtle px-3.5 text-xs font-bold text-ink-primary hover:bg-[#ECE7DF] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>آموزش جدید</span>
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Activity Preview */}
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink-primary">آخرین فعالیت‌های محتوایی (نمونه)</h2>
            <button
              type="button"
              onClick={() => onSelectTab('activity')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700 whitespace-nowrap"
            >
              <span>مشاهده همه</span>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 divide-y divide-border-hairline">
            {store.activityLog.slice(0, 5).map((item) => (
              <div key={item.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink-primary">
                    {ACTIVITY_ACTION_LABELS[item.action]} · {ACTIVITY_ENTITY_LABELS[item.entityType]}: {item.entityTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    {item.actorName} · {item.note}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">{item.timestamp}</span>
              </div>
            ))}
          </div>
        </section>

        {/* System Settings Summary (Admin editable) */}
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:col-span-4">
          <div className="flex items-center gap-2">
            <Settings className="h-4.5 w-4.5 text-ink-secondary" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink-primary">قواعد کیفیت محتوا</h2>
          </div>
          <div className="mt-4 space-y-3 text-xs">
            <label className="flex items-start justify-between gap-3 rounded-2xl bg-surface-subtle p-3.5">
              <div>
                <span className="block font-bold text-ink-primary">الزام تأیید منبع سؤالات</span>
                <span className="mt-0.5 block text-[11px] leading-5 text-ink-muted">
                  ثبت سؤال جدید بدون تأیید صحت منبع مجاز نباشد.
                </span>
              </div>
              <input
                type="checkbox"
                checked={store.requireSourceVerification}
                disabled={!isAdmin}
                onChange={(e) => onToggleSourceRequirement(e.target.checked)}
                aria-label="الزام تأیید منبع سؤالات"
                className="mt-1 h-4 w-4 shrink-0 accent-crimson-600 disabled:opacity-50"
              />
            </label>

            <div className="rounded-2xl bg-surface-subtle p-3.5 text-[11px] leading-6 text-ink-secondary">
              <strong className="font-bold text-ink-primary">وضعیت محیط نمایشی:</strong>{' '}
              این تنظیمات و نقش‌ها در حافظه محلی مرورگر نگهداری می‌شوند و برای اتصال به احراز هویت واقعی و پایگاه داده آماده شده‌اند.
            </div>

            {!isAdmin ? (
              <p className="text-[11px] font-medium text-amber-warm-700">
                تغییر تنظیمات سیستمی فقط برای نقش «مدیر ارشد» فعال است.
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
