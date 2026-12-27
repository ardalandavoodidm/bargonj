/**
 * Enterprise 6-Role RBAC & Organizational Scope Matrix (Backend Source of Truth).
 */

export type AppRole =
  | 'super_admin'
  | 'org_admin'
  | 'content_manager'
  | 'approver'
  | 'training_manager'
  | 'employee';

export type Permission =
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

export const ALL_ROLES: readonly AppRole[] = [
  'super_admin',
  'org_admin',
  'content_manager',
  'approver',
  'training_manager',
  'employee',
];

export const ADMIN_2FA_REQUIRED_ROLES: readonly AppRole[] = ['super_admin', 'org_admin'];

export const ROLE_RANK: Record<AppRole, number> = {
  super_admin: 100,
  org_admin: 80,
  approver: 60,
  training_manager: 55,
  content_manager: 50,
  employee: 10,
};

export const ROLE_PERMISSIONS: Record<AppRole, readonly Permission[]> = {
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

export function isValidAppRole(value: unknown): value is AppRole {
  return typeof value === 'string' && (ALL_ROLES as readonly string[]).includes(value);
}

export function hasPermission(role: AppRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canAssignTargetRole(actorRole: AppRole, targetRole: AppRole): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorRole === 'org_admin') {
    // org_admin cannot create or escalate to super_admin or another org_admin
    return targetRole !== 'super_admin' && targetRole !== 'org_admin';
  }
  return false;
}

export interface OrgScope {
  companyId?: string | null;
  branchId?: string | null;
  unitId?: string | null;
  department?: string | null;
}

/**
 * Checks whether `actor` may read/manage `target` within organizational scope.
 * - super_admin has global cross-organization scope.
 * - org_admin and training_manager are constrained by the narrowest assigned scope
 *   (companyId -> branchId -> unitId -> department).
 */
export function isWithinOrgScope(
  actorRole: AppRole,
  actorScope: OrgScope,
  targetScope: OrgScope,
): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorScope.companyId && actorScope.companyId !== targetScope.companyId) {
    return false;
  }
  if (actorScope.branchId && actorScope.branchId !== targetScope.branchId) {
    return false;
  }
  if (actorScope.unitId && actorScope.unitId !== targetScope.unitId) {
    return false;
  }
  if (
    actorScope.department &&
    actorScope.department !== 'general' &&
    actorScope.department !== targetScope.department
  ) {
    return false;
  }
  return true;
}

export function isAdminRoleRequiring2Fa(role: AppRole): boolean {
  return ADMIN_2FA_REQUIRED_ROLES.includes(role);
}
