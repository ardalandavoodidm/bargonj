import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAnalyticsKpiSummary,
  computeLeagueOutcomes,
  computeNextSpacedReview,
  determineDuelWinner,
  determineMasteryLevel,
  evaluateLearningPathEligibility,
  isCertificateEligible,
  isInsideQuietHours,
  rankParticipantsWithTieBreak,
  shouldDeliverNotificationChannel,
  validateDuelCreation,
  validateDuelTransition,
  validateInternalWebhookUrl,
} from './learning-social.utils.js';

test('determineMasteryLevel strictly separates viewing from true mastery', () => {
  const viewedOnly = determineMasteryLevel({
    studied: false,
    viewCount: 50,
    questionsAnswered: 0,
    correctAnswers: 0,
    attempts: 0,
  });
  assert.equal(viewedOnly.level, 'viewed');
  assert.equal(viewedOnly.isMastered, false);

  const studiedOnly = determineMasteryLevel({
    studied: true,
    viewCount: 10,
    questionsAnswered: 0,
    correctAnswers: 0,
    attempts: 0,
  });
  assert.equal(studiedOnly.level, 'studied');
  assert.equal(studiedOnly.isMastered, false);

  const insufficientAttempts = determineMasteryLevel({
    studied: true,
    questionsAnswered: 4,
    correctAnswers: 4,
    attempts: 1,
  });
  assert.equal(insufficientAttempts.level, 'practicing');
  assert.equal(insufficientAttempts.isMastered, false);

  const lowAccuracy = determineMasteryLevel({
    studied: true,
    questionsAnswered: 5,
    correctAnswers: 4,
    attempts: 2,
  });
  assert.equal(lowAccuracy.accuracyPercent, 80);
  assert.equal(lowAccuracy.isMastered, false);

  const mastered = determineMasteryLevel({
    studied: true,
    questionsAnswered: 7,
    correctAnswers: 6,
    attempts: 2,
  });
  assert.equal(mastered.level, 'mastered');
  assert.equal(mastered.isMastered, true);
  assert.equal(mastered.accuracyPercent, 85.71);
});

test('computeNextSpacedReview advances along [1,3,7,14,30] and resets on error', () => {
  const r0 = computeNextSpacedReview({ currentStage: 0, isCorrect: true, todayIso: '2026-12-27' });
  assert.deepEqual(r0, { nextStage: 1, intervalDays: 1, nextDueDate: '2026-12-28' });

  const r1 = computeNextSpacedReview({ currentStage: 1, isCorrect: true, todayIso: '2026-12-27' });
  assert.deepEqual(r1, { nextStage: 2, intervalDays: 3, nextDueDate: '2026-12-30' });

  const r4 = computeNextSpacedReview({ currentStage: 4, isCorrect: true, todayIso: '2026-12-01' });
  assert.deepEqual(r4, { nextStage: 4, intervalDays: 30, nextDueDate: '2026-12-31' });

  const wrong = computeNextSpacedReview({ currentStage: 3, isCorrect: false, todayIso: '2026-12-27' });
  assert.deepEqual(wrong, { nextStage: 0, intervalDays: 0, nextDueDate: '2026-12-27' });
});

test('rankParticipantsWithTieBreak applies score, accuracy, time, and detects ties', () => {
  const ranked = rankParticipantsWithTieBreak([
    { userId: 'u4', score: 100, accuracyPercent: 90, totalTimeSeconds: 50, joinedAt: '2026-12-01T10:00:00Z' },
    { userId: 'u2', score: 120, accuracyPercent: 90, totalTimeSeconds: 40, joinedAt: '2026-12-01T10:02:00Z' },
    { userId: 'u3', score: 120, accuracyPercent: 90, totalTimeSeconds: 40, joinedAt: '2026-12-01T10:01:00Z' },
    { userId: 'u1', score: 120, accuracyPercent: 95, totalTimeSeconds: 60, joinedAt: '2026-12-01T10:05:00Z' },
  ]);

  assert.equal(ranked[0].userId, 'u1');
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].isTie, false);

  assert.equal(ranked[1].userId, 'u3'); // earlier joinedAt
  assert.equal(ranked[1].rank, 2);
  assert.equal(ranked[1].isTie, true);

  assert.equal(ranked[2].userId, 'u2');
  assert.equal(ranked[2].rank, 2);
  assert.equal(ranked[2].isTie, true);

  assert.equal(ranked[3].userId, 'u4');
  assert.equal(ranked[3].rank, 4);
  assert.equal(ranked[3].isTie, false);
});

