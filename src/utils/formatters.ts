import type {
  BargonjDataset,
  ContentStatus,
  DepartmentId,
  LeaderboardEntry,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  ProductSortMode,
  UserProgressState,
} from '../types/domain';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/**
 * Converts Latin numerals to Persian digits when locale is 'fa'.
 */
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

/**
 * Formats an integer cleanly with grouping separator and optional Persian digits.
 */
export function formatNumber(value: number, locale: NumeralLocale = 'fa'): string {
  const safeValue = Number.isFinite(value) ? Math.round(value) : 0;
  if (locale === 'fa') {
    const grouped = safeValue.toLocaleString('en-US').replace(/,/g, '٬');
    return toPersianDigits(grouped);
  }
  return safeValue.toLocaleString('en-US');
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into a readable localized label.
 */
export function formatDateAdded(isoDate: string, locale: NumeralLocale = 'fa'): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return locale === 'fa' ? toPersianDigits(isoDate) : isoDate;
  }
  try {
    return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(parsed);
  } catch {
    return locale === 'fa' ? toPersianDigits(isoDate) : isoDate;
  }
}

export interface ContentStatusMeta {
  labelFa: string;
  description: string;
  textClass: string;
  bgClass: string;
}

const CONTENT_STATUS_META: Record<ContentStatus, ContentStatusMeta> = {
  Published: {
    labelFa: 'منتشرشده (نمایشی)',
    description: 'این محتوا تأیید و منتشر شده است، اما تا اتصال داده‌های رسمی، همچنان نمونه آموزشی نمایشی محسوب می‌شود.',
    textClass: 'text-success-700',
    bgClass: 'bg-success-50',
  },
  Approved: {
    labelFa: 'تأییدشده (آماده انتشار)',
    description: 'محتوا توسط مدیر ارشد تأیید شده و پس از انتشار در بخش کارمندان نمایش داده می‌شود.',
    textClass: 'text-success-700',
    bgClass: 'bg-[#EEF6F1]',
  },
  'Pending Review': {
    labelFa: 'در انتظار بررسی',
    description: 'محتوا در صف بازبینی تخصصی قرار دارد و تا پیش از تأیید، برای کارمندان یا بازی‌ها نمایش داده نمی‌شود.',
    textClass: 'text-amber-warm-700',
    bgClass: 'bg-amber-warm-50',
  },
  Draft: {
    labelFa: 'پیش‌نویس',
    description: 'این صفحه در حالت پیش‌نویس است و پس از تکمیل و ارسال، وارد فرآیند بررسی و تأیید می‌شود.',
    textClass: 'text-ink-secondary',
    bgClass: 'bg-surface-subtle',
  },
  Archived: {
    labelFa: 'بایگانی‌شده',
    description: 'این محتوا بایگانی شده و در نمایش عمومی کارمندان و بازی‌ها استفاده نمی‌شود.',
    textClass: 'text-ink-muted',
    bgClass: 'bg-[#ECE9E4]',
  },
};

export function getContentStatusMeta(status: ContentStatus): ContentStatusMeta {
  return CONTENT_STATUS_META[status];
}

export interface LevelProgress {
  level: number;
  levelTitle: string;
  currentLevelXp: number;
  xpForNextLevel: number;
  remainingXp: number;
  percent: number;
}

const LEVEL_TITLES: Record<number, string> = {
  1: 'تازه‌وارد یادگیری',
  2: 'آشنا با سبد پایه',
  3: 'همکار مشتاق محصول',
  4: 'کارشناس شناخت محصول',
  5: 'راهنمای ارشد برند',
};

/**
 * Computes current level and percentage progress from cumulative XP.
 */
export function calculateLevelProgress(totalXp: number, xpPerLevel = 500): LevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const step = Math.max(100, Math.floor(xpPerLevel));
  const level = Math.floor(safeXp / step) + 1;
  const currentLevelXp = safeXp % step;
  const percent = Math.min(100, Math.round((currentLevelXp / step) * 100));
  const levelTitle = LEVEL_TITLES[level] ?? 'سفیر دانش سولیکو';

  return {
    level,
    levelTitle,
    currentLevelXp,
    xpForNextLevel: step,
    remainingXp: step - currentLevelXp,
    percent,
  };
}

