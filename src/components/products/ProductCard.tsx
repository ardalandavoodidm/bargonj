import { CheckCircle2, Clock } from 'lucide-react';
import type { NumeralLocale, Product, ProductCategory } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { ProductVisual } from '../ui/ProductVisual';

interface ProductCardProps {
  product: Product;
  category?: ProductCategory;
  isReviewed: boolean;
  numeralLocale: NumeralLocale;
  onSelect: (product: Product) => void;
  compact?: boolean;
}

/**
 * Reusable Product Card across Product Library, Recently Added strip, Home, and Related Products.
 */
export function ProductCard({
  product,
  category,
  isReviewed,
  numeralLocale,
  onSelect,
  compact = false,
}: ProductCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group flex h-full w-full flex-col overflow-hidden rounded-3xl border border-border-hairline bg-surface text-right shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)]"
    >
      <div className="relative">
        <ProductVisual product={product} aspectClassName="aspect-[4/3]" showSku={compact} />
        {product.isNew ? (
          <span className="absolute top-3 right-3 rounded-lg bg-amber-warm-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
            محصول جدید
          </span>
        ) : null}
      </div>

      <div className={`flex flex-1 flex-col justify-between ${compact ? 'p-4' : 'p-5'}`}>
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
            <span className="truncate font-medium">
              {category?.titleFa ?? 'محصول'}
            </span>
            {!compact ? (
              <span className="ltr-inline shrink-0 text-[11px]">{product.skuCode}</span>
            ) : null}
          </div>

          <h3
            className={`mt-1.5 font-bold leading-snug text-ink-primary group-hover:text-crimson-700 ${
              compact ? 'line-clamp-2 text-sm' : 'text-base'
            }`}
          >
            {product.name}
          </h3>

          {!compact ? (
            <p className="ltr-inline mt-0.5 text-xs text-ink-muted">{product.nameEn}</p>
          ) : null}

          <p
            className={`mt-2 leading-6 text-ink-secondary ${
              compact ? 'line-clamp-2 text-xs' : 'line-clamp-2 text-xs'
            }`}
          >
            {product.shortDescription}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border-hairline pt-3 text-xs">
          <span className="inline-flex items-center gap-1 text-ink-muted tabular-nums">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatNumber(product.estimatedReadMinutes, numeralLocale)} دقیقه
          </span>
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              isReviewed ? 'text-success-700' : 'text-crimson-600'
            }`}
          >
            {isReviewed ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>مرور شده</span>
              </>
            ) : (
              <span>مشاهده جزئیات</span>
            )}
          </span>
        </div>
      </div>
    </button>
  );
}
