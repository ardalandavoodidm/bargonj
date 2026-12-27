import test from 'node:test';
import assert from 'node:assert/strict';
import { BARGONJ_DEMO_DATASET } from '../data/demoData';
import { buildInitialContentStore } from '../data/adminSeedData';
import {
  canAccessAdmin,
  canApproveOrPublish,
  canEditContent,
  checkStatusTransition,
  computeAdminKpis,
  getGameEligibleQuestions,
  getPublishedLearningMaterials,
  getPublishedProducts,
  resolveStatusAfterEdit,
  validateLearningMaterialInput,
  validateProductInput,
  validateQuestionInput,
} from './adminLogic';

test('RBAC permission matrix matches employee, content manager, and admin roles', () => {
  assert.equal(canAccessAdmin('employee'), false);
  assert.equal(canEditContent('employee'), false);
  assert.equal(canApproveOrPublish('employee'), false);

  assert.equal(canAccessAdmin('content_manager'), true);
  assert.equal(canEditContent('content_manager'), true);
  assert.equal(canApproveOrPublish('content_manager'), false);

  assert.equal(canAccessAdmin('admin'), true);
  assert.equal(canEditContent('admin'), true);
  assert.equal(canApproveOrPublish('admin'), true);
});

test('editing published or approved content returns status to Pending Review', () => {
  assert.equal(resolveStatusAfterEdit(undefined), 'Draft');
  assert.equal(resolveStatusAfterEdit('Draft'), 'Draft');
  assert.equal(resolveStatusAfterEdit('Pending Review'), 'Pending Review');
  assert.equal(resolveStatusAfterEdit('Approved'), 'Pending Review');
  assert.equal(resolveStatusAfterEdit('Published'), 'Pending Review');
});

test('workflow transitions enforce role checks and required reject comment', () => {
  assert.equal(
    checkStatusTransition({ role: 'content_manager', from: 'Draft', to: 'Pending Review' }).allowed,
    true
  );
  assert.equal(
    checkStatusTransition({ role: 'content_manager', from: 'Pending Review', to: 'Approved' }).allowed,
    false
  );
  assert.equal(
    checkStatusTransition({ role: 'admin', from: 'Pending Review', to: 'Approved' }).allowed,
    true
  );
  assert.equal(
    checkStatusTransition({ role: 'admin', from: 'Draft', to: 'Published' }).allowed,
    false
  );
  assert.equal(
    checkStatusTransition({ role: 'admin', from: 'Approved', to: 'Published' }).allowed,
    true
  );
  assert.equal(
    checkStatusTransition({ role: 'admin', from: 'Pending Review', to: 'Draft', reviewComment: '' }).allowed,
    false
  );
  assert.equal(
    checkStatusTransition({ role: 'admin', from: 'Pending Review', to: 'Draft', reviewComment: 'نیاز به اصلاح گزینه' }).allowed,
    true
  );
  assert.equal(
    checkStatusTransition({ role: 'content_manager', from: 'Published', to: 'Archived' }).allowed,
    false
  );
  assert.equal(
    checkStatusTransition({ role: 'admin', from: 'Published', to: 'Archived' }).allowed,
    true
  );
});

