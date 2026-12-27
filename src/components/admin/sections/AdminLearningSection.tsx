import { useState } from 'react';
import { Archive, CheckCircle2, Clock, Edit3, Image as ImageIcon, Plus, Search, Send, Video } from 'lucide-react';
import type {
  ContentStatus,
  LearningMaterial,
  NumeralLocale,
  Product,
  UserRole,
} from '../../../types/domain';
import { canApproveOrPublish } from '../../../utils/adminLogic';
import { formatNumber } from '../../../utils/formatters';
import { StatusBadge } from '../StatusBadge';

interface AdminLearningSectionProps {
  materials: LearningMaterial[];
  products: Product[];
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  onAddMaterial: () => void;
  onEditMaterial: (material: LearningMaterial) => void;
  onStatusChange: (material: LearningMaterial, nextStatus: ContentStatus) => void;
}

export function AdminLearningSection({
  materials,
  products,
  activeRole,
  numeralLocale,
  onAddMaterial,
  onEditMaterial,
  onStatusChange,
}: AdminLearningSectionProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ContentStatus | 'all'>('all');
  const isAdmin = canApproveOrPublish(activeRole);
  const productMap = new Map(products.map((p) => [p.id, p.name]));

  const filtered = materials.filter((item) => {
    if (statusFilter !== 'all' && item.contentStatus !== statusFilter) return false;
    if (query.trim()) {
      const needle = query.trim().toLowerCase();
      return `${item.title} ${item.shortDescription} ${productMap.get(item.relatedProductId) ?? ''}`
        .toLowerCase()
        .includes(needle);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجوی عنوان آموزش یا محصول..."
                aria-label="جستجو در محتوای آموزشی"
                className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle pr-9 pl-3 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ContentStatus | 'all')}
              aria-label="فیلتر وضعیت محتوای آموزشی"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs"
            >
              <option value="all">همه وضعیت‌ها</option>
              <option value="Draft">پیش‌نویس</option>
              <option value="Pending Review">در انتظار بررسی</option>
              <option value="Approved">تأییدشده</option>
              <option value="Published">منتشرشده</option>
              <option value="Archived">بایگانی‌شده</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onAddMaterial}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>افزودن آموزش جدید</span>
          </button>
        </div>
      </section>

      {filtered.length === 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-10 text-center text-sm text-ink-muted shadow-[var(--shadow-card)]">
          محتوای آموزشی با این مشخصات پیدا نشد.
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="ltr-inline text-[11px] font-semibold text-ink-muted">{item.id}</span>
                  <StatusBadge status={item.contentStatus} needsResubmission={item.needsResubmission} compact />
                </div>
                <h3 className="mt-2 text-base font-bold text-ink-primary">{item.title}</h3>
                <p className="mt-1 text-xs leading-6 text-ink-secondary">{item.shortDescription}</p>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                  <span>محصول: {productMap.get(item.relatedProductId) ?? item.relatedProductId}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatNumber(item.estimatedReadMinutes, numeralLocale)} دقیقه
                  </span>
                  {item.mediaType === 'image' ? (
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" /> تصویر
                    </span>
                  ) : item.mediaType === 'video' ? (
                    <span className="inline-flex items-center gap-1">
                      <Video className="h-3.5 w-3.5" aria-hidden="true" /> جایگاه ویدیو
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-1.5 border-t border-border-hairline pt-3.5">
                <button
                  type="button"
                  onClick={() => onEditMaterial(item)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-surface-subtle px-2.5 text-[11px] font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ویرایش</span>
                </button>
                {item.contentStatus === 'Draft' ? (
                  <button
                    type="button"
                    onClick={() => onStatusChange(item, 'Pending Review')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-warm-50 px-2.5 text-[11px] font-bold text-amber-warm-700"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ارسال بررسی</span>
                  </button>
                ) : null}
                {isAdmin && item.contentStatus === 'Pending Review' ? (
                  <button
                    type="button"
                    onClick={() => onStatusChange(item, 'Approved')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-success-50 px-2.5 text-[11px] font-bold text-success-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>تأیید</span>
                  </button>
                ) : null}
                {isAdmin && item.contentStatus === 'Approved' ? (
                  <button
                    type="button"
                    onClick={() => onStatusChange(item, 'Published')}
                    className="inline-flex min-h-[34px] items-center rounded-lg bg-crimson-600 px-3 text-[11px] font-bold text-white"
                  >
                    انتشار
                  </button>
                ) : null}
                {(isAdmin && item.contentStatus !== 'Archived') ||
                (!isAdmin && item.contentStatus === 'Draft') ? (
                  <button
                    type="button"
                    onClick={() => onStatusChange(item, 'Archived')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-[11px] text-ink-muted hover:bg-surface-subtle"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>بایگانی</span>
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
