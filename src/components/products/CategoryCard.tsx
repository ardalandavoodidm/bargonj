import { useState } from 'react';
import type { NumeralLocale, ProductCategory } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { CategoryIcon } from '../ui/NavIcon';

interface CategoryCardProps {
  category: ProductCategory;
  productCount: number;
  isSelected: boolean;
  numeralLocale: NumeralLocale;
  onSelect: (categoryId: ProductCategory['id']) => void;
}

const TONE_BG: Record<ProductCategory['accentTone'], string> = {
  crimson: 'bg-[#F8F1F2] text-crimson-600',
  orange: 'bg-[#FAF4ED] text-amber-warm-600',
  success: 'bg-[#F0F6F2] text-success-600',
  neutral: 'bg-[#F3F0EC] text-ink-secondary',
};

/**
 * Attractive visual card for browsing the 8 BARGONJ product categories.
 */
export function CategoryCard({
  category,
  productCount,
  isSelected,
  numeralLocale,
  onSelect,
}: CategoryCardProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <button
      type="button"
      onClick={() => onSelect(category.id)}
      aria-pressed={isSelected}
      className={`group flex w-full flex-col overflow-hidden rounded-2xl border text-right transition-all ${
        isSelected
          ? 'border-crimson-600 bg-crimson-50/60 shadow-[var(--shadow-card-hover)] ring-1 ring-crimson-600'
          : 'border-border-hairline bg-surface shadow-[var(--shadow-card)] hover:border-border-strong hover:shadow-[var(--shadow-card-hover)]'
      }`}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface-subtle">
        {category.image && !imgError ? (
          <img
            src={category.image}
            alt={category.titleFa}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className={`flex h-full w-full items-center justify-center ${TONE_BG[category.accentTone]}`}>
            <CategoryIcon name={category.iconName} className="h-8 w-8" />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3
              className={`truncate text-sm font-bold ${
                isSelected ? 'text-crimson-700' : 'text-ink-primary group-hover:text-crimson-700'
              }`}
            >
              {category.titleFa}
            </h3>
            <p className="ltr-inline truncate text-[11px] text-ink-muted">{category.titleEn}</p>
          </div>
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              isSelected ? 'bg-crimson-600 text-white' : TONE_BG[category.accentTone]
            }`}
          >
            <CategoryIcon name={category.iconName} className="h-4 w-4" strokeWidth={1.9} />
          </span>
        </div>

        <p className="tabular-nums mt-2 text-[11px] font-medium text-ink-muted">
          {formatNumber(productCount, numeralLocale)} محصول
        </p>
      </div>
    </button>
  );
}
