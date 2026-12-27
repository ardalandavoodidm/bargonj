import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateContentTransition,
  isRecordInTenant,
  isVersionMatch,
  resolveReadTenantId,
  resolveSafeSort,
  resolveStatusAfterContentEdit,
  resolveWriteTenantId,
} from './content-workflow.utils';

test('blocks publishing directly from Draft or PendingReview', () => {
  const fromDraft = evaluateContentTransition({
    currentStatus: 'Draft',
    nextStatus: 'Published',
    actorRole: 'super_admin',
    requireSourceVerification: false,
    sourceVerified: true,
    contentSource: 'کاله مرجع رسمی',
  });
  assert.equal(fromDraft.ok, false);
  assert.equal(fromDraft.code, 'INVALID_TRANSITION');

  const fromPending = evaluateContentTransition({
    currentStatus: 'PendingReview',
    nextStatus: 'Published',
    actorRole: 'approver',
    requireSourceVerification: false,
    sourceVerified: true,
    contentSource: 'کاله مرجع رسمی',
  });
  assert.equal(fromPending.ok, false);
  assert.equal(fromPending.code, 'INVALID_TRANSITION');
});

test('enforces role permissions and full Draft -> PendingReview -> Approved -> Published workflow', () => {
  const submit = evaluateContentTransition({
    currentStatus: 'Draft',
    nextStatus: 'PendingReview',
    actorRole: 'content_manager',
    requireSourceVerification: true,
    sourceVerified: false,
  });
  assert.equal(submit.ok, true);

  const cmApprove = evaluateContentTransition({
    currentStatus: 'PendingReview',
    nextStatus: 'Approved',
    actorRole: 'content_manager',
    requireSourceVerification: false,
    sourceVerified: true,
  });
  assert.equal(cmApprove.ok, false);
  assert.equal(cmApprove.code, 'FORBIDDEN');

  const missingSource = evaluateContentTransition({
    currentStatus: 'PendingReview',
    nextStatus: 'Approved',
    actorRole: 'approver',
    requireSourceVerification: true,
    sourceVerified: false,
    contentSource: '',
  });
  assert.equal(missingSource.ok, false);
  assert.equal(missingSource.code, 'SOURCE_REQUIRED');

  const approve = evaluateContentTransition({
    currentStatus: 'PendingReview',
    nextStatus: 'Approved',
    actorRole: 'approver',
    requireSourceVerification: true,
    sourceVerified: true,
    contentSource: 'بروشور رسمی سولیکو ۱۴۰۵',
  });
  assert.equal(approve.ok, true);

  const publish = evaluateContentTransition({
    currentStatus: 'Approved',
    nextStatus: 'Published',
    actorRole: 'approver',
    requireSourceVerification: true,
    sourceVerified: true,
    contentSource: 'بروشور رسمی سولیکو ۱۴۰۵',
  });
  assert.equal(publish.ok, true);
});

test('requires revision comment when returning content for edits', () => {
  const denied = evaluateContentTransition({
    currentStatus: 'PendingReview',
    nextStatus: 'NeedsRevision',
    actorRole: 'approver',
    requireSourceVerification: false,
    sourceVerified: true,
    comment: '',
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'COMMENT_REQUIRED');

  const allowed = evaluateContentTransition({
    currentStatus: 'PendingReview',
    nextStatus: 'NeedsRevision',
    actorRole: 'approver',
    requireSourceVerification: false,
    sourceVerified: true,
    comment: 'لطفا اطلاعات تغذیه ای محصول را اصلاح کنید.',
  });
  assert.equal(allowed.ok, true);
});

test('downgrades Published/Approved content back to PendingReview upon edit', () => {
  assert.equal(resolveStatusAfterContentEdit('Published'), 'PendingReview');
  assert.equal(resolveStatusAfterContentEdit('Approved'), 'PendingReview');
  assert.equal(resolveStatusAfterContentEdit('Draft'), 'Draft');
});

test('enforces optimistic concurrency version checks and allowlisted sorting', () => {
  assert.equal(isVersionMatch(3, 3), true);
  assert.equal(isVersionMatch(4, 3), false);
  assert.equal(isVersionMatch(4, undefined), true);

  assert.deepEqual(
    resolveSafeSort({
      sortBy: 'passwordHash',
      sortOrder: 'asc',
      allowedFields: ['nameFa', 'updatedAt'],
      defaultField: 'updatedAt',
    }),
    { updatedAt: 'asc' },
  );
  assert.deepEqual(
    resolveSafeSort({
      sortBy: 'nameFa',
      sortOrder: 'asc',
      allowedFields: ['nameFa', 'updatedAt'],
      defaultField: 'updatedAt',
    }),
    { nameFa: 'asc' },
  );
});

test('enforces strict multi-tenant isolation across companies', () => {
  const tenantA = { role: 'org_admin' as const, companyId: 'comp-a' };
  const superAdmin = { role: 'super_admin' as const, companyId: null };

  assert.deepEqual(resolveReadTenantId(tenantA, 'comp-a'), { ok: true, companyId: 'comp-a' });
  assert.equal(resolveReadTenantId(tenantA, 'comp-b').ok, false);
  assert.equal(resolveWriteTenantId(tenantA, 'comp-b').ok, false);
  assert.equal(isRecordInTenant(tenantA, 'comp-b'), false);
  assert.equal(isRecordInTenant(tenantA, 'comp-a'), true);
  assert.equal(isRecordInTenant(superAdmin, 'comp-b'), true);
});