test('computeLeagueOutcomes promotes top N and relegates bottom M safely', () => {
  const rows = [
    { userId: 'a', score: 200, accuracyPercent: 100, totalTimeSeconds: 30, joinedAt: '2026-12-01T00:00:00Z' },
    { userId: 'b', score: 150, accuracyPercent: 80, totalTimeSeconds: 40, joinedAt: '2026-12-01T00:00:00Z' },
    { userId: 'c', score: 100, accuracyPercent: 70, totalTimeSeconds: 50, joinedAt: '2026-12-01T00:00:00Z' },
    { userId: 'd', score: 50, accuracyPercent: 50, totalTimeSeconds: 60, joinedAt: '2026-12-01T00:00:00Z' },
  ];

  const settled = computeLeagueOutcomes(rows, 1, 1);
  assert.equal(settled.find((r) => r.userId === 'a')?.outcome, 'promoted');
  assert.equal(settled.find((r) => r.userId === 'b')?.outcome, 'stayed');
  assert.equal(settled.find((r) => r.userId === 'c')?.outcome, 'stayed');
  assert.equal(settled.find((r) => r.userId === 'd')?.outcome, 'relegated');

  // Zero-score players never promote even if in top slot
  const allZero = computeLeagueOutcomes(
    [{ userId: 'z', score: 0, accuracyPercent: 0, totalTimeSeconds: 0, joinedAt: '2026-12-01T00:00:00Z' }],
    1,
    1,
  );
  assert.equal(allZero[0].outcome, 'stayed');
});

test('duel creation, lifecycle transitions, forfeit, and tie-break winner logic', () => {
  assert.equal(validateDuelCreation({ challengerId: 'u1', opponentId: 'u1' }).ok, false);
  assert.equal(
    validateDuelCreation({ challengerId: 'u1', opponentId: 'u2', challengerCompanyId: 'c1', opponentCompanyId: 'c2' }).ok,
    false,
  );
  assert.equal(
    validateDuelCreation({ challengerId: 'u1', opponentId: 'u2', challengerCompanyId: 'c1', opponentCompanyId: 'c1' }).ok,
    true,
  );

  assert.equal(validateDuelTransition('pending', 'accepted', false).ok, false);
  assert.equal(validateDuelTransition('pending', 'accepted', true).ok, true);
  assert.equal(validateDuelTransition('completed', 'forfeited', true).ok, false);

  assert.deepEqual(
    determineDuelWinner({
      challengerId: 'u1',
      opponentId: 'u2',
      challengerScore: 80,
      opponentScore: 90,
      challengerTimeSeconds: 20,
      opponentTimeSeconds: 40,
    }),
    { winnerId: 'u2', result: 'opponent' },
  );

  // Tie score broken by faster completion time
  assert.deepEqual(
    determineDuelWinner({
      challengerId: 'u1',
      opponentId: 'u2',
      challengerScore: 80,
      opponentScore: 80,
      challengerCorrect: 4,
      opponentCorrect: 4,
      challengerTimeSeconds: 25,
      opponentTimeSeconds: 30,
    }),
    { winnerId: 'u1', result: 'challenger' },
  );

  // Exact tie => draw
  assert.deepEqual(
    determineDuelWinner({
      challengerId: 'u1',
      opponentId: 'u2',
      challengerScore: 80,
      opponentScore: 80,
      challengerCorrect: 4,
      opponentCorrect: 4,
      challengerTimeSeconds: 25,
      opponentTimeSeconds: 25,
    }),
    { winnerId: null, result: 'draw' },
  );

  // Forfeit overrides score
  assert.deepEqual(
    determineDuelWinner({
      challengerId: 'u1',
      opponentId: 'u2',
      challengerScore: 100,
      opponentScore: 10,
      challengerTimeSeconds: 10,
      opponentTimeSeconds: 99,
      forfeitedByUserId: 'u1',
    }),
    { winnerId: 'u2', result: 'opponent' },
  );
});

