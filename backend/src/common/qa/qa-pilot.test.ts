import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeServerPilotAssessmentScore,
  evaluatePilotReadinessGate,
  sanitizeAnonymousSurveyPayload,
  validatePilotRolloutDecision,
} from './qa-pilot.utils.js';

test('evaluatePilotReadinessGate blocks empty or incomplete checklists', () => {
  assert.equal(evaluatePilotReadinessGate([]).allowed, false);

  const partial = evaluatePilotReadinessGate([
    { checkKey: 'backup_tested', title: 'تست بکاپ', passed: true },
    { checkKey: 'ssl_verified', title: 'گواهی SSL', passed: false },
  ]);
  assert.equal(partial.allowed, false);
  assert.deepEqual(partial.failedKeys, ['ssl_verified']);

  const allPass = evaluatePilotReadinessGate([
    { checkKey: 'backup_tested', title: 'تست بکاپ', passed: true },
    { checkKey: 'ssl_verified', title: 'گواهی SSL', passed: true },
    { checkKey: 'optional_note', title: 'یادداشت اختیاری', passed: false, mandatory: false },
  ]);
  assert.equal(allPass.allowed, true);
  assert.equal(allPass.passedChecks, 2);
});

test('computeServerPilotAssessmentScore scores exclusively from server answer key', () => {
  const scored = computeServerPilotAssessmentScore({
    submittedAnswers: { q1: 'a', q2: 'c', q3: 'd', q4: 'b' },
    answerKey: { q1: 'a', q2: 'b', q3: 'd', q4: 'b' },
  });
  assert.deepEqual(scored, {
    totalQuestions: 4,
    correctAnswers: 3,
    scorePercent: 75,
  });

  assert.throws(() =>
    computeServerPilotAssessmentScore({ submittedAnswers: { q1: 'a' }, answerKey: {} }),
  );
});

test('sanitizeAnonymousSurveyPayload strips direct PII and generates opaque anonymousId', () => {
  const out = sanitizeAnonymousSurveyPayload({
    userId: 'u-123',
    email: 'person@example.com',
    employeeCode: 'EMP-99',
    ipAddress: '10.0.0.5',
    satisfaction: 5,
    comment: 'تجربه آموزشی بسیار روان بود.',
  });

  assert.ok(out.anonymousId.startsWith('anon-'));
  assert.equal('userId' in out.responses, false);
  assert.equal('email' in out.responses, false);
  assert.equal('employeeCode' in out.responses, false);
  assert.equal('ipAddress' in out.responses, false);
  assert.equal(out.responses.satisfaction, 5);
  assert.equal(out.strippedKeys.length, 4);
});

test('validatePilotRolloutDecision gates public launch and real rewards behind super_admin + passed readiness', () => {
  assert.equal(
    validatePilotRolloutDecision({
      decision: 'approve_public_launch',
      rationale: 'همه تست‌های پایلوت و امنیتی روی سرور واقعی تأیید شده‌اند.',
      actorRole: 'org_admin',
      readinessPassed: true,
      pilotStatus: 'completed',
    }).allowed,
    false,
  );

  assert.equal(
    validatePilotRolloutDecision({
      decision: 'approve_real_rewards',
      rationale: 'همه تست‌های پایلوت و امنیتی روی سرور واقعی تأیید شده‌اند.',
      actorRole: 'super_admin',
      readinessPassed: false,
      pilotStatus: 'active',
    }).allowed,
    false,
  );

  assert.equal(
    validatePilotRolloutDecision({
      decision: 'approve_public_launch',
      rationale: 'تمام معیارهای موفقیت و چک‌لیست آمادگی در پایلوت کنترل‌شده تأیید شد.',
      actorRole: 'super_admin',
      readinessPassed: true,
      pilotStatus: 'completed',
    }).allowed,
    true,
  );
});
