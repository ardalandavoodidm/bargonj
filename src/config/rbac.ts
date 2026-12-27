/**
 * Enterprise 6-Role RBAC & Organizational Scope Definitions (Frontend Mirror).
 * NOTE: Frontend checks improve UX only; authoritative enforcement always lives in NestJS backend.
 */

import type { UserRole } from '../types/domain';

export type EnterpriseRole =
  | 'super_admin'
  | 'org_admin'
  | 'content_manager'
  | 'approver'
  | 'training_manager'
  | 'employee';

export type EnterprisePermission =
  | 'admin:panel'
  | 'users:read'
  | 'users:manage'
  | 'users:bulk_import'
  | 'users:invite'
  | 'users:assign_role'
  | 'users:assign_super_admin'
  | 'users:deactivate'
  | 'content:read_drafts'
  | 'content:edit'
  | 'content:submit'
  | 'content:approve'
  | 'content:publish'
  | 'training:manage'
  | 'competitions:manage'
  | 'qa:manage'
  | 'audit:read'
  | 'migration:read'
  | 'settings:manage';

export type EmploymentStatus =
  | 'pending_review'
  | 'active'
  | 'on_leave'
  | 'suspended'
  | 'inactive'
  | 'terminated';

export interface OrgScope {
  companyId?: string | null;
  branchId?: string | null;
  unitId?: string | null;
  department?: string | null;
}

export interface EnterpriseRoleMeta {
  id: EnterpriseRole;
  labelFa: string;
  shortLabelFa: string;
  descriptionFa: string;
  requires2Fa: boolean;
}

export const ENTERPRISE_ROLE_META: Record<EnterpriseRole, EnterpriseRoleMeta> = {
  super_admin: {
    id: 'super_admin',
    labelFa: 'مدیر ارشد سیستم',
    shortLabelFa: 'مدیر ارشد',
    descriptionFa: 'دسترسی کامل به کل سازمان، نقش‌ها، تنظیمات و ممیزی',
    requires2Fa: true,
  },
  org_admin: {
    id: 'org_admin',
    labelFa: 'مدیر سازمان',
    shortLabelFa: 'مدیر سازمان',
    descriptionFa: 'مدیریت کارکنان و عملیات در محدوده شرکت/شعبه/واحد اختصاص‌یافته',
    requires2Fa: true,
  },
  approver: {
    id: 'approver',
    labelFa: 'تأییدکننده محتوا',
    shortLabelFa: 'تأییدکننده',
    descriptionFa: 'بازبینی، تأیید و انتشار محتوای آموزشی و بانک سؤال',
    requires2Fa: false,
  },
  training_manager: {
    id: 'training_manager',
    labelFa: 'مدیر آموزش',
    shortLabelFa: 'مدیر آموزش',
    descriptionFa: 'مدیریت مسیرهای یادگیری، رقابت‌ها، کمپین‌ها و گزارش کارکنان محدوده خود',
    requires2Fa: false,
  },
  content_manager: {
    id: 'content_manager',
    labelFa: 'مدیر محتوا',
    shortLabelFa: 'مدیر محتوا',
    descriptionFa: 'ایجاد و ویرایش پیش‌نویس محصولات، مطالب آموزشی و سؤالات',
    requires2Fa: false,
  },
  employee: {
    id: 'employee',
    labelFa: 'کارمند',
    shortLabelFa: 'کارمند',
    descriptionFa: 'دسترسی به کتابخانه منتشرشده، بازی‌ها، یادگیری و کیف‌پول شخصی',
    requires2Fa: false,
  },
};

export const ENTERPRISE_ROLE_OPTIONS: EnterpriseRoleMeta[] = Object.values(ENTERPRISE_ROLE_META);

export const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  pending_review: 'در انتظار بررسی',
  active: 'فعال',
  on_leave: 'مرخصی',
  suspended: 'تعلیق‌شده',
  inactive: 'غیرفعال',
  terminated: 'قطع همکاری',
};

