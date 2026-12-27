/**
 * Server-side Content Governance Workflow, Concurrency & Multi-Tenant Utilities.
 * Zero external dependencies so unit tests run directly without Nest/Prisma boot.
 */

import type { AppRole } from '../rbac/rbac.constants';

export type WorkflowStatus =
  | 'Draft'
  | 'PendingReview'
  | 'NeedsRevision'
  | 'Approved'
  | 'Published'
  | 'Archived';

export const ALLOWED_TRANSITIONS: Record<WorkflowStatus, readonly WorkflowStatus[]> = {
  Draft: ['PendingReview', 'Archived'],
  PendingReview: ['Approved', 'NeedsRevision', 'Draft', 'Archived'],
  NeedsRevision: ['PendingReview', 'Draft', 'Archived'],
  Approved: ['Published', 'NeedsRevision', 'Archived'],
  Published: ['NeedsRevision', 'Archived'],
  Archived: ['Draft'],
};

const PUBLISH_ROLES: readonly AppRole[] = ['super_admin', 'approver'];
const APPROVE_ROLES: readonly AppRole[] = ['super_admin', 'approver'];
const ARCHIVE_ROLES: readonly AppRole[] = ['super_admin', 'org_admin', 'approver'];
const SUBMIT_ROLES: readonly AppRole[] = ['super_admin', 'org_admin', 'content_manager', 'approver'];

export interface TransitionEvaluation {
  ok: boolean;
  code?: 'INVALID_TRANSITION' | 'FORBIDDEN' | 'SOURCE_REQUIRED' | 'COMMENT_REQUIRED';
  message?: string;
}

export function evaluateContentTransition(params: {
  currentStatus: WorkflowStatus;
  nextStatus: WorkflowStatus;
  actorRole: AppRole;
  requireSourceVerification: boolean;
  sourceVerified: boolean;
  contentSource?: string | null;
  comment?: string | null;
}): TransitionEvaluation {
  const {
    currentStatus,
    nextStatus,
    actorRole,
    requireSourceVerification,
    sourceVerified,
    contentSource,
    comment,
  } = params;

  if (currentStatus === nextStatus) {
    return {
      ok: false,
      code: 'INVALID_TRANSITION',
      message: 'محتوا هم‌اکنون در همین وضعیت قرار دارد.',
    };
  }

  // Explicitly block publishing unapproved content.
  if (nextStatus === 'Published' && currentStatus !== 'Approved') {
    return {
      ok: false,
      code: 'INVALID_TRANSITION',
      message: 'انتشار محتوای تأییدنشده مجاز نیست. محتوا ابتدا باید به وضعیت «تأییدشده» برسد.',
    };
  }

  if (!ALLOWED_TRANSITIONS[currentStatus].includes(nextStatus)) {
    return {
      ok: false,
      code: 'INVALID_TRANSITION',
      message: `تغییر وضعیت از «${currentStatus}» به «${nextStatus}» مجاز نیست.`,
    };
  }

  if (nextStatus === 'PendingReview' && !SUBMIT_ROLES.includes(actorRole)) {
    return {
      ok: false,
      code: 'FORBIDDEN',
      message: 'شما مجوز ارسال محتوا برای بررسی را ندارید.',
    };
  }

  if (nextStatus === 'Approved' && !APPROVE_ROLES.includes(actorRole)) {
    return {
      ok: false,
      code: 'FORBIDDEN',
      message: 'تأیید محتوا فقط توسط نقش تأییدکننده یا مدیر ارشد مجاز است.',
    };
  }

  if (nextStatus === 'Published' && !PUBLISH_ROLES.includes(actorRole)) {
    return {
      ok: false,
      code: 'FORBIDDEN',
      message: 'انتشار محتوا فقط توسط نقش تأییدکننده یا مدیر ارشد مجاز است.',
    };
  }

  if (nextStatus === 'Archived' && !ARCHIVE_ROLES.includes(actorRole)) {
    return {
      ok: false,
      code: 'FORBIDDEN',
      message: 'بایگانی محتوا خارج از اختیارات نقش شماست.',
    };
  }

  if (nextStatus === 'NeedsRevision') {
    if (!APPROVE_ROLES.includes(actorRole) && actorRole !== 'org_admin') {
      return {
        ok: false,
        code: 'FORBIDDEN',
        message: 'بازگشت محتوا برای اصلاح فقط توسط تأییدکننده یا مدیر مجاز است.',
      };
    }
    if (!comment || comment.trim().length < 3) {
      return {
        ok: false,
        code: 'COMMENT_REQUIRED',
        message: 'برای بازگشت محتوا جهت اصلاح، ثبت توضیح اصلاحی الزامی است.',
      };
    }
  }

  if (
    requireSourceVerification &&
    (nextStatus === 'Approved' || nextStatus === 'Published') &&
    (!sourceVerified || !contentSource || contentSource.trim().length < 2)
  ) {
    return {
      ok: false,
      code: 'SOURCE_REQUIRED',
      message: 'طبق سیاست سازمان، پیش از تأیید یا انتشار باید منبع محتوا ثبت و تأیید شود.',
    };
  }

  return { ok: true };
}

