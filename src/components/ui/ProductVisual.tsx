import { useState } from 'react';
import type { Product, ProductCategoryId } from '../../types/domain';
import { CategoryIcon } from './NavIcon';

interface ProductVisualProps {
  product: Product;
  className?: string;
  aspectClassName?: string;
  showSku?: boolean;
}

const TONE_STYLES: Record<Product['accentTone'], { bg: string; iconBg: string; iconColor: string; ring: string }> = {
  crimson: {
    bg: 'bg-[#F8F1F2]',
    iconBg: 'bg-crimson-50',
    iconColor: 'text-crimson-600',
    ring: 'border-[#ECDCDD]',
  },
  orange: {
    bg: 'bg-[#FAF4ED]',
    iconBg: 'bg-amber-warm-50',
    iconColor: 'text-amber-warm-600',
    ring: 'border-[#EFE0CF]',
  },
  success: {
    bg: 'bg-[#F0F6F2]',
    iconBg: 'bg-success-50',
    iconColor: 'text-success-600',
    ring: 'border-[#D7E8DD]',
  },
  neutral: {
    bg: 'bg-[#F3F0EC]',
    iconBg: 'bg-white',
    iconColor: 'text-ink-secondary',
    ring: 'border-border-hairline',
  },
};

const CATEGORY_ICON_MAP: Record<
  ProductCategoryId,
  'yogurt' | 'cheese' | 'milk' | 'cream' | 'ice_cream' | 'confectionery' | 'bread' | 'other'
> = {
  yogurt: 'yogurt',
  cheese: 'cheese',
  milk: 'milk',
  cream_dairy_fat: 'cream',
  ice_cream: 'ice_cream',
  confectionery: 'confectionery',
  bread: 'bread',
  other: 'other',
};

/**
 * Resilient product visual component supporting all 8 Phase 2 categories.
 */
export function ProductVisual({
  product,
  className = '',
  aspectClassName = 'aspect-[4/3]',
  showSku = true,
}: ProductVisualProps) {
  const [hasError, setHasError] = useState(false);
  const tone = TONE_STYLES[product.accentTone];

  if (product.image && !hasError) {
    return (
      <div className={`relative overflow-hidden bg-surface-subtle ${aspectClassName} ${className}`}>
        <img
          src={product.image}
          alt={product.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden ${tone.bg} ${aspectClassName} ${className} px-5 text-center`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-8 -left-8 h-28 w-28 rounded-full border ${tone.ring}`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-10 -right-10 h-32 w-32 rounded-full border ${tone.ring}`}
      />
      <div className={`relative flex h-14 w-14 items-center justify-center rounded-2xl ${tone.iconBg} shadow-xs`}>
        <CategoryIcon name={CATEGORY_ICON_MAP[product.category]} className={`h-7 w-7 ${tone.iconColor}`} />
      </div>
      <span className="relative mt-3 text-xs font-semibold text-ink-secondary">{product.brandFa}</span>
      {showSku ? (
        <span className="ltr-inline relative mt-0.5 text-[11px] font-medium tracking-wide text-ink-muted">
          {product.skuCode}
        </span>
      ) : null}
    </div>
  );
}
