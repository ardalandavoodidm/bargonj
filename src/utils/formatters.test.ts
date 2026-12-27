import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRankedLeaderboard,
  calculateLevelProgress,
  computeCategoryMastery,
  filterProducts,
  formatDateAdded,
  formatNumber,
  getContentStatusMeta,
  getRecentlyAddedProducts,
  resolveRelatedProducts,
  toPersianDigits,
} from './formatters';
import { BARGONJ_DEMO_DATASET, INITIAL_DEMO_PROGRESS } from '../data/demoData';

test('toPersianDigits converts Latin digits accurately while leaving letters untouched', () => {
  assert.equal(toPersianDigits('1250'), '۱۲۵۰');
  assert.equal(toPersianDigits('KL-CH-204'), 'KL-CH-۲۰۴');
});

test('formatNumber formats numbers for both Persian and English numeral modes', () => {
  assert.equal(formatNumber(1250, 'fa'), '۱٬۲۵۰');
  assert.equal(formatNumber(1250, 'en'), '1,250');
  assert.equal(formatNumber(0, 'fa'), '۰');
});

test('calculateLevelProgress derives accurate level, percentage, and remaining XP', () => {
  const result = calculateLevelProgress(1620, 500);
  assert.equal(result.level, 4);
  assert.equal(result.currentLevelXp, 120);
  assert.equal(result.remainingXp, 380);
  assert.equal(result.percent, 24);
});

test('all 8 required product categories exist in the centralized dataset', () => {
  const ids = BARGONJ_DEMO_DATASET.categories.map((c) => c.id);
  assert.deepEqual(ids, [
    'yogurt',
    'cheese',
    'milk',
    'cream_dairy_fat',
    'ice_cream',
    'confectionery',
    'bread',
    'other',
  ]);
});

test('filterProducts supports Persian/English query, category, isNew, status, and recent sorting', () => {
  const products = BARGONJ_DEMO_DATASET.products;
  const reviewedIds = ['prod-cheese-feta'];

  const byBrand = filterProducts(products, {
    query: 'Sunstar',
    category: 'all',
    status: 'all',
    reviewedIds,
  });
  assert.equal(byBrand.length, 1);
  assert.equal(byBrand[0].id, 'prod-orange-juice');

  const newOnly = filterProducts(products, {
    query: '',
    category: 'all',
    status: 'all',
    isNewOnly: true,
    sortMode: 'recent',
    reviewedIds,
  });
  assert.ok(newOnly.length >= 4);
  assert.ok(newOnly.every((p) => p.isNew));
  assert.equal(newOnly[0].id, 'prod-bread-sourdough');

  const cheeseReviewed = filterProducts(products, {
    query: '',
    category: 'cheese',
    status: 'reviewed',
    reviewedIds,
  });
  assert.deepEqual(
    cheeseReviewed.map((p) => p.id),
    ['prod-cheese-feta']
  );
});

test('getRecentlyAddedProducts returns newest items first', () => {
  const recent = getRecentlyAddedProducts(BARGONJ_DEMO_DATASET.products, 3);
  assert.equal(recent.length, 3);
  assert.ok(recent[0].dateAdded >= recent[1].dateAdded);
  assert.ok(recent[1].dateAdded >= recent[2].dateAdded);
});

test('resolveRelatedProducts excludes self and unknown IDs', () => {
  const yogurt = BARGONJ_DEMO_DATASET.products.find((p) => p.id === 'prod-yogurt-greek');
  assert.ok(yogurt);
  const related = resolveRelatedProducts(yogurt, BARGONJ_DEMO_DATASET.products);
  assert.ok(related.length >= 2);
  assert.ok(related.every((item) => item.id !== yogurt.id));
});

test('contentStatus metadata and date formatting produce non-empty localized labels', () => {
  assert.equal(getContentStatusMeta('Published').labelFa, 'منتشرشده (نمایشی)');
  assert.equal(getContentStatusMeta('Approved').labelFa, 'تأییدشده (آماده انتشار)');
  assert.equal(getContentStatusMeta('Pending Review').labelFa, 'در انتظار بررسی');
  assert.equal(getContentStatusMeta('Draft').labelFa, 'پیش‌نویس');
  assert.equal(getContentStatusMeta('Archived').labelFa, 'بایگانی‌شده');
  assert.ok(formatDateAdded('2026-12-23', 'fa').length > 0);
  assert.ok(formatDateAdded('2026-12-23', 'en').includes('2026'));
});

test('computeCategoryMastery aggregates reviewed counts per category', () => {
  const mastery = computeCategoryMastery(
    BARGONJ_DEMO_DATASET.categories,
    BARGONJ_DEMO_DATASET.products,
    ['prod-cheese-feta', 'prod-yogurt-greek']
  );

  const yogurt = mastery.find((item) => item.category.id === 'yogurt');
  assert.ok(yogurt);
  assert.equal(yogurt.reviewed, 1);
  assert.equal(yogurt.total, 2);
  assert.equal(yogurt.percent, 50);
});

test('buildRankedLeaderboard applies bonus XP and department filters cleanly', () => {
  const salesOnly = buildRankedLeaderboard(
    BARGONJ_DEMO_DATASET,
    { ...INITIAL_DEMO_PROGRESS, earnedBonusXp: 900, earnedBonusCoins: 300 },
    'sales'
  );
  assert.equal(salesOnly.length, 2);
  assert.equal(salesOnly[0].isCurrentUser, true);
  assert.equal(salesOnly[0].points, BARGONJ_DEMO_DATASET.profile.baseXp + 900);
});