export const ROLE_PERMISSIONS_MAP: Record<EnterpriseRole, readonly EnterprisePermission[]> = {
  super_admin: [
    'admin:panel',
    'users:read',
    'users:manage',
    'users:bulk_import',
    'users:invite',
    'users:assign_role',
    'users:assign_super_admin',
    'users:deactivate',
    'content:read_drafts',
    'content:edit',
    'content:submit',
    'content:approve',
    'content:publish',
    'training:manage',
    'competitions:manage',
    'qa:manage',
    'audit:read',
    'migration:read',
    'settings:manage',
  ],
  org_admin: [
    'admin:panel',
    'users:read',
    'users:manage',
    'users:bulk_import',
    'users:invite',
    'users:assign_role',
    'users:deactivate',
    'content:read_drafts',
    'training:manage',
    'competitions:manage',
    'qa:manage',
    'audit:read',
  ],
  approver: [
    'admin:panel',
    'content:read_drafts',
    'content:approve',
    'content:publish',
    'qa:manage',
  ],
  training_manager: [
    'admin:panel',
    'users:read',
    'content:read_drafts',
    'training:manage',
    'competitions:manage',
    'qa:manage',
  ],
  content_manager: [
    'admin:panel',
    'content:read_drafts',
    'content:edit',
    'content:submit',
  ],
  employee: [],
};

export function normalizeToEnterpriseRole(role: string | undefined | null): EnterpriseRole {
  if (role === 'admin' || role === 'super_admin') return 'super_admin';
  if (
    role === 'org_admin' ||
    role === 'content_manager' ||
    role === 'approver' ||
    role === 'training_manager'
  ) {
    return role;
  }
  return 'employee';
}

/** Maps 6-role enterprise model back to legacy 3-role UI helper ONLY for pre-existing demo components. */
export function toLegacyUiRole(role: EnterpriseRole): UserRole {
  if (role === 'super_admin' || role === 'org_admin') return 'admin';
  if (role === 'content_manager' || role === 'approver' || role === 'training_manager') {
    return 'content_manager';
  }
  return 'employee';
}

export function hasEnterprisePermission(
  role: EnterpriseRole | undefined | null,
  permission: EnterprisePermission
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS_MAP[role].includes(permission);
}

export function canAssignRole(actorRole: EnterpriseRole, targetRole: EnterpriseRole): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorRole === 'org_admin') {
    return targetRole !== 'super_admin' && targetRole !== 'org_admin';
  }
  return false;
}

export function isWithinOrgScope(
  actorRole: EnterpriseRole,
  actorScope: OrgScope,
  targetScope: OrgScope
): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorScope.companyId && actorScope.companyId !== targetScope.companyId) return false;
  if (actorScope.branchId && actorScope.branchId !== targetScope.branchId) return false;
  if (actorScope.unitId && actorScope.unitId !== targetScope.unitId) return false;
  if (
    actorScope.department &&
    actorScope.department !== 'general' &&
    actorScope.department !== targetScope.department
  ) {
    return false;
  }
  return true;
}

/**
 * Pure policy check for strict Demo vs Production isolation.
 * In Production (or API mode), Demo Role Switcher, Demo Reset, and localStorage fallbacks are strictly disabled.
 */
export function resolveIsolationFlags(params: {
  isProduction: boolean;
  dataSource: 'demo_local' | 'api' | 'firebase_legacy';
}): {
  allowDemoRoleSwitcher: boolean;
  allowDemoReset: boolean;
  allowDemoDataFallback: boolean;
  allowLocalStoragePersistence: boolean;
  requireServerAuth: boolean;
} {
  const isStrictMode = params.isProduction || params.dataSource === 'api';
  return {
    allowDemoRoleSwitcher: !isStrictMode,
    allowDemoReset: !isStrictMode,
    allowDemoDataFallback: !isStrictMode,
    allowLocalStoragePersistence: !isStrictMode,
    requireServerAuth: isStrictMode,
  };
}
