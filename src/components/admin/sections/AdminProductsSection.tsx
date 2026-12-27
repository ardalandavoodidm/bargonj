import { useState } from 'react';
import { Archive, CheckCircle2, Edit3, Plus, Search, Send } from 'lucide-react';
import type {
  ContentStatus,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  UserRole,
} from '../../../types/domain';
import { canApproveOrPublish } from '../../../utils/adminLogic';
import { formatDateAdded, formatNumber } from '../../../utils/formatters';
import { StatusBadge } from '../StatusBadge';

interface AdminProductsSectionProps {
  products: Product[];
  categories: ProductCategory[];
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onStatusChange: (product: Product, nextStatus: ContentStatus) => void;
  onRequestReject: (product: Product) => void;
}

const STATUS_OPTIONS: Array<{ id: ContentStatus | 'all'; label: string }> = [
  { id: 'all', label: 'همه وضعیت‌ها' },
  { id: 'Draft', label: 'پیش‌نویس' },
  { id: 'Pending Review', label: 'در انتظار بررسی' },
  { id: 'Approved', label: 'تأییدشده' },
  { id: 'Published', label: 'منتشرشده' },
  { id: 'Archived', label: 'بایگانی‌شده' },
];

export function AdminProductsSection({
  products,
  categories,
  activeRole,
  numeralLocale,
  onAddProduct,
  onEditProduct,
  onStatusChange,
  onRequestReject,
}: AdminProductsSectionProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategoryId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ContentStatus | 'all'>('all');

  const isAdmin = canApproveOrPublish(activeRole);
  const categoryMap = new Map(categories.map((c) => [c.id, c.titleFa]));

  const filtered = products.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (statusFilter !== 'all' && p.contentStatus !== statusFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return `${p.name} ${p.nameEn} ${p.skuCode} ${p.brandFa}`.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجوی نام یا کد محصول..."
                aria-label="جستجوی محصولات در پنل مدیریت"
                className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle pr-9 pl-3 text-xs focus:border-crimson-600 focus:bg-surface"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ProductCategoryId | 'all')}
              aria-label="فیلتر دسته‌بندی محصول"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-medium"
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.titleFa}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ContentStatus | 'all')}
              aria-label="فیلتر وضعیت محصول"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-medium"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onAddProduct}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>افزودن محصول جدید</span>
          </button>
        </div>
      </section>

      {/* Responsive Table / Mobile Cards */}
      {filtered.length === 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-10 text-center text-sm text-ink-muted shadow-[var(--shadow-card)]">
          هیچ محصولی با این فیلتر پیدا نشد.
        </section>
      ) : (
        <section className="overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                  <th className="px-4 py-3 font-semibold">محصول</th>
                  <th className="px-3 py-3 font-semibold">دسته</th>
                  <th className="px-3 py-3 font-semibold">وضعیت</th>
                  <th className="px-3 py-3 font-semibold">نسخه / تاریخ</th>
                  <th className="px-4 py-3 font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {filtered.map((product) => (
                  <tr key={product.id} className="hover:bg-surface-subtle/40">
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-ink-primary">{product.name}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-muted">
                        <span className="ltr-inline">{product.skuCode}</span>
                        {product.isNew ? <span className="font-semibold text-amber-warm-700">· محصول جدید</span> : null}
                      </div>
                      {product.reviewComment ? (
                        <p className="mt-1 text-[11px] text-crimson-700">یادداشت: {product.reviewComment}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3.5 text-ink-secondary">{categoryMap.get(product.category) ?? 'سایر'}</td>
                    <td className="px-3 py-3.5">
                      <StatusBadge status={product.contentStatus} needsResubmission={product.needsResubmission} compact />
                    </td>
                    <td className="px-3 py-3.5 text-ink-muted tabular-nums">
                      <div>نسخه {formatNumber(product.version ?? 1, numeralLocale)}</div>
                      <div className="text-[11px]">{formatDateAdded(product.dateAdded, numeralLocale)}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditProduct(product)}
                          aria-label={`ویرایش ${product.name}`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-surface-subtle px-2.5 text-[11px] font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ویرایش</span>
                        </button>

                        {product.contentStatus === 'Draft' ? (
                          <button
                            type="button"
                            onClick={() => onStatusChange(product, 'Pending Review')}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-warm-50 px-2.5 text-[11px] font-bold text-amber-warm-700 hover:bg-amber-warm-100"
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>ارسال بررسی</span>
                          </button>
                        ) : null}

                        {isAdmin && product.contentStatus === 'Pending Review' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onStatusChange(product, 'Approved')}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-success-50 px-2.5 text-[11px] font-bold text-success-700 hover:bg-success-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>تأیید</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestReject(product)}
                              className="inline-flex min-h-[34px] items-center rounded-lg bg-crimson-50 px-2.5 text-[11px] font-bold text-crimson-700 hover:bg-crimson-100"
                            >
                              رد
                            </button>
                          </>
                        ) : null}

                        {isAdmin && product.contentStatus === 'Approved' ? (
                          <button
                            type="button"
                            onClick={() => onStatusChange(product, 'Published')}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-crimson-600 px-2.5 text-[11px] font-bold text-white hover:bg-crimson-700"
                          >
                            انتشار
                          </button>
                        ) : null}

                        {(isAdmin && product.contentStatus !== 'Archived') ||
                        (!isAdmin && product.contentStatus === 'Draft') ? (
                          <button
                            type="button"
                            onClick={() => onStatusChange(product, 'Archived')}
                            aria-label={`بایگانی ${product.name}`}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
                          >
                            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>بایگانی</span>
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-border-hairline md:hidden">
            {filtered.map((product) => (
              <div key={product.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-ink-primary">{product.name}</h3>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {categoryMap.get(product.category) ?? 'سایر'} · <span className="ltr-inline">{product.skuCode}</span>
                    </p>
                  </div>
                  <StatusBadge status={product.contentStatus} needsResubmission={product.needsResubmission} compact />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onEditProduct(product)}
                    className="min-h-[36px] flex-1 rounded-xl bg-surface-subtle px-3 text-xs font-bold text-ink-primary"
                  >
                    ویرایش
                  </button>
                  {product.contentStatus === 'Draft' ? (
                    <button
                      type="button"
                      onClick={() => onStatusChange(product, 'Pending Review')}
                      className="min-h-[36px] flex-1 rounded-xl bg-amber-warm-50 px-3 text-xs font-bold text-amber-warm-700"
                    >
                      ارسال بررسی
                    </button>
                  ) : null}
                  {isAdmin && product.contentStatus === 'Pending Review' ? (
                    <button
                      type="button"
                      onClick={() => onStatusChange(product, 'Approved')}
                      className="min-h-[36px] flex-1 rounded-xl bg-success-600 px-3 text-xs font-bold text-white"
                    >
                      تأیید
                    </button>
                  ) : null}
                  {isAdmin && product.contentStatus === 'Approved' ? (
                    <button
                      type="button"
                      onClick={() => onStatusChange(product, 'Published')}
                      className="min-h-[36px] flex-1 rounded-xl bg-crimson-600 px-3 text-xs font-bold text-white"
                    >
                      انتشار
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
