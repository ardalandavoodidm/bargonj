import type {
  ActivityActionType,
  ActivityEntityType,
  ActivityLogEntry,
  ContentStatus,
  ContentStoreState,
  DifficultyLevel,
  LearningMaterial,
  MatchingPair,
  Product,
  ProductCategoryId,
  Question,
  QuestionOption,
  QuestionType,
  UserRole,
  VersionHistoryEntry,
} from '../types/domain';
import { getRoleMeta } from '../config/navigation';

/**
 * Pure RBAC permission helpers (mirrors future backend/Firestore security rules).
 */
export function canAccessAdmin(role: UserRole): boolean {
  return role === 'content_manager' || role === 'admin';
}

export function canEditContent(role: UserRole): boolean {
  return role === 'content_manager' || role === 'admin';
}

export function canApproveOrPublish(role: UserRole): boolean {
  return role === 'admin';
}

export function canManageSettings(role: UserRole): boolean {
  return role === 'admin';
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'چندگزینه‌ای',
  true_false: 'درست یا نادرست',
  select_all: 'انتخاب همه موارد درست',
  matching: 'تطبیق موارد',
  fill_blank: 'جای خالی',
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  easy: 'آسان',
  medium: 'متوسط',
  hard: 'دشوار',
};

export const ACTIVITY_ACTION_LABELS: Record<ActivityActionType, string> = {
  created: 'ایجاد',
  updated: 'ویرایش',
  submitted: 'ارسال برای بررسی',
  approved: 'تأیید',
  rejected: 'رد با یادداشت',
  published: 'انتشار',
  archived: 'بایگانی',
  duplicated: 'کپی',
  adjusted: 'اصلاح',
  role_changed: 'تغییر نقش نمایشی',
};

export const ACTIVITY_ENTITY_LABELS: Record<ActivityEntityType, string> = {
  product: 'محصول',
  question: 'سؤال',
  learning: 'محتوای آموزشی',
  category: 'دسته‌بندی',
  gamification: 'گیمیفیکیشن و پاداش',
  competition: 'رقابت، لیگ و کمپین',
  settings: 'تنظیمات',
};

export function createNowIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createNowDisplayTimestamp(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function createVersionEntry(params: {
  version: number;
  role: UserRole;
  summary: string;
  statusAfter: ContentStatus;
}): VersionHistoryEntry {
  const roleMeta = getRoleMeta(params.role);
  return {
    id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    version: params.version,
    timestamp: createNowDisplayTimestamp(),
    author: roleMeta.actorName,
    role: params.role,
    summary: params.summary,
    statusAfter: params.statusAfter,
  };
}

export function createActivityEntry(params: {
  role: UserRole;
  entityType: ActivityEntityType;
  entityId: string;
  entityTitle: string;
  action: ActivityActionType;
  note: string;
}): ActivityLogEntry {
  const roleMeta = getRoleMeta(params.role);
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: createNowDisplayTimestamp(),
    actorName: roleMeta.actorName,
    actorRole: params.role,
    entityType: params.entityType,
    entityId: params.entityId,
    entityTitle: params.entityTitle,
    action: params.action,
    note: params.note,
  };
}

/**
 * Computes next status when saving edits:
 * - Never auto-publishes new or edited content.
 * - Editing a Published item requires going through review again ('Pending Review').
 * - Editing Approved content also returns it to 'Pending Review' for integrity.
 */
export function resolveStatusAfterEdit(currentStatus?: ContentStatus): ContentStatus {
  if (!currentStatus) {
    return 'Draft';
  }
  if (currentStatus === 'Published' || currentStatus === 'Approved') {
    return 'Pending Review';
  }
  return currentStatus;
}

export interface TransitionCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Enforces editorial workflow state machine:
 * Draft -> Pending Review -> Approved -> Published -> Archived
 * Reject returns Pending Review -> Draft (with required reviewer comment).
 */
