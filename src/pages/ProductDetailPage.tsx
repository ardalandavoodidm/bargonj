import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Info,
  Package,
  PlayCircle,
  ThermometerSnowflake,
} from 'lucide-react';
import type {
  LearningMaterial,
  NavSectionId,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  ProductKnowledgeRecord,
} from '../types/domain';
import {
  formatDateAdded,
  formatNumber,
  getContentStatusMeta,
  resolveRelatedProducts,
} from '../utils/formatters';
import { MASTERY_LEVEL_META } from '../utils/learningEngine';
import { ProductCard } from '../components/products/ProductCard';
import { ProductVisual } from '../components/ui/ProductVisual';

interface ProductDetailPageProps {
  product: Product | null;
  allProducts: Product[];
  categories: ProductCategory[];
  reviewedIds: string[];
  cmsLearningMaterials?: LearningMaterial[];
  numeralLocale: NumeralLocale;
  backLabel: string;
  onBack: () => void;
  onSelectCategory: (categoryId: ProductCategoryId) => void;
  onOpenProduct: (product: Product) => void;
  onToggleReviewed: (product: Product) => void;
  onNavigateSection: (section: NavSectionId) => void;
  onOpenDailyChallenge: () => void;
  knowledgeRecord?: ProductKnowledgeRecord;
  publishedQuestionsCount?: number;
  onPracticeProduct?: (product: Product) => void;
}

/**
 * Dedicated mobile-first Product Detail Page for Phase 2 & Phase 3.
 */
