import assert from 'node:assert/strict';
import test from 'node:test';
import type { FeedbackReport, PilotConfig, UatScenario } from '../types/qa';
import {
  computeLearningGain,
  computePilotKpis,
  computeUatSummary,
  estimateFirestoreScale,
  summarizeLearningSamples,
  validateFeedbackInput,
} from './qaEngine';

test('validateFeedbackInput accepts valid reports and rejects invalid category or length', () => {
  assert.equal(
    validateFeedbackInput({ category: 'product_info', description: 'توضیح وزن بسته اشتباه است.' }).valid,
    true
  );
  assert.equal(validateFeedbackInput({ category: 'technical', description: '   ' }).valid, false);
  assert.equal(validateFeedbackInput({ category: 'technical', description: 'abcd' }).valid, false);
  assert.equal(
    validateFeedbackInput({ category: 'usability', description: 'a'.repeat(2001) }).valid,
    false
  );
  assert.equal(
    validateFeedbackInput({
      // @ts-expect-error testing runtime rejection of invalid category
      category: 'unknown',
      description: 'یک توضیح معتبر با طول مناسب',
    }).valid,
    false
  );
});

test('computeUatSummary calculates completion and pass rate accurately', () => {
  const empty = computeUatSummary([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.completionPercent, 0);
  assert.equal(empty.passRatePercent, 0);

  const scenarios: UatScenario[] = [
    {
      id: 'U1',
      role: 'employee',
      testerLabel: 'T1',
      objective: 'O1',
      preconditions: 'P1',
      steps: ['S1'],
      expectedResult: 'E1',
      actualResult: 'A1',
      status: 'pass',
      isDemoRecord: true,
    },
    {
      id: 'U2',
      role: 'employee',
      testerLabel: 'T2',
      objective: 'O2',
      preconditions: 'P2',
      steps: ['S2'],
      expectedResult: 'E2',
      actualResult: 'A2',
      status: 'pass',
      isDemoRecord: true,
    },
    {
      id: 'U3',
      role: 'content_manager',
      testerLabel: 'T3',
      objective: 'O3',
      preconditions: 'P3',
      steps: ['S3'],
      expectedResult: 'E3',
      actualResult: 'A3',
      status: 'fail',
      isDemoRecord: true,
    },
    {
      id: 'U4',
      role: 'admin',
      testerLabel: 'T4',
      objective: 'O4',
      preconditions: 'P4',
      steps: ['S4'],
      expectedResult: 'E4',
      actualResult: '',
      status: 'not_tested',
      isDemoRecord: true,
    },
  ];

  const summary = computeUatSummary(scenarios);
  assert.equal(summary.total, 4);
  assert.equal(summary.passed, 2);
  assert.equal(summary.failed, 1);
  assert.equal(summary.notTested, 1);
  assert.equal(summary.completionPercent, 75);
  assert.equal(summary.passRatePercent, 67);
});

test('computePilotKpis tracks participation rate and open issues count', () => {
  const pilot: PilotConfig = {
    id: 'pilot-1',
    name: 'پایلوت آزمایشی',
    startDateIso: '2026-01-01',
    endDateIso: '2026-02-01',
    participatingUnits: ['واحد فروش نمونه'],
    invitedEmployeesCount: 20,
    objectives: ['سنجش پایداری'],
    assignedScenarioIds: ['U1'],
    feedbackCollectionEnabled: true,
    status: 'planning',
    isDemoData: true,
  };
  const reports: FeedbackReport[] = [
    {
      id: 'FB-1',
      category: 'technical',
      description: 'مشکل باز',
      reporterUid: 'u1',
      reporterName: 'A',
      createdAtIso: '2026-01-02',
      displayDate: '۱۴۰۵',
      status: 'open',
      isDemoRecord: true,
    },
    {
      id: 'FB-2',
      category: 'suggestion',
      description: 'مشکل بررسی‌شده',
      reporterUid: 'u2',
      reporterName: 'B',
      createdAtIso: '2026-01-03',
      displayDate: '۱۴۰۵',
      status: 'resolved',
      isDemoRecord: true,
    },
    {
      id: 'FB-3',
      category: 'usability',
      description: 'بدون تغییر',
      reporterUid: 'u3',
      reporterName: 'C',
      createdAtIso: '2026-01-04',
      displayDate: '۱۴۰۵',
      status: 'wont_fix',
      isDemoRecord: true,
    },
  ];

  const kpis = computePilotKpis({
    pilot,
    registeredUsers: 18,
    activeUsers: 15,
    weeklyActiveUsers: 12,
    completedLearningActivities: 40,
    averageAccuracyPercent: 84.6,
    masteredProductsCount: 5,
    feedbackReports: reports,
  });

  assert.equal(kpis.participationRatePercent, 75);
  assert.equal(kpis.averageAccuracyPercent, 85);
  assert.equal(kpis.openIssuesCount, 1);

  const zeroInvited = computePilotKpis({
    pilot: { ...pilot, invitedEmployeesCount: 0 },
    registeredUsers: 0,
    activeUsers: 5,
    weeklyActiveUsers: 0,
    completedLearningActivities: 0,
    averageAccuracyPercent: 0,
    masteredProductsCount: 0,
    feedbackReports: [],
  });
  assert.equal(zeroInvited.participationRatePercent, 0);
});

test('computeLearningGain and summarizeLearningSamples handle pre/post assessment bounds', () => {
  const improved = computeLearningGain(50, 80);
  assert.equal(improved.absoluteDeltaPoints, 30);
  assert.equal(improved.relativeGainPercent, 60);
  assert.equal(improved.improved, true);

  const zeroBase = computeLearningGain(0, 45);
  assert.equal(zeroBase.relativeGainPercent, 45);
  assert.equal(zeroBase.improved, true);

  const clamped = computeLearningGain(-10, 130);
  assert.equal(clamped.prePercent, 0);
  assert.equal(clamped.postPercent, 100);
  assert.equal(clamped.absoluteDeltaPoints, 100);

  const summary = summarizeLearningSamples([
    {
      id: 'S1',
      topicFa: 'موضوع ۱',
      productId: 'p1',
      preScorePercent: 40,
      activityLabel: 'درسنامه',
      postScorePercent: 70,
      isSampleData: true,
    },
    {
      id: 'S2',
      topicFa: 'موضوع ۲',
      productId: 'p2',
      preScorePercent: 60,
      activityLabel: 'مرور',
      postScorePercent: 90,
      isSampleData: true,
    },
  ]);
  assert.equal(summary.averagePre, 50);
  assert.equal(summary.averagePost, 80);
  assert.equal(summary.averageDeltaPoints, 30);
  assert.deepEqual(summarizeLearningSamples([]), {
    averagePre: 0,
    averagePost: 0,
    averageDeltaPoints: 0,
  });
});

test('estimateFirestoreScale produces monotonic analytical projections and risk tiers', () => {
  const rows = estimateFirestoreScale([100, 500, 1000, 2500]);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].estimatedReadsPerMin, 400);
  assert.equal(rows[0].bottleneckRisk, 'low');
  assert.equal(rows[1].bottleneckRisk, 'low');
  assert.equal(rows[2].bottleneckRisk, 'moderate');
  assert.equal(rows[3].bottleneckRisk, 'high');
  assert.ok(rows[3].dailyReadsProjected > rows[2].dailyReadsProjected);
  assert.ok(rows[3].dailyWritesProjected > rows[2].dailyWritesProjected);
});
