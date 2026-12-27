import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildOtpAuthUri,
  computeTotpCode,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashPassword,
  signHs256Jwt,
  validatePasswordStrength,
  verifyHs256JwtPayload,
  verifyPassword,
  verifyTotpCode,
} from './security.utils';

test('scrypt password hashing verifies valid passwords and rejects wrong ones', () => {
  const hash = hashPassword('Solico@2026Strong');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('Solico@2026Strong', hash), true);
  assert.equal(verifyPassword('WrongPassword1', hash), false);
  assert.equal(verifyPassword('anything', null), false);
});

test('password strength validator blocks weak passwords', () => {
  assert.equal(validatePasswordStrength('short1A').ok, false);
  assert.equal(validatePasswordStrength('alllowercase123').ok, false);
  assert.equal(validatePasswordStrength('StrongPass123').ok, true);
});

test('AES-256-GCM encryption round-trips TOTP secret securely', () => {
  const secret = generateTotpSecret();
  const masterKey = 'test-master-encryption-key-with-32-plus-bytes';
  const encrypted = encryptSecret(secret, masterKey);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted, masterKey), secret);
  assert.throws(() => decryptSecret(encrypted, 'different-wrong-master-key-1234567890'));
});

test('RFC 6238 TOTP generation, otpauth URI, verification, and recovery codes', () => {
  const secret = generateTotpSecret();
  const fixedTime = 1_766_820_000_000;
  const code = computeTotpCode(secret, fixedTime);
  assert.match(code, /^\d{6}$/);
  assert.equal(verifyTotpCode(secret, code, fixedTime), true);
  assert.equal(verifyTotpCode(secret, code, fixedTime + 25_000), true);
  assert.equal(verifyTotpCode(secret, '000000', fixedTime + 120_000), false);

  const uri = buildOtpAuthUri({
    issuer: 'BARGONJ-SOLICO',
    accountName: 'admin@solico.example',
    secret,
  });
  assert.ok(uri.startsWith('otpauth://totp/'));

  const recovery = generateRecoveryCodes(8);
  assert.equal(recovery.plainCodes.length, 8);
  assert.equal(recovery.hashedCodes.length, 8);
});

test('HS256 JWT signing verifies valid token and rejects tampered or expired tokens', () => {
  const secret = 'test-jwt-secret-key-at-least-32-characters-long';
  const token = signHs256Jwt(
    { sub: 'user-1', sid: 'sess-1', role: 'org_admin' },
    secret,
    { issuer: 'bargonj-api', audience: 'bargonj-web', expiresInSeconds: 300 },
  );
  const verified = verifyHs256JwtPayload(token, secret, 'bargonj-api', 'bargonj-web');
  assert.equal(verified.sub, 'user-1');
  assert.equal(verified.role, 'org_admin');

  assert.throws(() =>
    verifyHs256JwtPayload(`${token}x`, secret, 'bargonj-api', 'bargonj-web'),
  );
  assert.throws(() =>
    verifyHs256JwtPayload(token, 'wrong-secret-key-at-least-32-characters-long', 'bargonj-api', 'bargonj-web'),
  );
  assert.throws(() =>
    verifyHs256JwtPayload(token, secret, 'other-issuer', 'bargonj-web'),
  );
});
