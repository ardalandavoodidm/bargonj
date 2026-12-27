import type { ContentStatus, Product, Question, LearningMaterial, UserRole } from '../types/domain';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const;

export type StorageFolder =
  | 'products'
  | 'learning-materials'
  | 'videos'
  | 'avatars'
  | 'campaigns'
  | 'achievements';

export interface UploadValidationResult {
  valid: boolean;
  error?: string;
}

export function isValidFirestoreId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= 128 &&
    /^[A-Za-z0-9_.:-]+$/.test(id)
  );
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_.:-]+/g, '-').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `id-${Date.now()}`;
}

export function isValidContentStatus(value: string): value is ContentStatus {
  return ['Draft', 'Pending Review', 'Approved', 'Published', 'Archived'].includes(value);
}

export function isValidUserRole(value: string): value is UserRole {
  return value === 'employee' || value === 'content_manager' || value === 'admin';
}

export function validateStorageUpload(
  folder: StorageFolder,
  file: { name: string; type: string; size: number }
): UploadValidationResult {
  if (!file || file.size <= 0) {
    return { valid: false, error: 'فایل انتخاب‌شده خالی است.' };
  }

  if (folder === 'videos') {
    if (!ALLOWED_VIDEO_MIME_TYPES.includes(file.type as (typeof ALLOWED_VIDEO_MIME_TYPES)[number])) {
      return { valid: false, error: 'فرمت ویدیو فقط باید MP4 یا WebM باشد.' };
    }
    if (file.size > 50 * 1024 * 1024) {
      return { valid: false, error: 'حداکثر حجم مجاز برای ویدیو ۵۰ مگابایت است.' };
    }
    return { valid: true };
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return { valid: false, error: 'فرمت تصویر فقط باید JPEG، PNG، WebP یا GIF باشد.' };
  }

  const maxMb = folder === 'avatars' || folder === 'achievements' ? 2 : 5;
  if (file.size > maxMb * 1024 * 1024) {
    return { valid: false, error: `حداکثر حجم مجاز برای این بخش ${maxMb} مگابایت است.` };
  }

  return { valid: true };
}

export interface RecordValidationIssue {
  collection: string;
  id: string;
  message: string;
}

export function validateProductForFirestore(product: Product): RecordValidationIssue[] {
  const issues: RecordValidationIssue[] = [];
  if (!isValidFirestoreId(product.id)) {
    issues.push({ collection: 'products', id: product.id, message: 'شناسه محصول نامعتبر است.' });
  }
  if (!product.name || product.name.trim().length === 0 || product.name.length > 160) {
    issues.push({ collection: 'products', id: product.id, message: 'نام محصول باید بین ۱ تا ۱۶۰ کاراکتر باشد.' });
  }
  if (!product.category || product.category.length > 64) {
    issues.push({ collection: 'products', id: product.id, message: 'دسته‌بندی محصول نامعتبر است.' });
  }
  if (!isValidContentStatus(product.contentStatus)) {
    issues.push({ collection: 'products', id: product.id, message: 'وضعیت انتشار محصول نامعتبر است.' });
  }
  if (product.shortDescription && product.shortDescription.length > 500) {
    issues.push({ collection: 'products', id: product.id, message: 'توضیح کوتاه بیش از ۵۰۰ کاراکتر است.' });
  }
  if (product.description && product.description.length > 4000) {
    issues.push({ collection: 'products', id: product.id, message: 'توضیح کامل بیش از ۴۰۰۰ کاراکتر است.' });
  }
  return issues;
}

export function validateQuestionForFirestore(question: Question): RecordValidationIssue[] {
  const issues: RecordValidationIssue[] = [];
  if (!isValidFirestoreId(question.id)) {
    issues.push({ collection: 'questions', id: question.id, message: 'شناسه سؤال نامعتبر است.' });
  }
  if (!question.questionText || question.questionText.trim().length === 0 || question.questionText.length > 1200) {
    issues.push({ collection: 'questions', id: question.id, message: 'متن سؤال باید بین ۱ تا ۱۲۰۰ کاراکتر باشد.' });
  }
  if (!question.relatedProductId || question.relatedProductId.length > 100) {
    issues.push({ collection: 'questions', id: question.id, message: 'شناسه محصول مرتبط نامعتبر است.' });
  }
  if (!isValidContentStatus(question.contentStatus)) {
    issues.push({ collection: 'questions', id: question.id, message: 'وضعیت انتشار سؤال نامعتبر است.' });
  }
  return issues;
}

export function validateLearningMaterialForFirestore(
  material: LearningMaterial
): RecordValidationIssue[] {
  const issues: RecordValidationIssue[] = [];
  if (!isValidFirestoreId(material.id)) {
    issues.push({ collection: 'learningMaterials', id: material.id, message: 'شناسه محتوای آموزشی نامعتبر است.' });
  }
  if (!material.title || material.title.trim().length === 0 || material.title.length > 200) {
    issues.push({ collection: 'learningMaterials', id: material.id, message: 'عنوان درسنامه باید بین ۱ تا ۲۰۰ کاراکتر باشد.' });
  }
  if (!material.relatedProductId || material.relatedProductId.length > 100) {
    issues.push({ collection: 'learningMaterials', id: material.id, message: 'محصول مرتبط مشخص نشده است.' });
  }
  if (!isValidContentStatus(material.contentStatus)) {
    issues.push({ collection: 'learningMaterials', id: material.id, message: 'وضعیت انتشار درسنامه نامعتبر است.' });
  }
  return issues;
}

export function stripUndefinedDeep<T>(input: T): T {
  if (input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (value !== undefined) {
      output[key] = stripUndefinedDeep(value);
    }
  }
  return output as T;
}

/**
 * Checks whether a demo-mode fallback is ever allowed when production mode encounters an error.
 * Production mode MUST NEVER silently fall back to demo data.
 */
export function resolveDataModeErrorBehavior(mode: 'demo' | 'production'): 'show_explicit_error' | 'local_demo' {
  return mode === 'production' ? 'show_explicit_error' : 'local_demo';
}

export function mapAuthErrorToPersian(code: string | undefined): string {
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'پنجره ورود بسته شد. لطفاً دوباره تلاش کنید.';
    case 'auth/popup-blocked':
      return 'پنجره بازشو توسط مرورگر مسدود شد. اجازه باز شدن پنجره ورود را فعال کنید.';
    case 'auth/operation-not-allowed':
      return 'ورود با ایمیل و رمز عبور هنوز در Firebase Console فعال نشده است. از ورود با گوگل استفاده کنید یا این روش را در کنسول فایربیس فعال نمایید.';
    case 'auth/invalid-email':
      return 'نشانی ایمیل واردشده معتبر نیست.';
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'ایمیل یا رمز عبور نادرست است.';
    case 'auth/email-already-in-use':
      return 'این ایمیل قبلاً ثبت شده است.';
    case 'auth/weak-password':
      return 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
    case 'auth/too-many-requests':
      return 'تعداد تلاش‌های ناموفق زیاد بوده است. چند دقیقه دیگر تلاش کنید.';
    case 'auth/network-request-failed':
      return 'ارتباط با سرور احراز هویت برقرار نشد. اتصال اینترنت را بررسی کنید.';
    default:
      return 'خطا در احراز هویت. لطفاً تنظیمات Firebase Authentication را بررسی کنید.';
  }
}
