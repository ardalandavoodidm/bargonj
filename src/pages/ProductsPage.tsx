import { ArrowLeft, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import type {
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  ProductSortMode,
} from '../types/domain';
import {
  filterProducts,
  formatNumber,
  getRecentlyAddedProducts,
} from '../utils/formatters';
import { CategoryCard } from '../components/products/CategoryCard';
import { ProductCard } from '../components/products/ProductCard';

interface ProductsPageProps {
  categories: ProductCategory[];
  products: Product[];
  reviewedIds: string[];
  query: string;
  selectedCategory: ProductCategoryId | 'all';
  selectedStatus: 'all' | 'reviewed' | 'pending';
  isNewOnly: boolean;
  sortMode: ProductSortMode;
  numeralLocale: NumeralLocale;
  onQueryChange: (value: string) => void;
  onCategoryChange: (value: ProductCategoryId | 'all') => void;
  onStatusChange: (value: 'all' | 'reviewed' | 'pending') => void;
  onNewOnlyChange: (value: boolean) => void;
  onSortModeChange: (value: ProductSortMode) => void;
  onResetFilters: () => void;
  onOpenProduct: (product: Product) => void;
}

export function ProductsPage({
  categories,
  products,
  reviewedIds,
  query,
  selectedCategory,
  selectedStatus,
  isNewOnly,
  sortMode,
  numeralLocale,
  onQueryChange,
  onCategoryChange,
  onStatusChange,
  onNewOnlyChange,
  onSortModeChange,
  onResetFilters,
  onOpenProduct,
}: ProductsPageProps) {
  const reviewedSet = new Set(reviewedIds);
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const filtered = filterProducts(products, {
    query,
    category: selectedCategory,
    status: selectedStatus,
    isNewOnly,
    sortMode,
    reviewedIds,
  });

  const recentlyAdded = getRecentlyAddedProducts(products, 4);
  const newCount = products.filter((p) => p.isNew).length;

  const hasFilters =
    query.trim().length > 0 ||
    selectedCategory !== 'all' ||
    selectedStatus !== 'all' ||
    isNewOnly ||
    sortMode === 'recent';

  const activeCategoryObj =
    selectedCategory === 'all' ? undefined : categoryById.get(selectedCategory);

  const showHighlights =
    !query.trim() && selectedCategory === 'all' && selectedStatus === 'all' && !isNewOnly && sortMode === 'default';

  const handleCategoryToggle = (categoryId: ProductCategoryId) => {
    onCategoryChange(selectedCategory === categoryId ? 'all' : categoryId);
  };

  return (
    <div className="space-y-6 lg:space-y-7">
      {/* Search & Main Controls */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-lg font-extrabold text-ink-primary">کتابخانه محصولات بارگُنج</h2>
            <p className="mt-1 text-xs leading-6 text-ink-muted">
              مرور دسته‌بندی‌ها و محصولات نمایشی · جستجو به فارسی و انگلیسی{' '}
              <span className="inline-block whitespace-nowrap">
                (<span className="ltr-inline">Kalleh, Sunstar, SKU</span>)
              </span>
            </p>
          </div>

          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 right-3.5 h-4.5 w-4.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="جستجوی نام محصول، برند یا کد..."
              aria-label="جستجوی محصولات"
              className="min-h-[44px] w-full rounded-xl border border-border-hairline bg-surface-subtle pr-10 pl-9 text-sm text-ink-primary placeholder:text-ink-muted focus:border-crimson-600 focus:bg-surface"
            />
            {query ? (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                aria-label="پاک کردن متن جستجو"
                className="absolute top-1/2 left-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* View Mode & Status Controls */}
        <div className="mt-5 flex flex-col gap-3 border-t border-border-hairline pt-4 md:flex-row md:items-center md:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            role="group"
            aria-label="فیلترهای نمایش سریع"
          >
            <button
              type="button"
              onClick={() => {
                onNewOnlyChange(false);
                onSortModeChange('default');
              }}
              aria-pressed={!isNewOnly && sortMode === 'default'}
              className={`min-h-[38px] rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 sm:text-xs ${
                !isNewOnly && sortMode === 'default'
                  ? 'bg-crimson-600 text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
              }`}
            >
              همه محصولات
            </button>

            <button
              type="button"
              onClick={() => {
                onSortModeChange(sortMode === 'recent' ? 'default' : 'recent');
              }}
              aria-pressed={sortMode === 'recent'}
              className={`min-h-[38px] rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 sm:text-xs ${
                sortMode === 'recent'
                  ? 'bg-crimson-600 text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
              }`}
            >
              اخیراً اضافه‌شده
            </button>

            <button
              type="button"
              onClick={() => onNewOnlyChange(!isNewOnly)}
              aria-pressed={isNewOnly}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                isNewOnly
                  ? 'bg-amber-warm-600 text-white'
                  : 'bg-amber-warm-50 text-amber-warm-700 hover:bg-amber-warm-100'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                محصولات جدید ({formatNumber(newCount, numeralLocale)})
              </span>
            </button>
          </div>

          <div
            className="grid w-full grid-cols-3 rounded-xl bg-surface-subtle p-1 md:inline-flex md:w-auto"
            role="group"
            aria-label="فیلتر وضعیت مطالعه"
          >
            {(
              [
                { id: 'all', label: 'همه' },
                { id: 'pending', label: 'مرور نشده' },
                { id: 'reviewed', label: 'مرور شده' },
              ] as const
            ).map((statusItem) => (
              <button
                key={statusItem.id}
                type="button"
                onClick={() => onStatusChange(statusItem.id)}
                aria-pressed={selectedStatus === statusItem.id}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedStatus === statusItem.id
                    ? 'bg-surface text-ink-primary shadow-xs'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                {statusItem.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 8 Product Categories Grid */}
      <section aria-labelledby="categories-heading">
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <div>
            <h2 id="categories-heading" className="text-base font-bold text-ink-primary">
              دسته‌بندی محصولات
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              برای مرور تخصصی، یکی از {formatNumber(categories.length, numeralLocale)} دسته‌بندی را انتخاب کنید
            </p>
          </div>
          {selectedCategory !== 'all' ? (
            <button
              type="button"
              onClick={() => onCategoryChange('all')}
              className="text-xs font-semibold text-crimson-600 hover:text-crimson-700 whitespace-nowrap"
            >
              نمایش همه دسته‌ها
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
          {categories.map((category) => (
            <CategoryCard
              key={category.id}
              category={category}
              productCount={products.filter((p) => p.category === category.id).length}
              isSelected={selectedCategory === category.id}
              numeralLocale={numeralLocale}
              onSelect={handleCategoryToggle}
            />
          ))}
        </div>
      </section>

      {/* Recently Added Products Strip (visible in default browse mode) */}
      {showHighlights ? (
        <section
          aria-labelledby="recently-added-heading"
          className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 id="recently-added-heading" className="text-base font-bold text-ink-primary">
                تازه‌ترین افزوده‌ها
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                آخرین محصولات اضافه‌شده به کتابخانه نمایشی بارگُنج
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSortModeChange('recent')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700 whitespace-nowrap shrink-0"
            >
              <span>مرتب‌سازی همه</span>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentlyAdded.map((product) => (
              <ProductCard
                key={`recent-${product.id}`}
                product={product}
                category={categoryById.get(product.category)}
                isReviewed={reviewedSet.has(product.id)}
                numeralLocale={numeralLocale}
                onSelect={onOpenProduct}
                compact
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Main Catalog Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-ink-primary">
            {activeCategoryObj ? activeCategoryObj.titleFa : 'فهرست محصولات'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            نمایش {formatNumber(filtered.length, numeralLocale)} محصول از{' '}
            {formatNumber(products.length, numeralLocale)}
          </span>
        </div>

        {hasFilters ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 font-semibold text-crimson-600 hover:text-crimson-700 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>پاک‌سازی فیلترها</span>
          </button>
        ) : null}
      </div>

      {/* Product Grid or Meaningful Empty State */}
      {filtered.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-3xl border border-border-hairline bg-surface px-6 py-16 text-center shadow-[var(--shadow-card)]">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-subtle text-ink-muted">
            <Search className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-base font-bold text-ink-primary">محصولی با این مشخصات پیدا نشد</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-6 text-ink-muted">
            عبارت جستجو را تغییر دهید یا فیلترهای دسته‌بندی، محصولات جدید و وضعیت مطالعه را بازنشانی کنید.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-5 min-h-[42px] rounded-xl bg-crimson-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-crimson-700"
          >
            نمایش همه محصولات
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              category={categoryById.get(product.category)}
              isReviewed={reviewedSet.has(product.id)}
              numeralLocale={numeralLocale}
              onSelect={onOpenProduct}
            />
          ))}
        </section>
      )}
    </div>
  );
}
