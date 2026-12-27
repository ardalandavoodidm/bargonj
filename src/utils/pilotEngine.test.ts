import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialPilotState } from '../data/pilotSeedData';
import type { Product, Question } from '../types/domain';
import type { PilotAssessmentAttempt, PilotParticipant, PilotSurveyResponse } from '../types/pilot';
import type { FeedbackReport } from '../types/qa';
import {
  buildBalancedAssessmentQuestions,
  computeLearningImpactMetrics,
  computeParticipantFunnel,
  computeWeeklyIssueSummary,
  estimateScaleCosts,
  evaluatePilotOutcome,
  evaluateReadinessGate,
  gradeAssessmentAttempt,
  recordAssessmentSafely,
  sumActualBillingCosts,
  summarizeSurveyResponses,
  updateSuccessCriterionWithAudit,
  validatePilotConfig,
  validateRolloutDecision,
} from './pilotEngine';

function makeQuestion(
  id: string,
  difficulty: Question['difficulty'],
  productId = 'prod-1',
  category: Question['relatedCategory'] = 'yogurt'
): Question {
  return {
    id,
    questionText: `Question ${id}`,
    questionType: 'multiple_choice',
    options: [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
    ],
    correctAnswer: 'a',
    explanation: 'Because A is documented.',
    relatedProductId: productId,
    relatedCategory: category,
    difficulty,
    contentStatus: 'Published',
    sourceVerified: true,
    contentSource: 'SOLICO Spec v1',
    educationalObjective: 'Verify product knowledge',
    author: 'Admin',
    lastUpdated: '2026-12-01',
    isDemoContent: true,
    version: 1,
    versionHistory: [],
  };
}

function makeParticipant(overrides: Partial<PilotParticipant> = {}): PilotParticipant {
  return {
    id: 'P-1',
    displayName: 'Test User',
    departmentLabel: 'Sales',
    studyGroup: 'pilot',
    registrationStatus: 'registered',
    invitationStatus: 'accepted',
    enrollmentDateIso: '2026-12-10',
    participationStatus: 'active',
    completionStatus: 'in_progress',
    loginCount: 5,
    activeLearningDays: 3,
    lastActiveIso: '2026-12-23',
    productsStudiedCount: 2,
    gamesCompletedCount: 2,
    questionsAnsweredCount: 10,
    accuracyPercent: 80,
    scheduledReviewsCompleted: 1,
    learningPathsCompleted: 1,
    competitionParticipationCount: 0,
    feedbackSubmittedCount: 0,
    isSynthetic: true,
    ...overrides,
  };
}

test('createInitialPilotState keeps pilot in planning mode and zero fake users in production', () => {
  const demo = createInitialPilotState('demo');
  assert.equal(demo.config.status, 'planning');
  assert.equal(demo.config.realRewardsEnabled, false);
  assert.ok(demo.participants.length > 0);
  assert.ok(demo.participants.every((p) => p.isSynthetic));

  const prod = createInitialPilotState('production');
  assert.equal(prod.config.status, 'planning');
  assert.equal(prod.config.realRewardsEnabled, false);
  assert.equal(prod.participants.length, 0);
  assert.equal(prod.assessmentAttempts.length, 0);
  assert.equal(prod.surveyResponses.length, 0);
  assert.equal(prod.actualBillingEntries.length, 0);
  assert.equal(prod.rolloutDecision, null);
});

test('evaluateReadinessGate blocks activation when required checks are pending/blocked and gates functions on realRewardsEnabled', () => {
  const demo = createInitialPilotState('demo');
  const blockedGate = evaluateReadinessGate(demo.readinessChecks, false);
  assert.equal(blockedGate.canActivate, false);
  assert.ok(blockedGate.blockingChecks.length >= 1);

  const allVerified = demo.readinessChecks.map((c) =>
    c.id === 'chk-functions' ? { ...c, status: 'pending' as const } : { ...c, status: 'verified' as const }
  );
  // With real rewards disabled, pending chk-functions does NOT block activation
  assert.equal(evaluateReadinessGate(allVerified, false).canActivate, true);
  // With real rewards enabled, pending chk-functions DOES block activation
  const rewardsGate = evaluateReadinessGate(allVerified, true);
  assert.equal(rewardsGate.canActivate, false);
  assert.equal(rewardsGate.blockingChecks[0].id, 'chk-functions');
});

