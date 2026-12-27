import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canAssignTargetRole,
  hasPermission,
  isAdminRoleRequiring2Fa,
  isWithinOrgScope,
} from './rbac.constants';

test('6-role RBAC matrix enforces strict least-privilege permissions', () => {
  assert.equal(hasPermission('super_admin', 'users:assign_super_admin'), true);
  assert.equal(hasPermission('super_admin', 'settings:manage'), true);

  assert.equal(hasPermission('org_admin', 'users:manage'), true);
  assert.equal(hasPermission('org_admin', 'users:assign_super_admin'), false);

  assert.equal(hasPermission('approver', 'content:approve'), true);
  assert.equal(hasPermission('approver', 'users:manage'), false);

  assert.equal(hasPermission('training_manager', 'training:manage'), true);
  assert.equal(hasPermission('training_manager', 'content:publish'), false);

  assert.equal(hasPermission('content_manager', 'content:edit'), true);
  assert.equal(hasPermission('content_manager', 'content:publish'), false);

  assert.equal(hasPermission('employee', 'admin:panel'), false);
  assert.equal(hasPermission('employee', 'users:read'), false);
});

test('role assignment blocks privilege escalation', () => {
  assert.equal(canAssignTargetRole('super_admin', 'super_admin'), true);
  assert.equal(canAssignTargetRole('super_admin', 'org_admin'), true);

  assert.equal(canAssignTargetRole('org_admin', 'super_admin'), false);
  assert.equal(canAssignTargetRole('org_admin', 'org_admin'), false);
  assert.equal(canAssignTargetRole('org_admin', 'content_manager'), true);
  assert.equal(canAssignTargetRole('org_admin', 'employee'), true);

  assert.equal(canAssignTargetRole('content_manager', 'employee'), false);
  assert.equal(canAssignTargetRole('employee', 'admin' as never), false);
});

test('organizational scope isolation prevents cross-company, branch, unit, and department access', () => {
  const actorScope = {
    companyId: 'co-solico',
    branchId: 'br-tehran',
    unitId: 'unit-dairy',
    department: 'sales',
  };

  assert.equal(
    isWithinOrgScope('super_admin', actorScope, { companyId: 'co-other', department: 'hr' }),
    true,
  );
  assert.equal(
    isWithinOrgScope('org_admin', actorScope, {
      companyId: 'co-solico',
      branchId: 'br-tehran',
      unitId: 'unit-dairy',
      department: 'sales',
    }),
    true,
  );
  assert.equal(
    isWithinOrgScope('org_admin', actorScope, {
      companyId: 'co-other',
      branchId: 'br-tehran',
      unitId: 'unit-dairy',
      department: 'sales',
    }),
    false,
  );
  assert.equal(
    isWithinOrgScope('org_admin', actorScope, {
      companyId: 'co-solico',
      branchId: 'br-shiraz',
      unitId: 'unit-dairy',
      department: 'sales',
    }),
    false,
  );
  assert.equal(
    isWithinOrgScope('training_manager', actorScope, {
      companyId: 'co-solico',
      branchId: 'br-tehran',
      unitId: 'unit-dairy',
      department: 'marketing',
    }),
    false,
  );
});

test('admin roles require mandatory 2FA', () => {
  assert.equal(isAdminRoleRequiring2Fa('super_admin'), true);
  assert.equal(isAdminRoleRequiring2Fa('org_admin'), true);
  assert.equal(isAdminRoleRequiring2Fa('employee'), false);
  assert.equal(isAdminRoleRequiring2Fa('content_manager'), false);
});
