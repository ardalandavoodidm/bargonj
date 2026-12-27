import assert from 'node:assert/strict';
import test from 'node:test';
import * as path from 'node:path';
import {
  createSignedMediaToken,
  detectFileSignature,
  generateSafeStorageKey,
  resolveSafeStoragePath,
  verifySignedMediaToken,
} from './file-security.utils';

test('detects genuine magic bytes for JPEG, PNG, WebP, PDF, and MP4', () => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.deepEqual(detectFileSignature(jpg, 'photo.jpg'), {
    ok: true,
    fileType: { mime: 'image/jpeg', extension: 'jpg', kind: 'image' },
  });

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.deepEqual(detectFileSignature(png, 'logo.png'), {
    ok: true,
    fileType: { mime: 'image/png', extension: 'png', kind: 'image' },
  });

  const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 ', 'binary');
  assert.deepEqual(detectFileSignature(webp, 'item.webp'), {
    ok: true,
    fileType: { mime: 'image/webp', extension: 'webp', kind: 'image' },
  });

  const pdf = Buffer.from('%PDF-1.7 test document', 'ascii');
  assert.deepEqual(detectFileSignature(pdf, 'guide.pdf'), {
    ok: true,
    fileType: { mime: 'application/pdf', extension: 'pdf', kind: 'document' },
  });

  const mp4 = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
  assert.deepEqual(detectFileSignature(mp4, 'lesson.mp4'), {
    ok: true,
    fileType: { mime: 'video/mp4', extension: 'mp4', kind: 'video' },
  });
});

test('blocks SVG, HTML, scripts, and disguised XSS payloads', () => {
  const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  assert.equal(detectFileSignature(svgPayload, 'fake.png').ok, false);

  const htmlPayload = Buffer.from('<!DOCTYPE html><html><body>xss</body></html>');
  assert.equal(detectFileSignature(htmlPayload, 'doc.pdf').ok, false);

  const exeName = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(detectFileSignature(exeName, 'shell.php').ok, false);
});

test('prevents path traversal and enforces UUID storage keys', () => {
  const baseDir = path.resolve('/tmp/bargonj-storage-test');
  const key = generateSafeStorageKey('products', 'webp');
  const safePath = resolveSafeStoragePath(baseDir, key);
  assert.equal(safePath.startsWith(baseDir + path.sep), true);

  assert.throws(() => resolveSafeStoragePath(baseDir, '../../etc/passwd'));
  assert.throws(() => resolveSafeStoragePath(baseDir, 'products/../../secret.txt'));
});

test('issues and verifies short-lived HMAC signed URL tokens with tamper protection', () => {
  const secret = 'unit-test-storage-signing-secret-32-chars-minimum!';
  const { token } = createSignedMediaToken({
    assetId: '11111111-1111-4111-8111-111111111111',
    companyId: '22222222-2222-4222-8222-222222222222',
    expiresInSeconds: 300,
    secret,
  });

  const valid = verifySignedMediaToken(token, secret);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.assetId, '11111111-1111-4111-8111-111111111111');
  }

  const tampered = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');
  assert.equal(verifySignedMediaToken(tampered, secret).ok, false);
  assert.equal(verifySignedMediaToken(token, 'wrong-secret-key-wrong-secret-key!!').ok, false);
});