test('question validation enforces verified source, explanation, and type-specific rules for all 5 types', () => {
  const missingSource = validateQuestionInput({
    questionText: 'سؤال نمونه',
    questionType: 'multiple_choice',
    relatedProductId: 'prod-milk-lactosefree',
    options: [
      { id: '1', text: 'گزینه ۱' },
      { id: '2', text: 'گزینه ۲' },
    ],
    correctAnswer: '1',
    explanation: 'توضیح علمی',
    educationalObjective: 'هدف',
    contentSource: '',
    sourceVerified: false,
  });
  assert.ok(missingSource.contentSource);

  const mcTooMany = validateQuestionInput({
    questionText: 'سؤال چندگزینه‌ای',
    questionType: 'multiple_choice',
    relatedProductId: 'prod-milk-lactosefree',
    options: [1, 2, 3, 4, 5, 6].map((n) => ({ id: String(n), text: `گزینه ${n}` })),
    correctAnswer: '1',
    explanation: 'توضیح',
    educationalObjective: 'هدف',
    contentSource: 'منبع دمو',
    sourceVerified: true,
  });
  assert.ok(mcTooMany.options);

  const validTrueFalse = validateQuestionInput({
    questionText: 'جمله درست است؟',
    questionType: 'true_false',
    relatedProductId: 'prod-bread-sourdough',
    options: [],
    correctAnswer: 'false',
    explanation: 'توضیح',
    educationalObjective: 'هدف',
    contentSource: 'منبع دمو',
    sourceVerified: true,
  });
  assert.equal(Object.keys(validTrueFalse).length, 0);

  const invalidSelectAll = validateQuestionInput({
    questionText: 'انتخاب کنید',
    questionType: 'select_all',
    relatedProductId: 'prod-yogurt-greek',
    options: [
      { id: 'a', text: 'الف' },
      { id: 'b', text: 'ب' },
    ],
    correctAnswer: '',
    correctOptionIds: [],
    explanation: 'توضیح',
    educationalObjective: 'هدف',
    contentSource: 'منبع دمو',
    sourceVerified: true,
  });
  assert.ok(invalidSelectAll.correctAnswer);

  const invalidMatching = validateQuestionInput({
    questionText: 'تطبیق',
    questionType: 'matching',
    relatedProductId: 'prod-yogurt-greek',
    options: [],
    correctAnswer: '',
    matchingPairs: [{ id: 'p1', prompt: 'الف', match: 'ب' }],
    explanation: 'توضیح',
    educationalObjective: 'هدف',
    contentSource: 'منبع دمو',
    sourceVerified: true,
  });
  assert.ok(invalidMatching.matchingPairs);

  const validFillBlank = validateQuestionInput({
    questionText: 'آنزیم ____ لاکتوز را می‌شکند.',
    questionType: 'fill_blank',
    relatedProductId: 'prod-milk-lactosefree',
    options: [],
    correctAnswer: 'لاکتاز',
    explanation: 'توضیح',
    educationalObjective: 'هدف',
    contentSource: 'منبع دمو',
    sourceVerified: true,
  });
  assert.equal(Object.keys(validFillBlank).length, 0);
});

test('product and learning material validators catch missing required fields', () => {
  const prodErrors = validateProductInput({
    name: '',
    category: 'milk',
    brandFa: '',
    shortDescription: '',
    description: '',
    features: [],
  });
  assert.ok(prodErrors.name);
  assert.ok(prodErrors.brandFa);
  assert.ok(prodErrors.features);

  const lmErrors = validateLearningMaterialInput({
    title: '',
    shortDescription: '',
    mainContent: '',
    relatedProductId: '',
    estimatedReadMinutes: 0,
    learningObjectives: [],
  });
  assert.ok(lmErrors.title);
  assert.ok(lmErrors.estimatedReadMinutes);
  assert.ok(lmErrors.learningObjectives);
});

test('employee visibility selectors exclude unapproved content and compute accurate KPIs', () => {
  const store = buildInitialContentStore(BARGONJ_DEMO_DATASET.categories, BARGONJ_DEMO_DATASET.products);
  const publishedProducts = getPublishedProducts(store.products);
  assert.ok(publishedProducts.every((p) => p.contentStatus === 'Published'));
  assert.ok(publishedProducts.length < store.products.length);

  const eligibleQuestions = getGameEligibleQuestions(store.questions);
  assert.ok(eligibleQuestions.every((q) => q.contentStatus === 'Published' && q.sourceVerified));
  assert.equal(eligibleQuestions.length, 19);

  const publishedMilkLessons = getPublishedLearningMaterials(store.learningMaterials, 'prod-milk-lactosefree');
  assert.equal(publishedMilkLessons.length, 1);

  const kpis = computeAdminKpis(store);
  assert.equal(kpis.totalProducts, store.products.length);
  assert.equal(kpis.publishedProducts, publishedProducts.length);
  assert.equal(kpis.totalQuestions, 23);
  assert.equal(kpis.publishedQuestions, 19);
  assert.equal(kpis.approvedQuestions, 20); // 19 Published + 1 Approved
  assert.ok(kpis.questionsNeedingReview >= 2);
});

test('DEF-001 regression: archiving a product excludes its published questions from eligible game pool', () => {
  const store = buildInitialContentStore(BARGONJ_DEMO_DATASET.categories, BARGONJ_DEMO_DATASET.products);
  const allPublishedIds = new Set(getPublishedProducts(store.products).map((p) => p.id));
  const baseline = getGameEligibleQuestions(store.questions, allPublishedIds);
  assert.ok(baseline.length > 0);

  const archivedTargetId = baseline[0].relatedProductId;
  const affectedCount = baseline.filter((q) => q.relatedProductId === archivedTargetId).length;
  assert.ok(affectedCount >= 1);

  const afterArchiveIds = new Set(allPublishedIds);
  afterArchiveIds.delete(archivedTargetId);

  const filtered = getGameEligibleQuestions(store.questions, afterArchiveIds);
  assert.equal(filtered.length, baseline.length - affectedCount);
  assert.ok(filtered.every((q) => q.relatedProductId !== archivedTargetId));
});
