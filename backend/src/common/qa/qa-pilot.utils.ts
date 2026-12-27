import crypto from 'node:crypto';

export interface ReadinessCheckItem {
  checkKey: string;
  title: string;
  passed: boolean;
  mandatory?: boolean;
}

export interface ReadinessGateResult {
  allowed: boolean;
  totalChecks: number;
  passedChecks: number;
  failedKeys: string[];
  reason?: string;
}

/**
 * Server-side Pilot Readiness Gate.
 * Strictly blocks activation unless at least one check exists and ALL mandatory checks pass.
 */
export function evaluatePilotReadinessGate(
  checks: ReadonlyArray<ReadinessCheckItem>,
): ReadinessGateResult {
  if (!checks.length) {
    return {
      allowed: false,
      totalChecks: 0,
      passedChecks: 0,
      failedKeys: [],
      reason: 'چک‌لیست آمادگی پایلوت خالی است و امکان فعال‌سازی وجود ندارد.',
    };
  }

  const mandatoryChecks = checks.filter((c) => c.mandatory !== false);
  const failedKeys = mandatoryChecks.filter((c) => !c.passed).map((c) => c.checkKey);
  const passedChecks = mandatoryChecks.filter((c) => c.passed).length;

  if (failedKeys.length > 0) {
    return {
      allowed: false,
      totalChecks: mandatoryChecks.length,
      passedChecks,
      failedKeys,
      reason: `تعداد ${failedKeys.length} مورد الزامی از چک‌لیست آمادگی هنوز تأیید نشده است.`,
    };
  }

  return {
    allowed: true,
    totalChecks: mandatoryChecks.length,
    passedChecks,
    failedKeys: [],
  };
}

export interface PilotAssessmentScoreResult {
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
}

/**
 * Server-authoritative pilot pre/post assessment scorer.
 * Rejects empty answer keys or client-injected numeric scores.
 */
export function computeServerPilotAssessmentScore(params: {
  submittedAnswers: Record<string, string>;
  answerKey: Record<string, string>;
}): PilotAssessmentScoreResult {
  const keys = Object.keys(params.answerKey);
  if (keys.length === 0) {
    throw new Error('Pilot assessment answer key cannot be empty.');
  }

  let correctAnswers = 0;
  for (const questionId of keys) {
    const expected = String(params.answerKey[questionId] ?? '').trim();
    const given = String(params.submittedAnswers[questionId] ?? '').trim();
    if (expected.length > 0 && given === expected) {
      correctAnswers += 1;
    }
  }

  const scorePercent = Math.round((correctAnswers / keys.length) * 10000) / 100;
  return {
    totalQuestions: keys.length,
    correctAnswers,
    scorePercent,
  };
}

const FORBIDDEN_PII_SURVEY_KEYS = new Set([
  'userid',
  'user_id',
  'email',
  'phone',
  'mobile',
  'employeecode',
  'employee_code',
  'nationalid',
  'national_id',
  'displayname',
  'display_name',
  'fullname',
  'name',
  'ip',
  'ipaddress',
  'ip_address',
]);

/**
 * Strips any direct PII fields from anonymous pilot surveys and computes
 * an opaque non-reversible anonymous token so survey answers remain private.
 */
export function sanitizeAnonymousSurveyPayload(raw: Record<string, unknown>): {
  anonymousId: string;
  responses: Record<string, unknown>;
  strippedKeys: string[];
} {
  const responses: Record<string, unknown> = {};
  const strippedKeys: string[] = [];

  for (const [key, value] of Object.entries(raw ?? {})) {
    if (FORBIDDEN_PII_SURVEY_KEYS.has(key.toLowerCase())) {
      strippedKeys.push(key);
      continue;
    }
    responses[key] = value;
  }

  const anonymousId = `anon-${crypto.randomBytes(12).toString('hex')}`;
  return { anonymousId, responses, strippedKeys };
}

export type RolloutDecisionType =
  | 'hold'
  | 'extend_pilot'
  | 'approve_public_launch'
  | 'approve_real_rewards'
  | 'rollback';

export function validatePilotRolloutDecision(params: {
  decision: RolloutDecisionType;
  rationale: string;
  actorRole: string;
  readinessPassed: boolean;
  pilotStatus: string;
}): { allowed: boolean; reason?: string } {
  if (!params.rationale || params.rationale.trim().length < 10) {
    return {
      allowed: false,
      reason: 'ثبت دلیل مدیریتی (حداقل ۱۰ کاراکتر) برای تصمیم انتشار الزامی است.',
    };
  }

  if (
    params.decision === 'approve_public_launch' ||
    params.decision === 'approve_real_rewards'
  ) {
    if (params.actorRole !== 'super_admin') {
      return {
        allowed: false,
        reason: 'انتشار عمومی یا فعال‌سازی پاداش واقعی تنها توسط مدیر ارشد (super_admin) مجاز است.',
      };
    }
    if (!params.readinessPassed) {
      return {
        allowed: false,
        reason: 'تا زمانی که تمام موارد چک‌لیست آمادگی پاس نشده‌اند، تأیید انتشار یا پاداش واقعی مسدود است.',
      };
    }
    if (params.pilotStatus !== 'active' && params.pilotStatus !== 'completed') {
      return {
        allowed: false,
        reason: 'پیش از انتشار عمومی یا فعال‌سازی پاداش واقعی، پایلوت باید در وضعیت فعال یا تکمیل‌شده باشد.',
      };
    }
  }

  return { allowed: true };
}
