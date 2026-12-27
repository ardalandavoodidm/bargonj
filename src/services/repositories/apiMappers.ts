/**
 * Pure DTO Adapters: Backend NestJS /api/v1 (Prisma) <-> Frontend Domain Models.
 * Keeps frontend components cleanly aligned with PostgreSQL DTO fields
 * (nameFa/name, prompt/questionText, contentStatus, UUID filters, sanitized playable questions).
 */

import type {
  ContentStatus,
  DifficultyLevel,
  GameSessionResult,
  LearningMaterial,
  MatchingPair,
  Product,
  ProductCategory,
  ProductCategoryId,
  Question,
  QuestionOption,
  QuestionType,
} from '../../types/domain';
import type { ServerGameHistoryItemDto } from '../api/gameApiClient';

const VALID_CATEGORY_IDS = new Set<ProductCategoryId>([
  'yogurt',
  'cheese',
  'milk',
  'cream_dairy_fat',
  'ice_cream',
  'confectionery',
  'bread',
  'other',
]);

const VALID_QUESTION_TYPES = new Set<QuestionType>([
  'multiple_choice',
  'true_false',
  'select_all',
  'matching',
  'fill_blank',
]);

const VALID_DIFFICULTIES = new Set<DifficultyLevel>(['easy', 'medium', 'hard']);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CATEGORY_ICON_BY_ID: Record<ProductCategoryId, ProductCategory['iconName']> = {
  yogurt: 'yogurt',
  cheese: 'cheese',
  milk: 'milk',
  cream_dairy_fat: 'cream',
  ice_cream: 'ice_cream',
  confectionery: 'confectionery',
  bread: 'bread',
  other: 'other',
};

const CATEGORY_ACCENT_BY_ID: Record<ProductCategoryId, ProductCategory['accentTone']> = {
  yogurt: 'crimson',
  cheese: 'orange',
  milk: 'success',
  cream_dairy_fat: 'orange',
  ice_cream: 'crimson',
  confectionery: 'orange',
  bread: 'neutral',
  other: 'neutral',
};

/** Strips UI sentinel values such as 'all' or invalid strings before calling UUID-validated APIs. */
export function sanitizeUuidFilter(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return undefined;
  return UUID_REGEX.test(trimmed) ? trimmed : undefined;
}

/** Strips 'all' sentinel values for optional slug/enum filter params. */
export function sanitizeEnumFilter(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return undefined;
  return trimmed;
}

export function mapServerContentStatus(raw: unknown): ContentStatus {
  switch (String(raw ?? '').trim()) {
    case 'Published':
      return 'Published';
    case 'Approved':
      return 'Approved';
    case 'PendingReview':
    case 'Pending Review':
      return 'Pending Review';
    case 'Archived':
      return 'Archived';
    case 'NeedsRevision':
    case 'Draft':
    default:
      return 'Draft';
  }
}

export function mapClientContentStatusToServer(status?: ContentStatus): string | undefined {
  if (!status) return undefined;
  if (status === 'Pending Review') return 'PendingReview';
  return status;
}

