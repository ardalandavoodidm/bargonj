import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Play,
  Target,
} from 'lucide-react';
import type {
  LearningMaterial,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductKnowledgeRecord,
} from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import {
  MASTERY_LEVEL_META,
  type LearningPathProgress,
} from '../../utils/learningEngine';
import { ProgressBar } from '../ui/ProgressBar';

interface LearningPathsSectionProps {
  pathProgressList: LearningPathProgress[];
  products: Product[];
  categories: ProductCategory[];
  learningMaterials: LearningMaterial[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  initialExpandedPathId?: string | null;
  numeralLocale: NumeralLocale;
  onOpenProduct: (product: Product) => void;
  onStartPathQuiz: (pathProgress: LearningPathProgress) => void;
}

export function LearningPathsSection({
  pathProgressList,
  products,
  categories,
  learningMaterials,
  productKnowledge,
  initialExpandedPathId = null,
  numeralLocale,
  onOpenProduct,
  onStartPathQuiz,
}: LearningPathsSectionProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    initialExpandedPathId ?? pathProgressList[0]?.path.id ?? null
  );

  const productById = new Map(products.map((p) => [p.id, p]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const materialById = new Map(learningMaterials.map((m) => [m.id, m]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-subtle px-4 py-3 text-xs text-ink-secondary">
        <span className="inline-flex items-center gap-2 font-semibold text-ink-primary">
          <Layers className="h-4 w-4 text-crimson-600" aria-hidden="true" />
          <span>مسیرهای یادگیری ساختارمند (داده‌های نمایشی)</span>
        </span>
        <span>ساختار آماده برای مدیریت و تعریف مسیرهای جدید در پنل مدیریت آینده</span>
      </div>

      <div className="space-y-4">
        {pathProgressList.map((lp) => {
          const isOpen = expandedId === lp.path.id;
          const statusMeta =
            lp.status === 'completed'
              ? { label: 'تکمیل شده', className: 'bg-success-50 text-success-700' }
              : lp.status === 'in_progress'
                ? { label: 'در حال انجام', className: 'bg-amber-warm-50 text-amber-warm-700' }
                : { label: 'شروع‌نشده', className: 'bg-surface-subtle text-ink-muted' };

          const pathProducts = lp.path.productIds
            .map((id) => productById.get(id))
            .filter((p): p is Product => Boolean(p));

          const pathMaterials = lp.path.learningMaterialIds
            .map((id) => materialById.get(id))
            .filter((m): m is LearningMaterial => Boolean(m));

          return (
            <article
              key={lp.path.id}
              className="overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]"
            >
              {/* Summary Header */}
              <div className="p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-lg px-2.5 py-0.5 font-bold ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-ink-muted tabular-nums">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatNumber(lp.path.estimatedMinutes, numeralLocale)} دقیقه
                      </span>
                      <span className="text-ink-muted">· نسخه نمایشی</span>
                    </div>

                    <h3 className="mt-2.5 text-lg font-extrabold text-ink-primary">
                      {lp.path.titleFa}
                    </h3>
                    <p className="mt-1 text-xs leading-6 text-ink-secondary">{lp.path.description}</p>
                  </div>

                  <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                    <span className="tabular-nums text-2xl font-extrabold text-crimson-700">
                      {formatNumber(lp.completionPercent, numeralLocale)}٪
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {formatNumber(lp.studiedProducts, numeralLocale)} از{' '}
                      {formatNumber(lp.totalProducts, numeralLocale)} محصول مطالعه‌شده
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  <ProgressBar
                    value={lp.completionPercent}
                    ariaLabel={`پیشرفت مسیر ${lp.path.titleFa}`}
                    barClassName={lp.status === 'completed' ? 'bg-success-600' : 'bg-crimson-600'}
                    heightClassName="h-2.5"
                    minVisiblePercent={3}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                    <span>
                      دسته‌ها:{' '}
                      <strong className="font-semibold text-ink-primary">
                        {lp.path.categoryIds
                          .map((cid) => categoryById.get(cid)?.titleFa ?? cid)
                          .join('، ')}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      ارزیابی:{' '}
                      {lp.assessmentPassed ? (
                        <strong className="text-success-700">
                          قبول ({formatNumber(lp.pathAccuracyPercent, numeralLocale)}٪)
                        </strong>
                      ) : lp.answeredInPathCount > 0 ? (
                        <strong className="text-amber-warm-700">
                          {formatNumber(lp.pathAccuracyPercent, numeralLocale)}٪ (حداقل{' '}
                          {formatNumber(lp.path.minAssessmentAccuracy, numeralLocale)}٪)
                        </strong>
                      ) : (
                        <strong>
                          {formatNumber(lp.publishedQuestionsCount, numeralLocale)} سؤال منتشرشده
                        </strong>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : lp.path.id)}
                      aria-expanded={isOpen}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-surface-subtle px-3.5 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                    >
                      <span>{isOpen ? 'بستن جزئیات' : 'جزئیات مسیر'}</span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={lp.publishedQuestionsCount === 0}
                      onClick={() => onStartPathQuiz(lp)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>آزمون مسیر</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Expanded Details */}
              {isOpen ? (
                <div className="space-y-5 border-t border-border-hairline bg-surface-subtle/60 p-5 sm:p-6">
                  {/* Objectives */}
                  <div>
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                      <Target className="h-4 w-4 text-crimson-600" aria-hidden="true" />
                      <span>اهداف یادگیری</span>
                    </h4>
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-6 text-ink-secondary">
                      {lp.path.objectives.map((obj) => (
                        <li key={obj} className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-1 h-3.5 w-3.5 shrink-0 text-success-600"
                            aria-hidden="true"
                          />
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Products inside Path */}
                  <div>
                    <h4 className="text-xs font-bold text-ink-primary">محصولات منتخب این مسیر</h4>
                    <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {pathProducts.map((prod) => {
                        const knowledge = productKnowledge[prod.id];
                        const levelMeta =
                          MASTERY_LEVEL_META[knowledge?.masteryLevel ?? 'not_started'];
                        return (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() => onOpenProduct(prod)}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-border-hairline bg-surface p-3.5 text-right transition-colors hover:border-crimson-600/50"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-ink-primary">
                                {prod.name}
                              </p>
                              <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                                {knowledge?.studied ? 'مطالعه شده' : 'مطالعه‌نشده'}
                                {knowledge && knowledge.questionsAnswered > 0
                                  ? ` · ${formatNumber(knowledge.accuracyPercent, numeralLocale)}٪ دقت`
                                  : ''}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold ${levelMeta.bgClass} ${levelMeta.textClass}`}
                            >
                              {levelMeta.labelFa}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Linked Published Learning Materials */}
                  {pathMaterials.length > 0 ? (
                    <div>
                      <h4 className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                        <BookOpen className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
                        <span>درسنامه‌های مرتبط (منتشرشده)</span>
                      </h4>
                      <div className="mt-2.5 space-y-2">
                        {pathMaterials.map((mat) => {
                          const linkedProd = productById.get(mat.relatedProductId);
                          return (
                            <div
                              key={mat.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-hairline bg-surface p-3.5 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-ink-primary">{mat.title}</p>
                                <p className="mt-0.5 text-[11px] text-ink-muted">
                                  {mat.shortDescription}
                                </p>
                              </div>
                              {linkedProd ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenProduct(linkedProd)}
                                  className="inline-flex shrink-0 items-center gap-1 font-bold text-crimson-600 hover:underline"
                                >
                                  <span>مطالعه در صفحه محصول</span>
                                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
