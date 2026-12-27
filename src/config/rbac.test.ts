import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canAssignRole,
  hasEnterprisePermission,
  isWithinOrgScope,
  normalizeToEnterpriseRole,
  resolveIsolationFlags,
  toLegacyUiRole,
} from './rbac';

test('resolveIsolationFlags strictly locks down Demo features in production and API mode', () => {
  const prod = resolveIsolationFlags({ isProduction: true, dataSource: 'api' });
  assert.equal(prod.allowDemoRoleSwitcher, false);
  assert.equal(prod.allowDemoReset, false);
  assert.equal(prod.allowDemoDataFallback, false);
  assert.equal(prod.allowLocalStoragePersistence, false);
  assert.equal(prod.requireServerAuth, true);

  const apiInDev = resolveIsolationFlags({ isProduction: false, dataSource: 'api' });
  assert.equal(apiInDev.allowDemoRoleSwitcher, false);
  assert.equal(apiInDev.allowDemoDataFallback, false);
  assert.equal(apiInDev.requireServerAuth, true);

  const devDemo = resolveIsolationFlags({ isProduction: false, dataSource: 'demo_local' });
  assert.equal(devDemo.allowDemoRoleSwitcher, true);
  assert.equal(devDemo.allowDemoReset, true);
  assert.equal(devDemo.allowLocalStoragePersistence, true);
});

test('frontend RBAC helpers mirror 6 roles and prevent escalation', () => {
  assert.equal(normalizeToEnterpriseRole('admin'), 'super_admin');
  assert.equal(normalizeToEnterpriseRole('unknown'), 'employee');
  assert.equal(toLegacyUiRole('org_admin'), 'admin');
  assert.equal(toLegacyUiRole('approver'), 'content_manager');
  assert.equal(toLegacyUiRole('employee'), 'employee');

  assert.equal(hasEnterprisePermission('approver', 'content:approve'), true);
  assert.equal(hasEnterprisePermission('employee', 'admin:panel'), false);
  assert.equal(canAssignRole('org_admin', 'super_admin'), false);
  assert.equal(canAssignRole('super_admin', 'org_admin'), true);

  assert.equal(
    isWithinOrgScope('org_admin', { branchId: 'b1' }, { branchId: 'b2' }),
    false,
  );
});