test('validatePilotConfig rejects missing required fields and warns outside 20-50 range', () => {
  const base = createInitialPilotState('demo').config;
  const invalid = validatePilotConfig({
    ...base,
    name: 'x',
    objectives: [],
    selectedProductIds: [],
    startDateIso: '2026-12-20',
    endDateIso: '2026-12-10',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.length >= 4);

  const smallCohort = validatePilotConfig({
    ...base,
    targetParticipantsCount: 10,
    participatingUnits: [],
  });
  assert.equal(smallCohort.valid, true);
  assert.ok(smallCohort.warnings.length >= 2);
});

test('updateSuccessCriterionWithAudit requires reason after start and records change history', () => {
  const criterion = createInitialPilotState('demo').config.successCriteria[0];
  const denied = updateSuccessCriterionWithAudit({
    criterion,
    nextTargetValue: 65,
    reason: 'ok',
    actorName: 'Admin',
    isoDate: '2026-12-24',
    pilotIsActiveOrCompleted: true,
  });
  assert.ok(denied.error);

  const allowed = updateSuccessCriterionWithAudit({
    criterion,
    nextTargetValue: 75,
    reason: 'Adjustment approved by steering committee',
    actorName: 'Samyar',
    isoDate: '2026-12-24',
    pilotIsActiveOrCompleted: true,
  });
  assert.equal(allowed.error, undefined);
  assert.equal(allowed.updated?.targetValue, 75);
  assert.equal(allowed.updated?.history.length, criterion.history.length + 1);
  assert.equal(allowed.updated?.history[0].previousTarget, criterion.targetValue);
});

test('buildBalancedAssessmentQuestions balances difficulty and separates post questions from baseline', () => {
  const pool: Question[] = [
    makeQuestion('q1', 'easy'),
    makeQuestion('q2', 'medium'),
    makeQuestion('q3', 'hard'),
    makeQuestion('q4', 'easy'),
    makeQuestion('q5', 'medium'),
    makeQuestion('q6', 'hard'),
  ];
  const baseline = buildBalancedAssessmentQuestions({
    eligibleQuestions: pool,
    selectedProductIds: ['prod-1'],
    phase: 'baseline',
    maxQuestions: 3,
  });
  assert.equal(baseline.questions.length, 3);
  assert.equal(baseline.difficultyCounts.easy, 1);
  assert.equal(baseline.difficultyCounts.medium, 1);
  assert.equal(baseline.difficultyCounts.hard, 1);

  const post = buildBalancedAssessmentQuestions({
    eligibleQuestions: pool,
    selectedProductIds: ['prod-1'],
    phase: 'post',
    excludeQuestionIds: baseline.questions.map((q) => q.id),
    maxQuestions: 3,
  });
  assert.equal(post.hasSeparateQuestions, true);
  assert.equal(post.questions.length, 3);
  const overlap = post.questions.filter((q) => baseline.questions.some((b) => b.id === q.id));
  assert.equal(overlap.length, 0);
});

test('gradeAssessmentAttempt and recordAssessmentSafely lock baseline against overwrite', () => {
  const questions = [makeQuestion('q1', 'easy', 'prod-1', 'yogurt'), makeQuestion('q2', 'medium', 'prod-2', 'milk')];
  const graded = gradeAssessmentAttempt({
    questions,
    answersByQuestionId: { q1: 'a', q2: 'b' },
  });
  assert.equal(graded.correctCount, 1);
  assert.equal(graded.scorePercent, 50);
  assert.equal(graded.byCategory.yogurt?.correct, 1);
  assert.equal(graded.byCategory.milk?.correct, 0);

  const firstBaseline: PilotAssessmentAttempt = {
    id: 'A-1',
    pilotId: 'PILOT-1',
    participantId: 'U-1',
    phase: 'baseline',
    formId: 'F-1',
    submittedAtIso: '2026-12-20',
    questionIds: ['q1', 'q2'],
    totalQuestions: 2,
    correctCount: 1,
    scorePercent: 50,
    byCategory: graded.byCategory,
    byProduct: graded.byProduct,
    locked: true,
    isSynthetic: true,
  };
  const saved1 = recordAssessmentSafely([], firstBaseline);
  assert.equal(saved1.saved, true);

  const retryBaseline: PilotAssessmentAttempt = { ...firstBaseline, id: 'A-2', scorePercent: 100 };
  const blocked = recordAssessmentSafely(saved1.attempts, retryBaseline);
  assert.equal(blocked.saved, false);
  assert.ok(blocked.error);
  assert.equal(blocked.attempts.length, 1);
  assert.equal(blocked.attempts[0].scorePercent, 50);
});

test('computeParticipantFunnel does not count passive browsing/logins as activated or completed', () => {
  const passiveUser = makeParticipant({
    id: 'P-passive',
    loginCount: 20,
    questionsAnsweredCount: 0,
    gamesCompletedCount: 0,
    productsStudiedCount: 0,
    completionStatus: 'not_started',
  });
  const activeUser = makeParticipant({
    id: 'P-active',
    completionStatus: 'completed',
    lastActiveIso: '2026-12-24',
  });
  const withdrawnUser = makeParticipant({
    id: 'P-out',
    participationStatus: 'withdrawn',
    completionStatus: 'not_started',
    lastActiveIso: '2026-12-10',
  });

  const funnel = computeParticipantFunnel([passiveUser, activeUser, withdrawnUser], '2026-12-24');
  assert.equal(funnel.registered, 3);
  assert.equal(funnel.activated, 1);
  assert.equal(funnel.completed, 1);
  assert.equal(funnel.withdrawn, 1);
  assert.equal(funnel.dailyActive, 2);
});

test('computeLearningImpactMetrics computes paired gain, breakdowns, and comparison group status', () => {
  const attempts: PilotAssessmentAttempt[] = [
    {
      id: 'b1',
      pilotId: 'P1',
      participantId: 'U1',
      phase: 'baseline',
      formId: 'F',
      submittedAtIso: '2026-12-10',
      questionIds: ['q1'],
      totalQuestions: 2,
      correctCount: 1,
      scorePercent: 50,
      byCategory: { yogurt: { correct: 1, total: 2 } },
      byProduct: { 'prod-1': { correct: 1, total: 2 } },
      locked: true,
      isSynthetic: true,
    },
    {
      id: 'p1',
      pilotId: 'P1',
      participantId: 'U1',
      phase: 'post',
      formId: 'F2',
      submittedAtIso: '2026-12-20',
      questionIds: ['q2'],
      totalQuestions: 2,
      correctCount: 2,
      scorePercent: 100,
      byCategory: { yogurt: { correct: 2, total: 2 } },
      byProduct: { 'prod-1': { correct: 2, total: 2 } },
      locked: false,
      isSynthetic: true,
    },
    {
      id: 'r1',
      pilotId: 'P1',
      participantId: 'U1',
      phase: 'retention',
      formId: 'F3',
      submittedAtIso: '2026-12-24',
      questionIds: ['q3'],
      totalQuestions: 2,
      correctCount: 1,
      scorePercent: 80,
      byCategory: { yogurt: { correct: 1, total: 2 } },
      byProduct: { 'prod-1': { correct: 1, total: 2 } },
      locked: false,
      isSynthetic: true,
    },
  ];
  const products = [{ id: 'prod-1', name: 'ماست یونانی' } as Product];
  const participants = [makeParticipant({ id: 'U1', studyGroup: 'pilot' })];
  const impact = computeLearningImpactMetrics({ attempts, participants, products });
  assert.equal(impact.pairedCount, 1);
  assert.equal(impact.percentagePointGain, 50);
  assert.equal(impact.retentionDropPoints, 20);
  assert.equal(impact.hasComparisonGroup, false);
  assert.equal(impact.byProduct[0].productName, 'ماست یونانی');
});

test('summarizeSurveyResponses averages all 7 Likert dimensions and tracks anonymous count', () => {
  const responses: PilotSurveyResponse[] = [
    {
      id: 'S1',
      pilotId: 'P1',
      submittedAtIso: '2026-12-22',
      isAnonymous: true,
      ratings: {
        easeOfUse: 4,
        contentClarity: 4,
        gameEnjoyment: 5,
        recommendationRelevance: 3,
        motivationToContinue: 4,
        workplaceUsefulness: 5,
        technicalReliability: 3,
      },
      technicalProblemReported: true,
      isSynthetic: true,
    },
    {
      id: 'S2',
      pilotId: 'P1',
      submittedAtIso: '2026-12-23',
      isAnonymous: false,
      participantId: 'U1',
      ratings: {
        easeOfUse: 5,
        contentClarity: 5,
        gameEnjoyment: 5,
        recommendationRelevance: 5,
        motivationToContinue: 5,
        workplaceUsefulness: 5,
        technicalReliability: 5,
      },
      technicalProblemReported: false,
      isSynthetic: true,
    },
  ];
  const summary = summarizeSurveyResponses(responses, 4);
  assert.equal(summary.count, 2);
  assert.equal(summary.anonymousCount, 1);
  assert.equal(summary.technicalIssueCount, 1);
  assert.equal(summary.responseRatePercent, 50);
  assert.equal(summary.averages.easeOfUse, 4.5);
  assert.equal(summary.overallScore, 4.5);
});

test('computeWeeklyIssueSummary detects critical unresolved, recurring categories, and avg resolution time', () => {
  const reports: FeedbackReport[] = [
    {
      id: 'R1',
      category: 'technical',
      description: 'Crash on mobile',
      reporterUid: 'u1',
      reporterName: 'A',
      status: 'open',
      createdAtIso: '2026-12-20',
      displayDate: '۱۴۰۵/۰۹/۲۹',
      isDemoRecord: true,
    },
    {
      id: 'R2',
      category: 'technical',
      description: 'Slow load',
      reporterUid: 'u2',
      reporterName: 'B',
      status: 'resolved',
      createdAtIso: '2026-12-20',
      displayDate: '۱۴۰۵/۰۹/۲۹',
      isDemoRecord: true,
    },
  ];
  const summary = computeWeeklyIssueSummary(reports, {
    R1: { priority: 'critical' },
    R2: { priority: 'medium', resolvedAtIso: '2026-12-22' },
  });
  assert.equal(summary.openCount, 1);
  assert.equal(summary.criticalUnresolved, 1);
  assert.equal(summary.recurringCategories[0].category, 'technical');
  assert.equal(summary.avgResolutionDays, 2);
});

test('sumActualBillingCosts and estimateScaleCosts produce clean totals and monotonic 200/1k/5k/24k estimates', () => {
  const actual = sumActualBillingCosts([
    {
      id: 'C1',
      monthLabel: '2026-12',
      authCostUsd: 0,
      firestoreCostUsd: 2.34,
      storageCostUsd: 0.56,
      functionsCostUsd: 0,
      hostingCostUsd: 0.1,
      sourceNote: 'Manual invoice',
    },
  ]);
  assert.equal(actual.entryCount, 1);
  assert.equal(actual.totalUsd, 3);

  const estimates = estimateScaleCosts([200, 1000, 5000, 24000]);
  assert.equal(estimates.length, 4);
  for (let i = 1; i < estimates.length; i += 1) {
    assert.ok(estimates[i].totalEstimatedMonthlyUsd > estimates[i - 1].totalEstimatedMonthlyUsd);
  }
});

test('evaluatePilotOutcome classifies inconclusive, unsuccessful, successful_with_improvements, and successful', () => {
  const criteria = createInitialPilotState('demo').config.successCriteria;
  const products: Product[] = [];
  const baseFunnel = computeParticipantFunnel([makeParticipant()], '2026-12-24');
  const emptyImpact = computeLearningImpactMetrics({ attempts: [], participants: [], products });
  assert.equal(
    evaluatePilotOutcome({ funnel: baseFunnel, impact: emptyImpact, criticalSecurityIssues: 0, criteria })
      .classification,
    'inconclusive'
  );

  const goodFunnel = {
    ...baseFunnel,
    total: 10,
    activationRatePercent: 85,
    weeklyActiveRatePercent: 75,
    completionRatePercent: 80,
  };
  const goodImpact = { ...emptyImpact, baselineCount: 10, postCount: 10, percentagePointGain: 25 };

  assert.equal(
    evaluatePilotOutcome({ funnel: goodFunnel, impact: goodImpact, criticalSecurityIssues: 0, criteria })
      .classification,
    'successful'
  );
  assert.equal(
    evaluatePilotOutcome({ funnel: goodFunnel, impact: goodImpact, criticalSecurityIssues: 1, criteria })
      .classification,
    'unsuccessful'
  );
  assert.equal(
    evaluatePilotOutcome({
      funnel: { ...goodFunnel, completionRatePercent: 50 },
      impact: goodImpact,
      criticalSecurityIssues: 0,
      criteria,
    }).classification,
    'successful_with_improvements'
  );
});

test('validateRolloutDecision enforces approver, documented rationale, and explicit checkbox confirmation', () => {
  assert.equal(validateRolloutDecision({}).valid, false);
  assert.equal(
    validateRolloutDecision({
      decision: 'extend_pilot',
      approvedByName: 'Admin User',
      rationale: 'Too short',
      explicitlyConfirmed: true,
    }).valid,
    false
  );
  assert.equal(
    validateRolloutDecision({
      decision: 'extend_pilot',
      approvedByName: 'Admin User',
      rationale: 'Need larger comparison cohort before expansion.',
      explicitlyConfirmed: false,
    }).valid,
    false
  );
  assert.equal(
    validateRolloutDecision({
      decision: 'extend_pilot',
      approvedByName: 'Admin User',
      rationale: 'Need larger comparison cohort before expansion.',
      explicitlyConfirmed: true,
    }).valid,
    true
  );
});