/**
 * Editing an already-Approved or Published item moves it back to PendingReview
 * so unreviewed changes never silently go live.
 */
export function resolveStatusAfterContentEdit(currentStatus: WorkflowStatus): WorkflowStatus {
  if (currentStatus === 'Published' || currentStatus === 'Approved') {
    return 'PendingReview';
  }
  return currentStatus;
}

/**
 * Multi-tenant resolution helpers.
 */
export interface TenantActor {
  role: AppRole;
  companyId?: string | null;
}

export function resolveReadTenantId(
  actor: TenantActor,
  requestedCompanyId?: string | null,
): { ok: true; companyId: string | undefined } | { ok: false; message: string } {
  if (actor.role === 'super_admin') {
    return { ok: true, companyId: requestedCompanyId ?? undefined };
  }
  if (!actor.companyId) {
    return { ok: false, message: 'حساب شما به هیچ شرکتی (Tenant) متصل نیست.' };
  }
  if (requestedCompanyId && requestedCompanyId !== actor.companyId) {
    return { ok: false, message: 'دسترسی به داده‌های شرکت دیگر مجاز نیست.' };
  }
  return { ok: true, companyId: actor.companyId };
}

export function resolveWriteTenantId(
  actor: TenantActor,
  requestedCompanyId?: string | null,
): { ok: true; companyId: string | null } | { ok: false; message: string } {
  if (actor.role === 'super_admin') {
    return { ok: true, companyId: requestedCompanyId ?? actor.companyId ?? null };
  }
  if (!actor.companyId) {
    return { ok: false, message: 'حساب شما به هیچ شرکتی متصل نیست.' };
  }
  if (requestedCompanyId && requestedCompanyId !== actor.companyId) {
    return { ok: false, message: 'ثبت داده در شرکت دیگر مجاز نیست.' };
  }
  return { ok: true, companyId: actor.companyId };
}

export function isRecordInTenant(
  actor: TenantActor,
  recordCompanyId?: string | null,
): boolean {
  if (actor.role === 'super_admin') return true;
  if (!actor.companyId) return false;
  return recordCompanyId === actor.companyId;
}

/**
 * Optimistic concurrency guard: verifies client's expectedVersion matches DB versionNumber.
 */
export function isVersionMatch(currentVersion: number, expectedVersion?: number): boolean {
  if (expectedVersion === undefined) return true;
  return Number.isInteger(expectedVersion) && currentVersion === expectedVersion;
}

/**
 * Allowlisted sorting resolver to block arbitrary Prisma orderBy field injection.
 */
export function resolveSafeSort(params: {
  sortBy?: string;
  sortOrder?: string;
  allowedFields: readonly string[];
  defaultField: string;
  defaultOrder?: 'asc' | 'desc';
}): Record<string, 'asc' | 'desc'> {
  const field =
    params.sortBy && params.allowedFields.includes(params.sortBy)
      ? params.sortBy
      : params.defaultField;
  const order: 'asc' | 'desc' =
    params.sortOrder === 'asc' || params.sortOrder === 'desc'
      ? params.sortOrder
      : params.defaultOrder ?? 'desc';
  return { [field]: order };
}
