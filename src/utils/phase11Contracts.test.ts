import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mapClientContentStatusToServer,
  mapServerCategory,
  mapServerContentStatus,
  mapServerGameHistoryItem,
  mapServerProduct,
  mapServerQuestion,
  sanitizeEnumFilter,
  sanitizeUuidFilter,
} from '../services/repositories/apiMappers.ts';
import {
  dispatchEmailWebhook,
  validateEmailWebhookUrl,
} from '../../backend/src/common/mail/email-delivery.utils.ts';

test('sanitizeUuidFilter strips sentinel "all" and non-UUID values while keeping valid UUIDs', () => {
  const validUuid = '123e4567-e89b-42d3-a456-426614174000';
  assert.equal(sanitizeUuidFilter('all'), undefined);
  assert.equal(sanitizeUuidFilter(' ALL '), undefined);
  assert.equal(sanitizeUuidFilter(''), undefined);
  assert.equal(sanitizeUuidFilter('not-a-uuid'), undefined);
  assert.equal(sanitizeUuidFilter(validUuid), validUuid);
  assert.equal(sanitizeEnumFilter('all'), undefined);
  assert.equal(sanitizeEnumFilter('yogurt'), 'yogurt');
});

test('content status mappers translate cleanly between Prisma enum and UI labels', () => {
  assert.equal(mapServerContentStatus('PendingReview'), 'Pending Review');
  assert.equal(mapServerContentStatus('NeedsRevision'), 'Draft');
  assert.equal(mapServerContentStatus('Published'), 'Published');
  assert.equal(mapClientContentStatusToServer('Pending Review'), 'PendingReview');
  assert.equal(mapClientContentStatusToServer('Approved'), 'Approved');
});

test('mapServerCategory and mapServerProduct adapt Prisma DTO fields (nameFa, sku, category.slug)', () => {
  const category = mapServerCategory({
    id: 'cat-1',
    slug: 'yogurt',
    nameFa: 'ماست',
    nameEn: 'Yogurt',
    description: 'ماست‌های تازه',
  });
  assert.equal(category.id, 'yogurt');
  assert.equal(category.titleFa, 'ماست');
  assert.equal(category.titleEn, 'Yogurt');

  const product = mapServerProduct({
    id: '123e4567-e89b-42d3-a456-426614174000',
    nameFa: 'ماست یونانی کاله',
    nameEn: 'Kalleh Greek Yogurt',
    sku: 'KL-YOG-100',
    brand: 'کاله',
    summary: 'پرپروتئین و خامه‌ای',
    category: { id: 'cat-1', slug: 'yogurt', nameFa: 'ماست' },
    contentStatus: 'PendingReview',
    versionNumber: 3,
    updatedAt: '2026-12-27T08:00:00.000Z',
  });
  assert.equal(product.name, 'ماست یونانی کاله');
  assert.equal(product.skuCode, 'KL-YOG-100');
  assert.equal(product.category, 'yogurt');
  assert.equal(product.contentStatus, 'Pending Review');
  assert.equal(product.version, 3);
  assert.equal(product.isDemoContent, false);
});

test('mapServerQuestion adapts editorial prompt/payload and sanitized playable questions', () => {
  const full = mapServerQuestion({
    id: 'q-1',
    productId: 'p-1',
    questionType: 'multiple_choice',
    difficulty: 'easy',
    prompt: 'میزان پروتئین ماست یونانی؟',
    contentStatus: 'Published',
    versionNumber: 2,
    payload: {
      options: [
        { id: 'a', text: 'بالا' },
        { id: 'b', text: 'کم' },
      ],
      correctOptionId: 'a',
    },
    updatedAt: '2026-12-27T08:00:00.000Z',
  });
  assert.equal(full.questionText, 'میزان پروتئین ماست یونانی؟');
  assert.equal(full.relatedProductId, 'p-1');
  assert.equal(full.options.length, 2);
  assert.equal(full.correctAnswer, 'a');

  const playable = mapServerQuestion({
    id: 'q-2',
    productId: 'p-2',
    questionType: 'matching',
    difficulty: 'medium',
    prompt: 'تطبیق ویژگی با محصول',
    matchingPrompts: [{ id: 'm1', prompt: 'کاله' }],
    versionNumber: 1,
  });
  assert.equal(playable.correctAnswer, '');
  assert.equal(playable.matchingPairs?.[0]?.prompt, 'کاله');
  assert.equal(playable.matchingPairs?.[0]?.match, '');
});

test('mapServerGameHistoryItem maps server session history into UI GameSessionResult', () => {
  const mapped = mapServerGameHistoryItem({
    id: 's-1',
    mode: 'quick_quiz',
    status: 'COMPLETED',
    totalQuestions: 5,
    correctAnswers: 4,
    accuracyPercent: 80,
    durationSeconds: 90,
    totalPoints: 80,
    xpAwarded: 45,
    coinsAwarded: 20,
    startedAt: '2026-12-27T08:00:00.000Z',
    completedAt: '2026-12-27T08:01:30.000Z',
  });
  assert.equal(mapped.totalTimeSpentSeconds, 90);
  assert.equal(mapped.correctCount, 4);
  assert.equal(mapped.incorrectCount, 1);
  assert.equal(mapped.rewardXp, 45);
  assert.equal(mapped.rewardCoins, 20);
  assert.equal(mapped.totalPoints, 80);
});

test('email webhook validator enforces HTTPS and blocks SSRF targets in production', async () => {
  assert.equal(validateEmailWebhookUrl('http://mail.solico.ir/hook', false).ok, false);
  assert.equal(validateEmailWebhookUrl('https://169.254.169.254/latest/meta-data', false).ok, false);
  assert.equal(validateEmailWebhookUrl('https://127.0.0.1/hook', false).ok, false);
  assert.equal(validateEmailWebhookUrl('https://10.0.0.5/hook', false).ok, false);
  assert.equal(validateEmailWebhookUrl('https://mail.example.com/internal/send', false).ok, true);

  let calledWithAuth = '';
  const delivery = await dispatchEmailWebhook(
    {
      to: 'user@company.com',
      subject: 'بازیابی رمز',
      text: 'لینک بازیابی',
      template: 'password_reset',
    },
    {
      webhookUrl: 'https://mail.example.com/internal/send',
      apiKey: 'secret-key-test',
      nodeEnv: 'production',
      fetchImpl: (async (_url, init) => {
        calledWithAuth = new Headers(init?.headers).get('authorization') ?? '';
        return new Response(JSON.stringify({ ok: true }), { status: 202 });
      }) as typeof fetch,
    },
  );
  assert.equal(delivery.delivered, true);
  assert.equal(delivery.statusCode, 202);
  assert.equal(calledWithAuth, 'Bearer secret-key-test');
});