export function checkStatusTransition(params: {
  role: UserRole;
  from: ContentStatus;
  to: ContentStatus;
  reviewComment?: string;
}): TransitionCheckResult {
  const { role, from, to, reviewComment } = params;

  if (role === 'employee') {
    return { allowed: false, reason: 'نقش کارمند اجازه تغییر وضعیت محتوا را ندارد.' };
  }

  if (to === 'Pending Review') {
    if (from === 'Draft' || from === 'Approved' || from === 'Published') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'فقط پیش‌نویس یا محتوای نیازمند بازبینی قابل ارسال است.' };
  }

  if (to === 'Approved') {
    if (!canApproveOrPublish(role)) {
      return { allowed: false, reason: 'فقط مدیر ارشد مجاز به تأیید نهایی محتوا است.' };
    }
    if (from !== 'Pending Review') {
      return { allowed: false, reason: 'فقط محتوای در انتظار بررسی قابل تأیید است.' };
    }
    return { allowed: true };
  }

  if (to === 'Published') {
    if (!canApproveOrPublish(role)) {
      return { allowed: false, reason: 'فقط مدیر ارشد مجاز به انتشار محتوا است.' };
    }
    if (from !== 'Approved') {
      return { allowed: false, reason: 'ابتدا محتوا باید تأیید شود، سپس منتشر گردد.' };
    }
    return { allowed: true };
  }

  if (to === 'Draft' && from === 'Pending Review') {
    if (!canApproveOrPublish(role)) {
      return { allowed: false, reason: 'فقط مدیر ارشد می‌تواند محتوا را رد و به پیش‌نویس برگرداند.' };
    }
    if (!reviewComment || !reviewComment.trim()) {
      return { allowed: false, reason: 'برای رد محتوا، درج یادداشت اصلاحی الزامی است.' };
    }
    return { allowed: true };
  }

  if (to === 'Draft' && from === 'Archived') {
    return canApproveOrPublish(role)
      ? { allowed: true }
      : { allowed: false, reason: 'بازگردانی از بایگانی نیازمند دسترسی مدیر ارشد است.' };
  }

  if (to === 'Archived') {
    if (role === 'admin') {
      return { allowed: true };
    }
    if (role === 'content_manager' && from === 'Draft') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'مدیر محتوا فقط می‌تواند پیش‌نویس‌ها را بایگانی کند.' };
  }

  return { allowed: false, reason: 'تغییر وضعیت درخواستی در این مرحله مجاز نیست.' };
}

/**
 * Employee-facing strict visibility selectors.
 */
export function getPublishedProducts(products: Product[]): Product[] {
  return products.filter((p) => p.contentStatus === 'Published');
}

export function getGameEligibleQuestions(
  questions: Question[],
  publishedProductIds?: ReadonlySet<string>
): Question[] {
  return questions.filter(
    (q) =>
      q.contentStatus === 'Published' &&
      q.sourceVerified &&
      q.contentSource.trim().length > 0 &&
      q.explanation.trim().length > 0 &&
      (!publishedProductIds || publishedProductIds.has(q.relatedProductId))
  );
}

export function getPublishedLearningMaterials(
  materials: LearningMaterial[],
  productId?: string
): LearningMaterial[] {
  return materials.filter((item) => {
    if (item.contentStatus !== 'Published') {
      return false;
    }
    if (productId && item.relatedProductId !== productId) {
      return false;
    }
    return true;
  });
}

export interface AdminKpiSummary {
  totalProducts: number;
  publishedProducts: number;
  draftProducts: number;
  pendingProducts: number;
  totalQuestions: number;
  approvedQuestions: number;
  publishedQuestions: number;
  questionsNeedingReview: number;
  pendingLearning: number;
  totalPendingQueue: number;
}

export function computeAdminKpis(state: Pick<ContentStoreState, 'products' | 'questions' | 'learningMaterials'>): AdminKpiSummary {
  const totalProducts = state.products.length;
  const publishedProducts = state.products.filter((p) => p.contentStatus === 'Published').length;
  const draftProducts = state.products.filter((p) => p.contentStatus === 'Draft').length;
  const pendingProducts = state.products.filter((p) => p.contentStatus === 'Pending Review').length;

  const totalQuestions = state.questions.length;
  const approvedQuestions = state.questions.filter(
    (q) => q.contentStatus === 'Approved' || q.contentStatus === 'Published'
  ).length;
  const publishedQuestions = state.questions.filter((q) => q.contentStatus === 'Published').length;
  const questionsNeedingReview = state.questions.filter(
    (q) => q.contentStatus === 'Pending Review' || Boolean(q.needsResubmission)
  ).length;

  const pendingLearning = state.learningMaterials.filter(
    (m) => m.contentStatus === 'Pending Review'
  ).length;

  return {
    totalProducts,
    publishedProducts,
    draftProducts,
    pendingProducts,
    totalQuestions,
    approvedQuestions,
    publishedQuestions,
    questionsNeedingReview,
    pendingLearning,
    totalPendingQueue:
      pendingProducts +
      state.questions.filter((q) => q.contentStatus === 'Pending Review').length +
      pendingLearning,
  };
}

export interface ProductDraftInput {
  name: string;
  nameEn?: string;
  category: ProductCategoryId;
  brandFa: string;
  brandEn?: string;
  skuCode?: string;
  shortDescription: string;
  description: string;
  features: string[];
  ingredients?: string[];
  storageConditions?: string;
}

export function validateProductInput(input: ProductDraftInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.name.trim()) {
    errors.name = 'نام محصول الزامی است.';
  }
  if (!input.brandFa.trim()) {
    errors.brandFa = 'نام برند الزامی است.';
  }
  if (!input.shortDescription.trim()) {
    errors.shortDescription = 'توضیح کوتاه محصول الزامی است.';
  }
  if (!input.description.trim()) {
    errors.description = 'توضیحات کامل محصول الزامی است.';
  }
  if (input.features.filter((f) => f.trim().length > 0).length === 0) {
    errors.features = 'حداقل یک ویژگی کلیدی وارد کنید.';
  }
  return errors;
}

