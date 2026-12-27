import { useState } from 'react';
import { Edit3, RotateCcw } from 'lucide-react';
import type {
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  Question,
  UserRole,
} from '../../../types/domain';
import { canApproveOrPublish } from '../../../utils/adminLogic';
import { formatNumber } from '../../../utils/formatters';
import { CategoryIcon } from '../../ui/NavIcon';

interface AdminCategoriesSectionProps {
  categories: ProductCategory[];
  products: Product[];
  questions: Question[];
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  onUpdateCategory: (categoryId: ProductCategoryId, titleFa: string, description: string) => void;
  onResetCmsData: () => void;
}

export function AdminCategoriesSection({
  categories,
  products,
  questions,
  activeRole,
  numeralLocale,
  onUpdateCategory,
  onResetCmsData,
}: AdminCategoriesSectionProps) {
  const [editingId, setEditingId] = useState<ProductCategoryId | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const isAdmin = canApproveOrPublish(activeRole);

  const startEdit = (cat: ProductCategory) => {
    setEditingId(cat.id);
    setTitleDraft(cat.titleFa);
    setDescDraft(cat.description);
  };

  const handleSave = (catId: ProductCategoryId) => {
    if (!titleDraft.trim()) return;
    onUpdateCategory(catId, titleDraft.trim(), descDraft.trim());
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((cat) => {
          const catProducts = products.filter((p) => p.category === cat.id);
          const publishedCount = catProducts.filter((p) => p.contentStatus === 'Published').length;
          const questionCount = questions.filter((q) => q.relatedCategory === cat.id).length;
          const isEditing = editingId === cat.id;

          return (
            <div
              key={cat.id}
              className="flex flex-col justify-between rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-subtle text-crimson-600">
                    <CategoryIcon name={cat.iconName} className="h-5 w-5" />
                  </div>
                  <button
                    type="button"
                    onClick={() => (isEditing ? setEditingId(null) : startEdit(cat))}
                    aria-label={`ویرایش دسته‌بندی ${cat.titleFa}`}
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {isEditing ? (
                  <div className="mt-3 space-y-2">
                    <input
                      type="text"
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      className="min-h-[36px] w-full rounded-lg border border-border-hairline bg-surface-subtle px-2.5 text-xs font-bold"
                    />
                    <textarea
                      rows={2}
                      value={descDraft}
                      onChange={(e) => setDescDraft(e.target.value)}
                      className="w-full rounded-lg border border-border-hairline bg-surface-subtle p-2 text-xs"
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSave(cat.id)}
                        className="min-h-[32px] flex-1 rounded-lg bg-crimson-600 text-xs font-bold text-white"
                      >
                        ذخیره
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[32px] rounded-lg bg-surface-subtle px-3 text-xs font-medium text-ink-secondary"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="mt-3 text-sm font-bold text-ink-primary">{cat.titleFa}</h3>
                    <p className="ltr-inline text-[11px] text-ink-muted">{cat.titleEn}</p>
                    <p className="mt-2 text-xs leading-5 text-ink-secondary">{cat.description}</p>
                  </>
                )}
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border-hairline pt-3 text-center text-[11px] tabular-nums">
                <div>
                  <dt className="text-ink-muted">کل</dt>
                  <dd className="font-bold text-ink-primary">{formatNumber(catProducts.length, numeralLocale)}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">منتشر</dt>
                  <dd className="font-bold text-success-700">{formatNumber(publishedCount, numeralLocale)}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">سؤال</dt>
                  <dd className="font-bold text-amber-warm-700">{formatNumber(questionCount, numeralLocale)}</dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>

      {isAdmin ? (
        <section className="flex flex-col items-start justify-between gap-3 rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-bold text-ink-primary">بازنشانی محتوای نمایشی پنل مدیریت</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              بازگرداندن محصولات، سؤالات، آموزش‌ها و گزارش فعالیت‌ها به حالت پیش‌فرض آزمایشی.
            </p>
          </div>
          {confirmReset ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetCmsData();
                  setConfirmReset(false);
                }}
                className="min-h-[38px] rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white"
              >
                تأیید بازنشانی
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[38px] rounded-xl bg-surface-subtle px-4 text-xs font-semibold text-ink-secondary"
              >
                انصراف
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border-hairline px-4 text-xs font-semibold text-ink-secondary hover:bg-surface-subtle"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>بازنشانی داده‌های نمایشی</span>
            </button>
          )}
        </section>
      ) : null}
    </div>
  );
}