test('learning path eligibility & certificate rules', () => {
  const resBlocked = evaluateLearningPathEligibility({
    userOrg: { companyId: 'c1', branchId: 'b1', unitId: 'u1', departmentId: 'd1', positionId: 'p1' },
    assignment: {
      companyId: 'c1',
      branchId: 'b2',
      prerequisitePathId: 'path-intro',
      dueDate: '2026-12-01T00:00:00Z',
      maxAttempts: 2,
    },
    completedPathIds: [],
    attemptsUsed: 2,
    now: new Date('2026-12-27T00:00:00Z'),
  });
  assert.equal(resBlocked.canAttempt, false);
  assert.equal(resBlocked.matchesOrg, false);
  assert.equal(resBlocked.prerequisiteMet, false);
  assert.equal(resBlocked.isPastDeadline, true);
  assert.equal(resBlocked.attemptsRemaining, 0);

  const resAllowed = evaluateLearningPathEligibility({
    userOrg: { companyId: 'c1', branchId: 'b1', departmentId: 'd1' },
    assignment: {
      companyId: 'c1',
      branchId: 'b1',
      prerequisitePathId: 'path-intro',
      dueDate: '2027-01-10T00:00:00Z',
      maxAttempts: 3,
    },
    completedPathIds: ['path-intro'],
    attemptsUsed: 1,
    now: new Date('2026-12-27T00:00:00Z'),
  });
  assert.equal(resAllowed.canAttempt, true);
  assert.equal(resAllowed.attemptsRemaining, 2);

  assert.equal(isCertificateEligible({ scorePercent: 80, passingScorePercent: 80, issueCertificate: true }), true);
  assert.equal(isCertificateEligible({ scorePercent: 79, passingScorePercent: 80, issueCertificate: true }), false);
  assert.equal(isCertificateEligible({ scorePercent: 95, passingScorePercent: 80, issueCertificate: false }), false);
});

test('notification preferences, quiet hours wrap-around, and webhook SSRF guard', () => {
  assert.equal(isInsideQuietHours('23:30', '22:00', '07:00'), true);
  assert.equal(isInsideQuietHours('06:15', '22:00', '07:00'), true);
  assert.equal(isInsideQuietHours('12:00', '22:00', '07:00'), false);

  const pref = {
    inAppEnabled: true,
    smsEnabled: true,
    emailEnabled: true,
    disabledCategories: ['campaign'],
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
  };

  assert.equal(
    shouldDeliverNotificationChannel({ pref, category: 'campaign', channel: 'in_app', nowHHMM: '12:00' }).deliver,
    false,
  );
  assert.equal(
    shouldDeliverNotificationChannel({ pref, category: 'duel', channel: 'sms', nowHHMM: '23:00' }).reason,
    'quiet_hours',
  );
  assert.equal(
    shouldDeliverNotificationChannel({ pref, category: 'duel', channel: 'in_app', nowHHMM: '23:00' }).deliver,
    true,
  );
  assert.equal(
    shouldDeliverNotificationChannel({ pref, category: 'duel', channel: 'email', nowHHMM: '14:00' }).deliver,
    true,
  );

  assert.equal(validateInternalWebhookUrl('https://notify.solico.local/hooks/sms').ok, true);
  assert.equal(validateInternalWebhookUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateInternalWebhookUrl('file:///etc/passwd').ok, false);
  assert.equal(validateInternalWebhookUrl('https://user:pass@notify.solico.local/hook').ok, false);
});

test('buildAnalyticsKpiSummary computes accurate KPI rates and net circulation', () => {
  const kpi = buildAnalyticsKpiSummary({
    totalActiveEmployees: 200,
    participatingEmployees: 150,
    totalKnowledgeRecords: 400,
    masteredRecords: 100,
    totalQuizSessions: 80,
    passedQuizSessions: 60,
    totalQuestionsAnswered: 500,
    totalCorrectAnswers: 425,
    weakTopicsCount: 12,
    coinsEarned: 15000,
    coinsSpent: 4200,
  });

  assert.deepEqual(kpi, {
    participationRatePercent: 75,
    masteryRatePercent: 25,
    quizPassRatePercent: 75,
    averageAccuracyPercent: 85,
    weakTopicsCount: 12,
    netCoinCirculation: 10800,
  });
});