export interface ProductFilterCriteria {
  query: string;
  category: ProductCategoryId | 'all';
  status: 'all' | 'reviewed' | 'pending';
  isNewOnly?: boolean;
  sortMode?: ProductSortMode;
  reviewedIds: string[];
}

/**
 * Pure filtering and sorting logic supporting Persian/English search, categories, new flag, and recent sorting.
 */
export function filterProducts(products: Product[], criteria: ProductFilterCriteria): Product[] {
  const normalizedQuery = criteria.query.trim().toLowerCase();
  const reviewedSet = new Set(criteria.reviewedIds);

  const matched = products.filter((product) => {
    if (criteria.category !== 'all' && product.category !== criteria.category) {
      return false;
    }

    if (criteria.isNewOnly && !product.isNew) {
      return false;
    }

    const isReviewed = reviewedSet.has(product.id);
    if (criteria.status === 'reviewed' && !isReviewed) {
      return false;
    }
    if (criteria.status === 'pending' && isReviewed) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const searchable = [
      product.name,
      product.nameEn,
      product.brandFa,
      product.brandEn,
      product.skuCode,
      product.shortDescription,
      ...product.features,
    ]
      .join(' ')
      .toLowerCase();

    return searchable.includes(normalizedQuery);
  });

  if (criteria.sortMode === 'recent') {
    return [...matched].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
  }

  return matched;
}

/**
 * Returns the newest products sorted by dateAdded descending.
 */
export function getRecentlyAddedProducts(products: Product[], limit = 4): Product[] {
  return [...products]
    .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded))
    .slice(0, Math.max(0, limit));
}

/**
 * Resolves related product IDs to existing Product records without duplicates or self-links.
 */
export function resolveRelatedProducts(product: Product, allProducts: Product[]): Product[] {
  const byId = new Map(allProducts.map((item) => [item.id, item]));
  const seen = new Set<string>([product.id]);
  const resolved: Product[] = [];

  for (const relatedId of product.relatedProducts) {
    if (seen.has(relatedId)) {
      continue;
    }
    const found = byId.get(relatedId);
    if (found) {
      seen.add(relatedId);
      resolved.push(found);
    }
  }

  return resolved;
}

export interface CategoryMasteryItem {
  category: ProductCategory;
  total: number;
  reviewed: number;
  percent: number;
}

/**
 * Computes learning mastery progress per category based on reviewed product IDs.
 */
export function computeCategoryMastery(
  categories: ProductCategory[],
  products: Product[],
  reviewedIds: string[]
): CategoryMasteryItem[] {
  const reviewedSet = new Set(reviewedIds);

  return categories.map((category) => {
    const categoryProducts = products.filter((product) => product.category === category.id);
    const total = categoryProducts.length;
    const reviewed = categoryProducts.filter((product) => reviewedSet.has(product.id)).length;
    const percent = total === 0 ? 0 : Math.round((reviewed / total) * 100);

    return {
      category,
      total,
      reviewed,
      percent,
    };
  });
}

/**
 * Merges current user's live demo progress into leaderboard and sorts descending by points.
 */
export function buildRankedLeaderboard(
  dataset: BargonjDataset,
  progress: UserProgressState,
  departmentId: DepartmentId = 'all'
): LeaderboardEntry[] {
  const currentXp = dataset.profile.baseXp + progress.earnedBonusXp;
  const currentCoins = dataset.profile.baseSoliCoins + progress.earnedBonusCoins;
  const levelInfo = calculateLevelProgress(currentXp, dataset.profile.xpPerLevel);

  const synced = dataset.leaderboard.map((entry) =>
    entry.isCurrentUser
      ? {
          ...entry,
          points: currentXp,
          soliCoins: currentCoins,
          level: levelInfo.level,
          reviewedCount: progress.reviewedProductIds.length,
        }
      : entry
  );

  const filtered =
    departmentId === 'all' ? synced : synced.filter((entry) => entry.departmentId === departmentId);

  return [...filtered]
    .sort((a, b) => b.points - a.points || b.soliCoins - a.soliCoins)
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));
}