export interface QuestionDraftInput {
  questionText: string;
  questionType: QuestionType;
  relatedProductId: string;
  options: QuestionOption[];
  correctAnswer: string;
  correctOptionIds?: string[];
  matchingPairs?: MatchingPair[];
  explanation: string;
  educationalObjective: string;
  contentSource: string;
  sourceVerified: boolean;
}

/**
 * Validates all 5 question types and enforces verified source, answer, and explanation rules.
 */
export function validateQuestionInput(
  input: QuestionDraftInput,
  requireSourceVerification = true
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.questionText.trim()) {
    errors.questionText = 'متن سؤال الزامی است.';
  }
  if (!input.relatedProductId.trim()) {
    errors.relatedProductId = 'انتخاب محصول مرتبط الزامی است.';
  }
  if (!input.explanation.trim()) {
    errors.explanation = 'توضیح پاسخ صحیح الزامی است.';
  }
  if (!input.educationalObjective.trim()) {
    errors.educationalObjective = 'هدف آموزشی سؤال را مشخص کنید.';
  }
  if (!input.contentSource.trim()) {
    errors.contentSource = 'درج منبع معتبر محتوا برای هر سؤال الزامی است.';
  } else if (requireSourceVerification && !input.sourceVerified) {
    errors.sourceVerified = 'تأیید صحت منبع محتوا قبل از ثبت ضروری است.';
  }

  const filledOptions = input.options.filter((o) => o.text.trim().length > 0);

  if (input.questionType === 'multiple_choice') {
    if (filledOptions.length < 2 || filledOptions.length > 5) {
      errors.options = 'سؤال چندگزینه‌ای باید بین ۲ تا ۵ گزینه غیرخالی داشته باشد.';
    }
    const validIds = new Set(filledOptions.map((o) => o.id));
    if (!input.correctAnswer || !validIds.has(input.correctAnswer)) {
      errors.correctAnswer = 'یکی از گزینه‌های معتبر را به‌عنوان پاسخ صحیح انتخاب کنید.';
    }
  } else if (input.questionType === 'true_false') {
    if (input.correctAnswer !== 'true' && input.correctAnswer !== 'false') {
      errors.correctAnswer = 'پاسخ صحیح (درست یا نادرست) را انتخاب کنید.';
    }
  } else if (input.questionType === 'select_all') {
    if (filledOptions.length < 2 || filledOptions.length > 5) {
      errors.options = 'این نوع سؤال باید بین ۲ تا ۵ گزینه داشته باشد.';
    }
    const validIds = new Set(filledOptions.map((o) => o.id));
    const selected = (input.correctOptionIds ?? []).filter((id) => validIds.has(id));
    if (selected.length === 0) {
      errors.correctAnswer = 'حداقل یک گزینه صحیح انتخاب کنید.';
    }
  } else if (input.questionType === 'matching') {
    const validPairs = (input.matchingPairs ?? []).filter(
      (p) => p.prompt.trim().length > 0 && p.match.trim().length > 0
    );
    if (validPairs.length < 2) {
      errors.matchingPairs = 'برای سؤال تطبیقی، حداقل ۲ جفت کامل وارد کنید.';
    }
  } else if (input.questionType === 'fill_blank') {
    if (!input.correctAnswer.trim()) {
      errors.correctAnswer = 'پاسخ صحیح جای خالی الزامی است.';
    }
  }

  return errors;
}

export interface LearningDraftInput {
  title: string;
  shortDescription: string;
  mainContent: string;
  relatedProductId: string;
  estimatedReadMinutes: number;
  learningObjectives: string[];
}

export function validateLearningMaterialInput(
  input: LearningDraftInput
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.title.trim()) {
    errors.title = 'عنوان محتوای آموزشی الزامی است.';
  }
  if (!input.shortDescription.trim()) {
    errors.shortDescription = 'توضیح کوتاه الزامی است.';
  }
  if (!input.mainContent.trim()) {
    errors.mainContent = 'متن اصلی آموزش الزامی است.';
  }
  if (!input.relatedProductId.trim()) {
    errors.relatedProductId = 'محصول مرتبط را انتخاب کنید.';
  }
  if (!Number.isFinite(input.estimatedReadMinutes) || input.estimatedReadMinutes < 1) {
    errors.estimatedReadMinutes = 'زمان مطالعه باید حداقل ۱ دقیقه باشد.';
  }
  if (input.learningObjectives.filter((o) => o.trim().length > 0).length === 0) {
    errors.learningObjectives = 'حداقل یک هدف آموزشی ثبت کنید.';
  }
  return errors;
}
