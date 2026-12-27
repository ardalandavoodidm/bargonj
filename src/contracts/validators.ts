/**
 * Zero-dependency Runtime Validators for shared API contracts and domain records.
 * Guarantees malformed backend payloads never silently corrupt UI state.
 */

import type { ApiErrorResponse, ApiSuccessResponse } from './api';
import type { ContentStatus, Product, Question, UserRole } from '../types/domain';

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const VALID_ROLES = new Set<UserRole>(['employee', 'content_manager', 'admin']);
const VALID_CONTENT_STATUSES = new Set<ContentStatus>([
  'Draft',
  'Pending Review',
  'Approved',
  'Published',
  'Archived',
]);
const VALID_QUESTION_TYPES = new Set<Question['questionType']>([
  'multiple_choice',
  'true_false',
  'select_all',
  'matching',
  'fill_blank',
]);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE_REGEX.test(value);
}

export function isFiniteNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function isValidUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_ROLES.has(value as UserRole);
}

export function isValidContentStatus(value: unknown): value is ContentStatus {
  return typeof value === 'string' && VALID_CONTENT_STATUSES.has(value as ContentStatus);
}

export function isSafeUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateApiSuccessEnvelope<T>(
  payload: unknown,
  dataValidator?: (data: unknown) => ValidationResult<T>
): ValidationResult<ApiSuccessResponse<T>> {
  if (!isRecord(payload)) {
    return { ok: false, error: 'پاسخ سرور ساختار JSON معتبر ندارد.' };
  }
  if (payload.success !== true) {
    return { ok: false, error: 'پاسخ سرور موفق نیست.' };
  }
  if (!isRecord(payload.meta) || !isNonEmptyString(payload.meta.requestId)) {
    return { ok: false, error: 'فراداده پاسخ سرور (meta.requestId) ناقص است.' };
  }
  if (dataValidator) {
    const dataCheck = dataValidator(payload.data);
    if (dataCheck.ok === false) {
      return { ok: false, error: dataCheck.error };
    }
    return {
      ok: true,
      value: {
        success: true,
        data: dataCheck.value,
        meta: payload.meta as unknown as ApiSuccessResponse<T>['meta'],
      },
    };
  }
  return { ok: true, value: payload as unknown as ApiSuccessResponse<T> };
}

export function validateApiErrorEnvelope(payload: unknown): payload is ApiErrorResponse {
  if (!isRecord(payload) || payload.success !== false) return false;
  if (!isRecord(payload.error)) return false;
  return isNonEmptyString(payload.error.code) && isNonEmptyString(payload.error.message);
}

export function validateProductSummary(value: unknown): ValidationResult<Product> {
  if (!isRecord(value)) {
    return { ok: false, error: 'ساختار رکورد محصول نامعتبر است.' };
  }
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.name)) {
    return { ok: false, error: 'شناسه یا نام محصول نامعتبر است.' };
  }
  if (!isValidContentStatus(value.contentStatus)) {
    return { ok: false, error: 'وضعیت انتشار محصول نامعتبر است.' };
  }
  if (value.image !== undefined && value.image !== null && value.image !== '' && !isSafeUrl(value.image)) {
    return { ok: false, error: 'نشانی تصویر محصول غیرمجاز است.' };
  }
  return { ok: true, value: value as unknown as Product };
}

export function validateQuestionRecord(value: unknown): ValidationResult<Question> {
  if (!isRecord(value)) {
    return { ok: false, error: 'ساختار رکورد سؤال نامعتبر است.' };
  }
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.questionText)) {
    return { ok: false, error: 'شناسه یا متن سؤال نامعتبر است.' };
  }
  if (
    typeof value.questionType !== 'string' ||
    !VALID_QUESTION_TYPES.has(value.questionType as Question['questionType'])
  ) {
    return { ok: false, error: 'نوع سؤال نامعتبر است.' };
  }
  if (!isValidContentStatus(value.contentStatus)) {
    return { ok: false, error: 'وضعیت انتشار سؤال نامعتبر است.' };
  }
  return { ok: true, value: value as unknown as Question };
}

export function validateArrayOf<T>(
  itemValidator: (item: unknown) => ValidationResult<T>
): (value: unknown) => ValidationResult<T[]> {
  return (value: unknown) => {
    if (!Array.isArray(value)) {
      return { ok: false, error: 'داده دریافتی باید یک آرایه باشد.' };
    }
    const items: T[] = [];
    for (let i = 0; i < value.length; i += 1) {
      const checked = itemValidator(value[i]);
      if (checked.ok === false) {
        return { ok: false, error: `خطا در ردیف ${i + 1}: ${checked.error}` };
      }
      items.push(checked.value);
    }
    return { ok: true, value: items };
  };
}