export function ProductDetailPage({
  product,
  allProducts,
  categories,
  reviewedIds,
  cmsLearningMaterials = [],
  numeralLocale,
  backLabel,
  onBack,
  onSelectCategory,
  onOpenProduct,
  onToggleReviewed,
  onNavigateSection,
  onOpenDailyChallenge,
  knowledgeRecord,
  publishedQuestionsCount = 0,
  onPracticeProduct,
}: ProductDetailPageProps) {
  if (!product) {
    return (
      <section className="flex flex-col items-center justify-center rounded-3xl border border-border-hairline bg-surface px-6 py-16 text-center shadow-[var(--shadow-card)]">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-subtle text-ink-muted">
          <Package className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-ink-primary">محصول مورد نظر پیدا نشد</h2>
        <p className="mt-1.5 max-w-sm text-sm leading-6 text-ink-muted">
          ممکن است نشانی این صفحه تغییر کرده باشد. به کتابخانه محصولات بازگردید.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-crimson-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-crimson-700"
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>بازگشت به محصولات</span>
        </button>
      </section>
    );
  }

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const category = categoryById.get(product.category);
  const reviewedSet = new Set(reviewedIds);
  const isReviewed = reviewedSet.has(product.id);
  const statusMeta = getContentStatusMeta(product.contentStatus);
  const relatedItems = resolveRelatedProducts(product, allProducts);

  return (
    <div className="space-y-6">
      {/* Top Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-surface px-3.5 py-2 text-xs font-semibold text-ink-primary shadow-[var(--shadow-card)] transition-colors hover:bg-surface-subtle"
        >
          <ArrowRight className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
          {category ? (
            <button
              type="button"
              onClick={() => onSelectCategory(category.id)}
              className="font-semibold text-crimson-600 hover:underline"
            >
              {category.titleFa}
            </button>
          ) : null}
          <span aria-hidden="true">/</span>
          <span className="ltr-inline">{product.skuCode}</span>
        </div>
      </div>

      {/* Hero Product Overview */}
      <section className="overflow-hidden rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:p-7">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <div className="relative">
              <ProductVisual
                product={product}
                aspectClassName="aspect-[4/3]"
                className="rounded-2xl"
              />
              {product.isNew ? (
                <span className="absolute top-3 right-3 rounded-lg bg-amber-warm-600 px-2.5 py-1 text-xs font-bold text-white shadow-xs">
                  محصول جدید
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex h-full flex-col justify-between lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-2">
                  <span className="font-semibold text-ink-secondary">{product.brandFa}</span>
                  <span aria-hidden="true">·</span>
                  <span className="ltr-inline">{product.brandEn}</span>
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>افزوده‌شده: {formatDateAdded(product.dateAdded, numeralLocale)}</span>
                </span>
              </div>

              <h2 className="mt-2.5 text-2xl font-extrabold leading-snug text-ink-primary sm:text-[26px]">
                {product.name}
              </h2>
              <p className="ltr-inline mt-1 text-sm font-medium text-ink-muted">{product.nameEn}</p>

              <p className="mt-4 text-sm leading-7 text-ink-secondary">{product.shortDescription}</p>

              {/* Content Status Transparency Banner */}
              <div className={`mt-5 flex items-start gap-2.5 rounded-2xl p-3.5 text-xs ${statusMeta.bgClass}`}>
                <Info className={`mt-0.5 h-4 w-4 shrink-0 ${statusMeta.textClass}`} aria-hidden="true" />
                <div>
                  <span className={`font-bold ${statusMeta.textClass}`}>
                    وضعیت محتوا: {statusMeta.labelFa}
                  </span>
                  <p className="mt-0.5 leading-5 text-ink-secondary">{statusMeta.description}</p>
                </div>
              </div>

              {/* Phase 5 Product Knowledge & Mastery Summary */}
              {knowledgeRecord ? (() => {
                const mastery = MASTERY_LEVEL_META[knowledgeRecord.masteryLevel];
                return (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-hairline bg-surface-subtle p-3.5 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-ink-primary">سطح تسلط شما:</span>
                        <span className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${mastery.bgClass} ${mastery.textClass}`}>
                          {mastery.labelFa}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {formatNumber(knowledgeRecord.correctAnswers, numeralLocale)} درست از{' '}
                        {formatNumber(knowledgeRecord.questionsAnswered, numeralLocale)} سؤال
                        {knowledgeRecord.questionsAnswered > 0
                          ? ` (${formatNumber(knowledgeRecord.accuracyPercent, numeralLocale)}٪)`
                          : ''}{' '}
                        · {formatNumber(knowledgeRecord.attempts, numeralLocale)} تلاش بازی
                        {knowledgeRecord.lastReviewDate
                          ? ` · آخرین مرور: ${formatDateAdded(knowledgeRecord.lastReviewDate, numeralLocale)}`
                          : ''}
                      </p>
                    </div>

                    {publishedQuestionsCount > 0 && onPracticeProduct ? (
                      <button
                        type="button"
                        onClick={() => onPracticeProduct(product)}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white hover:bg-crimson-700"
                      >
                        <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>تمرین ({formatNumber(publishedQuestionsCount, numeralLocale)} سؤال)</span>
                      </button>
                    ) : null}
                  </div>
                );
              })() : null}

              {/* Compact Quick Specifications */}
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border-hairline pt-4 sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] text-ink-muted">دسته‌بندی</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink-primary">
                    {category?.titleFa ?? 'سایر محصولات'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-muted">زمان مطالعه</dt>
                  <dd className="tabular-nums mt-1 inline-flex items-center gap-1 text-sm font-semibold text-ink-primary">
                    <Clock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                    {formatNumber(product.estimatedReadMinutes, numeralLocale)} دقیقه
                  </dd>
                </div>
                {product.servingSize ? (
                  <div>
                    <dt className="text-[11px] text-ink-muted">وزن / حجم نمایشی</dt>
                    <dd className="mt-1 text-sm font-semibold text-ink-primary">
                      {product.servingSize}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>

            {/* Primary Review Action */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-warm-700 tabular-nums">
                <Coins className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
                {isReviewed
                  ? 'پاداش مرور این محصول ثبت شده است'
                  : `${formatNumber(product.rewardCoins, numeralLocale)} سولی‌کوین نمایشی با ثبت مرور`}
              </span>

              <button
                type="button"
                onClick={() => onToggleReviewed(product)}
                className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-colors sm:w-auto ${
                  isReviewed
                    ? 'bg-success-50 text-success-700 hover:bg-success-100'
                    : 'bg-crimson-600 text-white hover:bg-crimson-700'
                }`}
              >
                <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                <span>{isReviewed ? 'مرور شده (لغو وضعیت)' : 'ثبت اتمام مرور محصول'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Detail Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Right Column: Description, Features & Selling Tips */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-bold text-ink-primary">توضیحات محصول</h3>
            <p className="mt-3 text-sm leading-8 text-ink-secondary">{product.description}</p>

            <h4 className="mt-6 text-sm font-bold text-ink-primary">ویژگی‌های کلیدی</h4>
            <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {product.features.map((feature) => (
                <li
                  key={feature}
                  className="flex items-center gap-2.5 rounded-xl bg-surface-subtle px-3.5 py-2.5 text-sm font-medium text-ink-primary"
                >
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-crimson-600" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-bold text-ink-primary">نکات معرفی و فروش</h3>
            <ul className="mt-3 space-y-3">
              {product.sellingPoints.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm leading-7 text-ink-secondary">
                  <span aria-hidden="true" className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-warm-600" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Left Column: Ingredients, Nutrition, Storage */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-bold text-ink-primary">ترکیبات و ارزش تغذیه‌ای</h3>

            <div className="mt-4">
              <h4 className="text-xs font-bold text-ink-muted">ترکیبات اصلی (نمونه نمایشی)</h4>
              {product.ingredients && product.ingredients.length > 0 ? (
                <ul className="mt-2.5 flex flex-wrap gap-2">
                  {product.ingredients.map((item) => (
                    <li
                      key={item}
                      className="rounded-xl bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink-secondary"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 rounded-xl bg-surface-subtle p-3.5 text-xs leading-6 text-ink-muted">
                  فهرست ترکیبات این محصول هنوز ثبت نشده است و پس از تأیید رسمی واحد مربوطه تکمیل خواهد شد.
                </p>
              )}
            </div>

            <div className="mt-6 border-t border-border-hairline pt-4">
              <h4 className="text-xs font-bold text-ink-muted">اطلاعات تغذیه‌ای (نمایشی)</h4>
              {product.nutritionalInformation && product.nutritionalInformation.length > 0 ? (
                <dl className="mt-3 divide-y divide-border-hairline">
                  {product.nutritionalInformation.map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <dt className="text-ink-secondary">
                        <span>{row.label}</span>
                        {row.note ? (
                          <span className="mr-1.5 text-[11px] text-ink-muted">({row.note})</span>
                        ) : null}
                      </dt>
                      <dd className="tabular-nums font-bold text-ink-primary">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-2 rounded-xl bg-surface-subtle p-3.5 text-xs leading-6 text-ink-muted">
                  جدول اطلاعات تغذیه‌ای این محصول در حال حاضر موجود نیست.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="flex items-center gap-2">
              <ThermometerSnowflake className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
              <h3 className="text-base font-bold text-ink-primary">شرایط نگهداری</h3>
            </div>
            <p className="mt-3 text-sm leading-7 text-ink-secondary">
              {product.storageConditions ??
                'شرایط نگهداری دقیق این محصول در نسخه نمایشی ثبت نشده است.'}
            </p>
            {product.shelfLife ? (
              <p className="mt-2.5 text-xs text-ink-muted">
                ماندگاری تقریبی (نمایشی): {product.shelfLife}
              </p>
            ) : null}
          </section>
        </div>
      </div>

      {/* Related Learning Materials */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5 text-amber-warm-600" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink-primary">محتوای آموزشی مرتبط</h3>
          </div>
          {cmsLearningMaterials.length > 0 ? (
            <span className="rounded-lg bg-success-50 px-2.5 py-1 text-[11px] font-semibold text-success-700 tabular-nums">
              {formatNumber(cmsLearningMaterials.length, numeralLocale)} درسنامه منتشرشده
            </span>
          ) : null}
        </div>

        {/* CMS-published learning materials */}
        {cmsLearningMaterials.length > 0 ? (
          <div
            className={`mt-4 grid grid-cols-1 gap-4 ${
              cmsLearningMaterials.length > 1 ? 'md:grid-cols-2' : ''
            }`}
          >
            {cmsLearningMaterials.map((lesson) => (
              <article
                key={lesson.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#DCE8E0] bg-[#F8FBF9] p-4 sm:p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted">
                    <span className="font-bold text-success-700">درسنامه منتشرشده</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatNumber(lesson.estimatedReadMinutes, numeralLocale)} دقیقه مطالعه
                    </span>
                    {lesson.isDemoContent ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>محتوای نمایشی</span>
                      </>
                    ) : null}
                  </div>

                  <h4 className="mt-2 text-base font-bold text-ink-primary">{lesson.title}</h4>
                  <p className="mt-1.5 text-xs font-medium leading-6 text-ink-secondary">
                    {lesson.shortDescription}
                  </p>

                  {lesson.mediaType === 'image' && lesson.mediaUrl ? (
                    <img
                      src={lesson.mediaUrl}
                      alt={lesson.title}
                      className="mt-3 h-40 w-full rounded-xl object-cover ring-1 ring-border-hairline"
                    />
                  ) : null}

                  {lesson.mediaType === 'video' ? (
                    <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-dashed border-[#C7D9CE] bg-surface px-3.5 py-2.5 text-xs text-ink-secondary">
                      <PlayCircle className="h-4.5 w-4.5 shrink-0 text-amber-warm-600" aria-hidden="true" />
                      <span>
                        جایگاه ویدیوی آموزشی
                        {lesson.mediaUrl ? (
                          <span className="ltr-inline mr-1.5 text-[11px] text-ink-muted">
                            ({lesson.mediaUrl})
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ) : null}

                  <p className="mt-3 text-sm leading-7 text-ink-primary">{lesson.mainContent}</p>

                  {lesson.learningObjectives.length > 0 ? (
                    <div className="mt-3.5 border-t border-[#DCE8E0] pt-3">
                      <p className="text-[11px] font-bold text-ink-muted">اهداف آموزشی:</p>
                      <ul className="mt-1.5 space-y-1">
                        {lesson.learningObjectives.map((obj) => (
                          <li key={obj} className="flex items-start gap-2 text-xs leading-6 text-ink-secondary">
                            <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-success-600" />
                            <span>{obj}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : null}

        {/* Existing Phase 2 static related learning references */}
        {product.relatedLearningMaterials.length > 0 ? (
          <div
            className={`${cmsLearningMaterials.length > 0 ? 'mt-5 border-t border-border-hairline pt-4' : 'mt-4'} grid grid-cols-1 gap-4 ${
              product.relatedLearningMaterials.length > 1 ? 'md:grid-cols-2' : ''
            }`}
          >
            {product.relatedLearningMaterials.map((item) => {
              const hasAction = Boolean(item.targetSection);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl bg-surface-subtle p-4"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-ink-muted">
                      <span>{item.typeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatNumber(item.durationMinutes, numeralLocale)} دقیقه
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-sm font-bold text-ink-primary">{item.title}</h4>
                    <p className="mt-1 text-xs leading-6 text-ink-secondary">{item.summary}</p>
                  </div>

                  {hasAction ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (item.targetSection === 'home' && product.id === 'prod-milk-lactosefree') {
                          onOpenDailyChallenge();
                          return;
                        }
                        if (item.targetSection) {
                          onNavigateSection(item.targetSection);
                        }
                      }}
                      className="mt-3.5 inline-flex items-center gap-1.5 self-start text-xs font-bold text-crimson-600 hover:text-crimson-700"
                    >
                      <span>
                        {item.targetSection === 'games'
                          ? 'مشاهده در بخش بازی‌ها'
                          : item.targetSection === 'home'
                            ? 'باز کردن چالش روزانه'
                            : 'مشاهده بخش مرتبط'}
                      </span>
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Related Products */}
      {relatedItems.length > 0 ? (
        <section>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-ink-primary">محصولات مرتبط</h3>
            <button
              type="button"
              onClick={onBack}
              className="text-xs font-semibold text-crimson-600 hover:text-crimson-700 whitespace-nowrap"
            >
              بازگشت به فهرست
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedItems.map((related) => (
              <ProductCard
                key={related.id}
                product={related}
                category={categoryById.get(related.category)}
                isReviewed={reviewedSet.has(related.id)}
                numeralLocale={numeralLocale}
                onSelect={onOpenProduct}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
