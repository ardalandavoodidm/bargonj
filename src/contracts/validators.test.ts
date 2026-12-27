import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isIsoDate,
  isSafeUrl,
  isUuid,
  isValidContentStatus,
  isValidUserRole,
  validateApiErrorEnvelope,
  validateApiSuccessEnvelope,
  validateArrayOf,
  validateProductSummary,
} from './validators';

test('primitive runtime validators enforce UUID, ISO date, URL safety, and enums', () => {
  assert.equal(isUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuid('not-a-uuid'), false);

  assert.equal(isIsoDate('2026-12-26'), true);
  assert.equal(isIsoDate('26-12-2026'), false);

  assert.equal(isSafeUrl('https://bargonj.example.com/img.png'), true);
  assert.equal(isSafeUrl('/assets/logo.png'), true);
  assert.equal(isSafeUrl('//evil.example.com/x.png'), false);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);

  assert.equal(isValidUserRole('admin'), true);
  assert.equal(isValidUserRole('superadmin'), false);

  assert.equal(isValidContentStatus('Published'), true);
  assert.equal(isValidContentStatus('Deleted'), false);
});

test('API envelope validators accept well-formed success/error responses and reject malformed ones', () => {
  const validSuccess = {
    success: true,
    data: [{ id: 'p-1', name: 'شیر پاستوریزه', contentStatus: 'Published', image: '/img/milk.png' }],
    meta: { requestId: 'req-123', timestamp: '2026-12-26T00:00:00.000Z', apiVersion: 'v1' },
  };
  const checked = validateApiSuccessEnvelope(validSuccess, validateArrayOf(validateProductSummary));
  assert.equal(checked.ok, true);

  const badUrlPayload = {
    ...validSuccess,
    data: [{ id: 'p-1', name: 'شیر', contentStatus: 'Published', image: 'javascript:alert(1)' }],
  };
  const badCheck = validateApiSuccessEnvelope(badUrlPayload, validateArrayOf(validateProductSummary));
  assert.equal(badCheck.ok, false);

  assert.equal(
    validateApiErrorEnvelope({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'نشست نامعتبر است' },
    }),
    true
  );
  assert.equal(validateApiErrorEnvelope({ success: false, message: 'oops' }), false);
});
