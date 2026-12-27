import assert from 'node:assert/strict';
import test from 'node:test';
import { BARGONJ_DEMO_DATASET } from '../data/demoData.ts';
import { SEED_LEARNING_MATERIALS, SEED_QUESTIONS } from '../data/adminSeedData.ts';
import {
  isValidContentStatus,
  isValidFirestoreId,
  isValidUserRole,
  mapAuthErrorToPersian,
  resolveDataModeErrorBehavior,
  sanitizeFirestoreId,
  stripUndefinedDeep,
  validateLearningMaterialForFirestore,
  validateProductForFirestore,
  validateQuestionForFirestore,
  validateStorageUpload,
} from './firebaseValidation.ts';

test('isValidFirestoreId accepts safe IDs and rejects slashes/empty/oversized IDs', () => {
  assert.equal(isValidFirestoreId('prod-kalleh-01'), true);
  assert.equal(isValidFirestoreId('Q-101'), true);
  assert.equal(isValidFirestoreId(''), false);
  assert.equal(isValidFirestoreId('a/b'), false);
  assert.equal(isValidFirestoreId('bad id with spaces'), false);
  assert.equal(isValidFirestoreId('x'.repeat(129)), false);
});

test('sanitizeFirestoreId removes unsafe characters cleanly', () => {
  assert.equal(sanitizeFirestoreId('prod/test image!.png'), 'prod-test-image-.png');
  assert.equal(sanitizeFirestoreId('   ').startsWith('id-'), true);
});

test('role and content status validators match security rules enums', () => {
  assert.equal(isValidUserRole('employee'), true);
  assert.equal(isValidUserRole('content_manager'), true);
  assert.equal(isValidUserRole('admin'), true);
  assert.equal(isValidUserRole('superadmin'), false);

  assert.equal(isValidContentStatus('Draft'), true);
  assert.equal(isValidContentStatus('Pending Review'), true);
  assert.equal(isValidContentStatus('Published'), true);
  assert.equal(isValidContentStatus('Deleted'), false);
});

test('validateStorageUpload enforces MIME type and size boundaries', () => {
  assert.equal(
    validateStorageUpload('products', { name: 'a.jpg', type: 'image/jpeg', size: 1024 * 1024 }).valid,
    true
  );
  assert.equal(
    validateStorageUpload('products', { name: 'a.svg', type: 'image/svg+xml', size: 500 }).valid,
    false
  );
  assert.equal(
    validateStorageUpload('avatars', { name: 'a.png', type: 'image/png', size: 3 * 1024 * 1024 }).valid,
    false
  );
  assert.equal(
    validateStorageUpload('videos', { name: 'v.mp4', type: 'video/mp4', size: 10 * 1024 * 1024 }).valid,
    true
  );
  assert.equal(
    validateStorageUpload('videos', { name: 'v.mp4', type: 'video/mp4', size: 60 * 1024 * 1024 }).valid,
    false
  );
});

test('all seeded demo products, questions, and learning materials pass Firestore validation', () => {
  for (const product of BARGONJ_DEMO_DATASET.products) {
    assert.deepEqual(validateProductForFirestore(product), []);
  }
  for (const question of SEED_QUESTIONS) {
    assert.deepEqual(validateQuestionForFirestore(question), []);
  }
  for (const material of SEED_LEARNING_MATERIALS) {
    assert.deepEqual(validateLearningMaterialForFirestore(material), []);
  }
});

test('stripUndefinedDeep removes undefined keys without mutating arrays', () => {
  const input = { a: 1, b: undefined, c: { d: 'ok', e: undefined }, arr: [1, { x: undefined, y: 2 }] };
  assert.deepEqual(stripUndefinedDeep(input), { a: 1, c: { d: 'ok' }, arr: [1, { y: 2 }] });
});

test('production mode never silently falls back to demo mode on error', () => {
  assert.equal(resolveDataModeErrorBehavior('production'), 'show_explicit_error');
  assert.equal(resolveDataModeErrorBehavior('demo'), 'local_demo');
});

test('mapAuthErrorToPersian returns helpful Persian message for disabled email/password auth', () => {
  const msg = mapAuthErrorToPersian('auth/operation-not-allowed');
  assert.equal(msg.includes('Firebase Console'), true);
});
