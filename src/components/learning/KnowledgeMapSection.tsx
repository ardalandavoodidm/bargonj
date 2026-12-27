import { useState } from 'react';
import { ArrowLeft, BookOpen, Calendar, Play } from 'lucide-react';
import type {
  NumeralLocale,
  Product,
  ProductCategoryId,
  ProductKnowledgeRecord,
} from '../../types/domain';
import { formatDateAdded, formatNumber } from '../../utils/formatters';
import {
  KNOWLEDGE_AREA_META,
  MASTERY_LEVEL_META,
  type CategoryKnowledgeMapItem,
} from '../../utils/learningEngine';
import { CategoryIcon } from '../ui/NavIcon';
import { ProgressBar } from '../ui/ProgressBar';

interface KnowledgeMapSectionProps {
  categoryMap: CategoryKnowledgeMapItem[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  playableCountByProduct: Record<string, number>;
  numeralLocale: NumeralLocale;
  onOpenProduct: (product: Product) => void;
  onPracticeProduct: (product: Product) => void;
}

export function KnowledgeMapSection({
  categoryMap,
  productKnowledge,
  playableCountByProduct,
  numeralLocale,
  onOpenProduct,
  onPracticeProduct,
}: KnowledgeMapSectionProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<ProductCategoryId>(
    categoryMap[0]?.category.id ?? 'yogurt'
  );

  const activeCategoryItem =
    categoryMap.find((c) => c.category.id === selectedCategoryId) ?? categoryMap[0];

  const legendItems: { key: keyof typeof KNOWLEDGE_AREA_META; dotClass: string }[] = [
    { key: 'strong', dotClass: 'bg-success-600' },
    { key: 'developing', dotClass: 'bg-amber-warm-500' },
    { key: 'weak', dotClass: 'bg-crimson-600' },
    { key: 'not_started', dotClass: 'bg-[#D6D0C7]' },
  ];

  return (
    <div className="space-y-6">
      {/* Color Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-subtle px-4 py-3 text-xs">
        <span className="font-bold text-ink-primary">نقشه دانش دسته‌بندی‌های محصول</span>
        <div className="flex flex-wrap items-center gap-3">
          {legendItems.map(({ key, dotClass }) => (
            <span key={key} className="inline-flex items-center gap-1.5 text-ink-secondary">
              <span className={`h-2.5 w-2.5 rounded-full ${dotClass}`} aria-hidden="true" />
              <span>{KNOWLEDGE_AREA_META[key].labelFa}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Category Tile Grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {categoryMap.map((item) => {
          const meta = KNOWLEDGE_AREA_META[item.status];
          const isSelected = activeCategoryItem?.category.id === item.category.id;
          return (
            <button
              key={item.category.id}
              type="button"
              onClick={() => setSelectedCategoryId(item.category.id)}
              aria-pressed={isSelected}
              className={`flex flex-col justify-between rounded-3xl border p-4 text-right transition-all ${
                isSelected
                  ? `${meta.borderClass} ${meta.bgClass} shadow-[var(--shadow-card-hover)] ring-1 ring-ink-primary/10`
                  : 'border-border-hairline bg-surface shadow-[var(--shadow-card)] hover:border-border-strong'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-2xl ${meta.bgClass} ${meta.textClass} ring-1 ring-black/5`}
                  >
                    <CategoryIcon name={item.category.iconName} className="h-5 w-5" />
                  </span>
                  <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${meta.bgClass} ${meta.textClass}`}>
                    {meta.labelFa}
                  </span>
                </div>

                <h3 className="mt-3 text-sm font-extrabold text-ink-primary">
                  {item.category.titleFa}
                </h3>
                <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                  {formatNumber(item.studiedProducts, numeralLocale)} از{' '}
                  {formatNumber(item.totalProducts, numeralLocale)} محصول مطالعه‌شده
                </p>
              </div>

              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-ink-muted">دقت پاسخ‌گویی</span>
                  <span className="font-bold text-ink-primary">
                    {item.questionsAnswered > 0
                      ? `${formatNumber(item.accuracyPercent, numeralLocale)}٪`
                      : '—'}
                  </span>
                </div>
                <ProgressBar
                  value={item.questionsAnswered > 0 ? item.accuracyPercent : item.coveragePercent}
                  ariaLabel={`دانش دسته‌بندی ${item.category.titleFa}`}
                  barClassName={meta.barClass}
                  heightClassName="h-2"
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Category Products Breakdown */}
      {activeCategoryItem ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-ink-primary">
                محصولات دسته‌بندی «{activeCategoryItem.category.titleFa}»
              </h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                وضعیت تسلط هر محصول بر اساس مطالعه کارت + عملکرد واقعی در سؤالات منتشرشده محاسبه می‌شود.
              </p>
            </div>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                KNOWLEDGE_AREA_META[activeCategoryItem.status].bgClass
              } ${KNOWLEDGE_AREA_META[activeCategoryItem.status].textClass}`}
            >
              {KNOWLEDGE_AREA_META[activeCategoryItem.status].labelFa}
            </span>
          </div>

          {activeCategoryItem.products.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-surface-subtle p-5 text-center text-xs text-ink-muted">
              هنوز محصول منتشرشده‌ای در این دسته‌بندی ثبت نشده است.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-border-hairline">
              {activeCategoryItem.products.map((prod) => {
                const knowledge = productKnowledge[prod.id];
                const mastery = MASTERY_LEVEL_META[knowledge?.masteryLevel ?? 'not_started'];
                const availableQuestions = playableCountByProduct[prod.id] ?? 0;

                return (
                  <div
                    key={prod.id}
                    className="flex flex-col justify-between gap-4 py-4 first:pt-2 last:pb-1 lg:flex-row lg:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-ink-primary">{prod.name}</h4>
                        <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${mastery.bgClass} ${mastery.textClass}`}>
                          {mastery.labelFa}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted tabular-nums">
                        <span>{knowledge?.studied ? 'مطالعه شده' : 'مطالعه‌نشده'}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {formatNumber(knowledge?.correctAnswers ?? 0, numeralLocale)} درست از{' '}
                          {formatNumber(knowledge?.questionsAnswered ?? 0, numeralLocale)} سؤال
                          {knowledge && knowledge.questionsAnswered > 0
                            ? ` (${formatNumber(knowledge.accuracyPercent, numeralLocale)}٪)`
                            : ''}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {formatNumber(knowledge?.attempts ?? 0, numeralLocale)} تلاش بازی
                        </span>
                        {knowledge?.lastStudyDate ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" aria-hidden="true" />
                              مطالعه: {formatDateAdded(knowledge.lastStudyDate, numeralLocale)}
                            </span>
                          </>
                        ) : null}
                        {knowledge?.lastReviewDate ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              آخرین مرور: {formatDateAdded(knowledge.lastReviewDate, numeralLocale)}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(prod)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-surface-subtle px-3.5 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>مطالعه</span>
                        <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                      </button>

                      {availableQuestions > 0 ? (
                        <button
                          type="button"
                          onClick={() => onPracticeProduct(prod)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white hover:bg-crimson-700"
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>تمرین ({formatNumber(availableQuestions, numeralLocale)})</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