export function normalizeCategoryId(slug?: string | null): ProductCategoryId {
  const s = String(slug ?? '').trim().toLowerCase() as ProductCategoryId;
  return VALID_CATEGORY_IDS.has(s) ? s : 'other';
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((item): item is string => typeof item === 'string');
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

export function mapServerCategory(raw: unknown): ProductCategory {
  const r = asRecord(raw);
  const id = normalizeCategoryId(asString(r.slug) || asString(r.id));
  return {
    id,
    titleFa: asString(r.titleFa) || asString(r.nameFa) || asString(r.name) || id,
    titleEn: asString(r.titleEn) || asString(r.nameEn) || id,
    description: asString(r.description),
    image: asString(r.image) || asString(r.imageUrl) || undefined,
    accentTone: CATEGORY_ACCENT_BY_ID[id],
    iconName: CATEGORY_ICON_BY_ID[id],
  };
}

export function mapServerProduct(raw: unknown): Product {
  const r = asRecord(raw);
  const catObj = asRecord(r.category);
  const brandObj = asRecord(r.brandRef);
  const categorySlug =
    typeof r.category === 'string'
      ? r.category
      : asString(catObj.slug) || asString(r.categorySlug);
  const category = normalizeCategoryId(categorySlug);
  const name = asString(r.name) || asString(r.nameFa) || asString(r.titleFa) || 'محصول بدون نام';
  const brandFa = asString(r.brandFa) || asString(brandObj.nameFa) || asString(r.brand) || 'سولیکو';
  const brandEn = asString(r.brandEn) || asString(brandObj.code) || asString(r.brand) || 'SOLICO';
  const updatedAt = asString(r.lastUpdated) || asString(r.updatedAt) || new Date().toISOString();
  const createdAt = asString(r.dateAdded) || asString(r.createdAt) || updatedAt;

  const features = asStringArray(r.features);
  const sellingPoints = asStringArray(r.sellingPoints);
  const ingredients = asStringArray(r.ingredients);
  const nutritionRaw = Array.isArray(r.nutritionalInformation)
    ? r.nutritionalInformation
    : Array.isArray(r.nutritionFacts)
      ? r.nutritionFacts
      : [];

  return {
    id: asString(r.id),
    name,
    nameEn: asString(r.nameEn) || name,
    category,
    image: asString(r.image) || asString(r.imageUrl) || undefined,
    shortDescription: asString(r.shortDescription) || asString(r.summary),
    description: asString(r.description) || asString(r.summary) || asString(r.shortDescription),
    features,
    ingredients: ingredients.length > 0 ? ingredients : undefined,
    nutritionalInformation: nutritionRaw
      .map((item) => asRecord(item))
      .filter((item) => asString(item.label) && asString(item.value))
      .map((item) => ({
        label: asString(item.label),
        value: asString(item.value),
        note: asString(item.note) || undefined,
      })),
    storageConditions: asString(r.storageConditions) || undefined,
    isNew: Boolean(r.isNew),
    dateAdded: createdAt.slice(0, 10),
    relatedProducts: asStringArray(r.relatedProducts),
    contentStatus: mapServerContentStatus(r.contentStatus),
    brandFa,
    brandEn,
    skuCode: asString(r.skuCode) || asString(r.sku) || asString(r.id).slice(0, 8).toUpperCase(),
    accentTone: CATEGORY_ACCENT_BY_ID[category],
    servingSize: asString(r.servingSize) || undefined,
    shelfLife: asString(r.shelfLife) || undefined,
    sellingPoints,
    relatedLearningMaterials: [],
    estimatedReadMinutes: Math.max(1, asNumber(r.estimatedReadMinutes, 3)),
    rewardCoins: Math.max(0, asNumber(r.rewardCoins, 0)),
    rewardXp: Math.max(0, asNumber(r.rewardXp, 0)),
    lastUpdated: updatedAt.slice(0, 10),
    isDemoContent: false,
    reviewComment: asString(r.reviewComment) || undefined,
    needsResubmission: r.contentStatus === 'NeedsRevision',
    version: Math.max(1, asNumber(r.version ?? r.versionNumber, 1)),
    versionHistory: [],
  };
}

export function mapServerQuestion(raw: unknown): Question {
  const r = asRecord(raw);
  const payload = asRecord(r.payload);
  const productObj = asRecord(r.product);
  const rawType = asString(r.questionType) as QuestionType;
  const questionType: QuestionType = VALID_QUESTION_TYPES.has(rawType)
    ? rawType
    : 'multiple_choice';
  const rawDifficulty = asString(r.difficulty) as DifficultyLevel;
  const difficulty: DifficultyLevel = VALID_DIFFICULTIES.has(rawDifficulty)
    ? rawDifficulty
    : 'medium';

  const rawOptions = Array.isArray(r.options)
    ? r.options
    : Array.isArray(payload.options)
      ? payload.options
      : [];
  const options: QuestionOption[] = rawOptions
    .map((opt, idx) => {
      const o = asRecord(opt);
      const id = asString(o.id) || `opt-${idx + 1}`;
      const text = asString(o.text) || asString(o.label);
      return { id, text };
    })
    .filter((o) => o.text.length > 0);

  const rawPairs = Array.isArray(r.matchingPairs)
    ? r.matchingPairs
    : Array.isArray(payload.matchingPairs)
      ? payload.matchingPairs
      : Array.isArray(r.matchingPrompts)
        ? r.matchingPrompts
        : [];
  const matchingPairs: MatchingPair[] = rawPairs.map((pair, idx) => {
    const p = asRecord(pair);
    return {
      id: asString(p.id) || `pair-${idx + 1}`,
      prompt: asString(p.prompt),
      match: asString(p.match),
    };
  });

  const correctOptionIds = Array.isArray(r.correctOptionIds)
    ? asStringArray(r.correctOptionIds)
    : Array.isArray(payload.correctOptionIds)
      ? asStringArray(payload.correctOptionIds)
      : undefined;

  const correctAnswer =
    asString(r.correctAnswer) ||
    asString(payload.correctAnswer) ||
    asString(payload.correctOptionId) ||
    (Array.isArray(payload.acceptedAnswers) ? asString(payload.acceptedAnswers[0]) : '');

  const relatedCategory = normalizeCategoryId(
    asString(r.relatedCategory) || asString(productObj.categorySlug)
  );
  const updatedAt = asString(r.lastUpdated) || asString(r.updatedAt) || new Date().toISOString();

  return {
    id: asString(r.id),
    questionText: asString(r.questionText) || asString(r.prompt),
    questionType,
    relatedProductId: asString(r.relatedProductId) || asString(r.productId) || asString(productObj.id),
    relatedCategory,
    difficulty,
    options,
    correctAnswer,
    correctOptionIds: correctOptionIds && correctOptionIds.length > 0 ? correctOptionIds : undefined,
    matchingPairs: matchingPairs.length > 0 ? matchingPairs : undefined,
    explanation: asString(r.explanation),
    educationalObjective: asString(r.educationalObjective),
    contentSource: asString(r.contentSource),
    sourceVerified: Boolean(r.sourceVerified ?? true),
    contentStatus: mapServerContentStatus(r.contentStatus || 'Published'),
    author: asString(r.author) || 'سیستم بارگُنج',
    lastUpdated: updatedAt.slice(0, 10),
    isDemoContent: false,
    reviewComment: asString(r.reviewComment) || undefined,
    needsResubmission: r.contentStatus === 'NeedsRevision',
    version: Math.max(1, asNumber(r.version ?? r.versionNumber, 1)),
    versionHistory: [],
  };
}

export function mapServerLearningMaterial(raw: unknown): LearningMaterial {
  const r = asRecord(raw);
  const updatedAt = asString(r.lastUpdated) || asString(r.updatedAt) || new Date().toISOString();
  const rawMediaType = asString(r.mediaType);
  const mediaType: LearningMaterial['mediaType'] =
    rawMediaType === 'image' || rawMediaType === 'video' ? rawMediaType : 'none';
  return {
    id: asString(r.id),
    title: asString(r.title) || asString(r.titleFa) || 'محتوای آموزشی',
    shortDescription: asString(r.shortDescription) || asString(r.summary),
    mainContent: asString(r.mainContent) || asString(r.body) || asString(r.content),
    relatedProductId: asString(r.relatedProductId) || asString(r.productId),
    category: normalizeCategoryId(asString(r.category) || asString(r.categorySlug)),
    mediaType,
    mediaUrl: asString(r.mediaUrl) || undefined,
    estimatedReadMinutes: Math.max(1, asNumber(r.estimatedReadMinutes ?? r.durationMinutes, 3)),
    learningObjectives: asStringArray(r.learningObjectives),
    contentStatus: mapServerContentStatus(r.contentStatus),
    author: asString(r.author) || 'واحد آموزش',
    lastUpdated: updatedAt.slice(0, 10),
    isDemoContent: false,
    reviewComment: asString(r.reviewComment) || undefined,
    needsResubmission: r.contentStatus === 'NeedsRevision',
    version: Math.max(1, asNumber(r.version ?? r.versionNumber, 1)),
    versionHistory: [],
  };
}

const MODE_LABEL_FA: Record<GameSessionResult['mode'], string> = {
  quick_quiz: 'آزمون سریع',
  correct_statements: 'درست و نادرست',
  product_challenge: 'چالش محصول',
  daily_challenge: 'چالش روزانه',
  smart_review: 'مرور هوشمند',
};

export function mapServerGameHistoryItem(item: ServerGameHistoryItemDto): GameSessionResult {
  const completedAt = item.completedAt || item.startedAt;
  const total = Math.max(0, item.totalQuestions);
  const correct = Math.max(0, item.correctAnswers);
  const incorrect = Math.max(0, total - correct);
  const mode: GameSessionResult['mode'] =
    item.mode === 'quick_quiz' ||
    item.mode === 'correct_statements' ||
    item.mode === 'product_challenge' ||
    item.mode === 'daily_challenge' ||
    item.mode === 'smart_review'
      ? item.mode
      : 'quick_quiz';

  return {
    id: item.id,
    mode,
    modeLabelFa: MODE_LABEL_FA[mode],
    completedAt,
    isoDate: completedAt.slice(0, 10),
    totalQuestions: total,
    correctCount: correct,
    incorrectCount: incorrect,
    accuracyPercent: Math.round(item.accuracyPercent ?? (total > 0 ? (correct / total) * 100 : 0)),
    totalTimeSpentSeconds: Math.max(0, Math.round(item.durationSeconds ?? 0)),
    totalPoints: item.totalPoints ?? 0,
    basePointsTotal: item.totalPoints ?? 0,
    speedBonusTotal: 0,
    rewardCoins: item.coinsAwarded,
    rewardXp: item.xpAwarded,
    productsCoveredIds: [],
    incorrectQuestionIds: [],
    answers: [],
    configSnapshot: {
      mode,
      categoryId: 'all',
      productId: 'all',
      difficulty: 'all',
      questionCount: total >= 15 ? 15 : total >= 10 ? 10 : 5,
    },
  };
}
