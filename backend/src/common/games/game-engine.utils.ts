/**
 * Pure, Zero-Dependency Server-Authoritative Game & Gamification Engine Utilities.
 * - Strictly strips answers & explanations before sending questions to clients.
 * - Evaluates all 5 BARGONJ question types: multiple_choice, true_false, select_all, matching, fill_blank.
 * - Enforces server-clock timing, deadline expiration, speed bonus gating, ownership, and version matching.
 * - Provides append-only ledger reconciliation and reward redemption workflow validation.
 */

export type SupportedQuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'select_all'
  | 'matching'
  | 'fill_blank';

export type ServerGameModeId =
  | 'quick_quiz'
  | 'correct_statements'
  | 'product_challenge'
  | 'daily_challenge'
  | 'smart_review';

export type ServerSessionStatus = 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED' | 'ABANDONED';

export type RedemptionWorkflowStatus =
  | 'PENDING_FULFILLMENT'
  | 'APPROVED'
  | 'REJECTED'
  | 'FULFILLED'
  | 'CANCELLED';

export interface ServerScoringRules {
  versionNumber: number;
  correctPoints: number;
  incorrectPoints: number;
  maxSpeedBonus: number;
  networkGraceSeconds: number;
  timerSecondsByMode: Record<ServerGameModeId, number | null>;
  coinsPerCorrectAnswer: number;
  xpPerCorrectAnswer: number;
  dailyChallengeRewardCoins: number;
  dailyChallengeRewardXp: number;
  accuracy90BonusCoins: number;
  accuracy90BonusXp: number;
  scheduledReviewBonusCoins: number;
  scheduledReviewBonusXp: number;
  streak7BonusCoins: number;
  streak7BonusXp: number;
  streak30BonusCoins: number;
  streak30BonusXp: number;
  levelThresholds: number[];
}

export const DEFAULT_SERVER_SCORING_RULES_V1: ServerScoringRules = {
  versionNumber: 1,
  correctPoints: 100,
  incorrectPoints: 0,
  maxSpeedBonus: 20,
  networkGraceSeconds: 3,
  timerSecondsByMode: {
    quick_quiz: 25,
    correct_statements: 35,
    product_challenge: 35,
    daily_challenge: null,
    smart_review: null,
  },
  coinsPerCorrectAnswer: 8,
  xpPerCorrectAnswer: 15,
  dailyChallengeRewardCoins: 40,
  dailyChallengeRewardXp: 60,
  accuracy90BonusCoins: 15,
  accuracy90BonusXp: 25,
  scheduledReviewBonusCoins: 15,
  scheduledReviewBonusXp: 20,
  streak7BonusCoins: 50,
  streak7BonusXp: 100,
  streak30BonusCoins: 200,
  streak30BonusXp: 350,
  levelThresholds: [0, 300, 750, 1400, 2300, 3500, 5000],
};

export interface QuestionOptionItem {
  id: string;
  text: string;
}

export interface QuestionMatchingPair {
  id: string;
  prompt: string;
  match: string;
}

export interface InternalQuestionSnapshot {
  id: string;
  versionNumber: number;
  productId: string;
  questionType: SupportedQuestionType;
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  explanation: string;
  contentSource: string;
  sourceVerified: boolean;
  contentStatus: string;
  options: QuestionOptionItem[];
  correctAnswer?: string;
  correctOptionIds?: string[];
  matchingPairs?: QuestionMatchingPair[];
}

export interface SanitizedQuestionForClient {
  id: string;
  versionNumber: number;
  productId: string;
  questionType: SupportedQuestionType;
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  options: QuestionOptionItem[];
  matchingPrompts?: Array<{ id: string; prompt: string }>;
  matchingChoices?: string[];
}

export interface ClientAnswerSubmission {
  selectedOptionId?: string;
  selectedOptionIds?: string[];
  matchingSelections?: Record<string, string>;
  blankText?: string;
}

export interface StatementFeedbackItem {
  id: string;
  text: string;
  selected: boolean;
  isActuallyCorrect: boolean;
}

export interface ServerAnswerEvaluation {
  isCorrect: boolean;
  timedOut: boolean;
  serverElapsedMs: number;
  serverElapsedSeconds: number;
  basePoints: number;
  speedBonus: number;
  earnedPoints: number;
  selectedAnswerSummary: string;
  correctAnswerSummary: string;
  explanation: string;
  statementFeedback?: StatementFeedbackItem[];
}

/**
 * Deterministic Fisher-Yates shuffle helper (never leaks answer ordering).
 */
export function deterministicShuffle<T>(items: readonly T[], seedText: string): T[] {
  const copy = [...items];
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    seed ^= seedText.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const nextRand = () => {
    seed += 0x6d2b79f5;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Normalizes Persian/Arabic characters and whitespace for fair fill-in-the-blank grading.
 */
export function normalizeBlankAnswer(text: string): string {
  return text
    .trim()
    .replace(/\u200c/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * STRICT boundary projection: strips ALL answer keys, explanations, and correct matching pairs
 * before sending a question to any frontend client.
 */
export function sanitizeQuestionForClient(
  snapshot: InternalQuestionSnapshot,
  shuffleSeed?: string,
): SanitizedQuestionForClient {
  const sanitized: SanitizedQuestionForClient = {
    id: snapshot.id,
    versionNumber: snapshot.versionNumber,
    productId: snapshot.productId,
    questionType: snapshot.questionType,
    difficulty: snapshot.difficulty,
    prompt: snapshot.prompt,
    options: (snapshot.options ?? []).map((opt) => ({
      id: String(opt.id),
      text: String(opt.text),
    })),
  };

  if (snapshot.questionType === 'matching') {
    const pairs = snapshot.matchingPairs ?? [];
    sanitized.matchingPrompts = pairs.map((p) => ({
      id: String(p.id),
      prompt: String(p.prompt),
    }));
    const rawChoices = pairs.map((p) => String(p.match));
    sanitized.matchingChoices = deterministicShuffle(
      rawChoices,
      shuffleSeed ?? `${snapshot.id}:v${snapshot.versionNumber}`,
    );
  }

  return sanitized;
}

/**
 * Parses raw Prisma Question JSON payload into a strongly typed InternalQuestionSnapshot.
 */
export function buildQuestionSnapshotFromRecord(record: {
  id: string;
  versionNumber: number;
  productId: string;
  questionType: string;
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  explanation: string | null;
  contentSource: string | null;
  sourceVerified: boolean;
  contentStatus: string;
  payload: unknown;
}): InternalQuestionSnapshot {
  const p = (record.payload && typeof record.payload === 'object'
    ? record.payload
    : {}) as Record<string, unknown>;

  const rawOriginalType =
    typeof p.originalQuestionType === 'string' ? p.originalQuestionType : record.questionType;

  const allowedTypes: SupportedQuestionType[] = [
    'multiple_choice',
    'true_false',
    'select_all',
    'matching',
    'fill_blank',
  ];
  const resolvedType: SupportedQuestionType = allowedTypes.includes(
    rawOriginalType as SupportedQuestionType,
  )
    ? (rawOriginalType as SupportedQuestionType)
    : record.questionType === 'ordering'
      ? 'matching'
      : 'multiple_choice';

  const options: QuestionOptionItem[] = Array.isArray(p.options)
    ? p.options
        .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
        .map((o) => ({ id: String(o.id ?? ''), text: String(o.text ?? '') }))
        .filter((o) => o.id.length > 0)
    : [];

  const correctOptionIds = Array.isArray(p.correctOptionIds)
    ? p.correctOptionIds.map((id) => String(id)).filter((id) => id.length > 0)
    : undefined;

  const matchingPairs: QuestionMatchingPair[] | undefined = Array.isArray(p.matchingPairs)
    ? p.matchingPairs
        .filter((pair): pair is Record<string, unknown> => Boolean(pair && typeof pair === 'object'))
        .map((pair) => ({
          id: String(pair.id ?? ''),
          prompt: String(pair.prompt ?? ''),
          match: String(pair.match ?? ''),
        }))
        .filter((pair) => pair.id.length > 0)
    : undefined;

  return {
    id: record.id,
    versionNumber: record.versionNumber,
    productId: record.productId,
    questionType: resolvedType,
    difficulty: record.difficulty,
    prompt: record.prompt,
    explanation: record.explanation ?? '',
    contentSource: record.contentSource ?? '',
    sourceVerified: record.sourceVerified,
    contentStatus: record.contentStatus,
    options,
    correctAnswer: typeof p.correctAnswer === 'string' ? p.correctAnswer : undefined,
    correctOptionIds,
    matchingPairs,
  };
}

/**
 * Checks whether a question is strictly eligible to appear in employee games.
 */
export function isQuestionEligibleForGame(q: {
  contentStatus: string;
  isArchived?: boolean;
  sourceVerified: boolean;
  contentSource: string | null;
  explanation: string | null;
}): boolean {
  return (
    q.contentStatus === 'Published' &&
    q.isArchived !== true &&
    q.sourceVerified === true &&
    Boolean(q.contentSource && q.contentSource.trim().length > 0) &&
    Boolean(q.explanation && q.explanation.trim().length > 0)
  );
}

/**
 * Validates ownership, session lifecycle, question membership, version match, and expiry.
 */
export function validateAnswerSubmissionContext(params: {
  sessionOwnerId: string;
  actorUserId: string;
  sessionStatus: ServerSessionStatus;
  sessionExpiresAt: Date | null;
  now: Date;
  questionBelongsToSession: boolean;
  expectedQuestionVersion?: number;
  actualQuestionVersion: number;
  alreadyAnswered: boolean;
  matchingIdempotencyKey: boolean;
}): { ok: true; replayExisting?: boolean } | { ok: false; code: 'FORBIDDEN' | 'BAD_REQUEST' | 'CONFLICT'; message: string } {
  if (params.sessionOwnerId !== params.actorUserId) {
    return { ok: false, code: 'FORBIDDEN', message: 'این نشست بازی متعلق به شما نیست.' };
  }
  if (params.alreadyAnswered) {
    if (params.matchingIdempotencyKey) {
      return { ok: true, replayExisting: true };
    }
    return { ok: false, code: 'CONFLICT', message: 'پاسخ این سؤال قبلاً ثبت شده است.' };
  }
  if (params.sessionStatus !== 'IN_PROGRESS') {
    return { ok: false, code: 'CONFLICT', message: 'این نشست بازی فعال نیست.' };
  }
  if (params.sessionExpiresAt && params.now.getTime() > params.sessionExpiresAt.getTime()) {
    return { ok: false, code: 'CONFLICT', message: 'مهلت نشست بازی به پایان رسیده است.' };
  }
  if (!params.questionBelongsToSession) {
    return { ok: false, code: 'BAD_REQUEST', message: 'این سؤال متعلق به نشست فعلی نیست.' };
  }
  if (
    params.expectedQuestionVersion !== undefined &&
    params.expectedQuestionVersion !== params.actualQuestionVersion
  ) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'نسخه سؤال ارسال‌شده با نسخه قفل‌شده آزمون هم‌خوانی ندارد.',
    };
  }
  return { ok: true };
}

/**
 * Server-authoritative evaluator for all 5 question types.
 * Uses strictly SERVER timestamps (`submittedAt - servedAt`); never trusts client time or score.
 */
export function evaluateServerAnswer(params: {
  snapshot: InternalQuestionSnapshot;
  answer: ClientAnswerSubmission;
  servedAt: Date;
  submittedAt: Date;
  timeLimitSeconds: number | null;
  rules?: ServerScoringRules;
}): ServerAnswerEvaluation {
  const rules = params.rules ?? DEFAULT_SERVER_SCORING_RULES_V1;
  const rawElapsedMs = params.submittedAt.getTime() - params.servedAt.getTime();
  // Clamp against negative clock skew; never allow client to gain unfair negative elapsed time.
  const serverElapsedMs = Math.max(0, rawElapsedMs);
  const serverElapsedSeconds = serverElapsedMs / 1000;

  const timedOut =
    params.timeLimitSeconds !== null &&
    params.timeLimitSeconds > 0 &&
    serverElapsedSeconds > params.timeLimitSeconds + Math.max(0, rules.networkGraceSeconds);

  const q = params.snapshot;
  const input = params.answer ?? {};
  let isCorrect = false;
  let selectedAnswerSummary = 'پاسخی ثبت نشد';
  let correctAnswerSummary = '';
  let statementFeedback: StatementFeedbackItem[] | undefined;

  if (q.questionType === 'multiple_choice') {
    const correctId = q.correctAnswer ?? '';
    const selectedOpt = q.options.find((o) => o.id === input.selectedOptionId);
    const correctOpt = q.options.find((o) => o.id === correctId);
    isCorrect = !timedOut && Boolean(selectedOpt) && selectedOpt?.id === correctId;
    selectedAnswerSummary = timedOut
      ? 'زمان به پایان رسید'
      : selectedOpt?.text ?? 'پاسخی انتخاب نشد';
    correctAnswerSummary = correctOpt?.text ?? correctId;
  } else if (q.questionType === 'true_false') {
    const toLabel = (v?: string) => (v === 'true' ? 'درست' : v === 'false' ? 'نادرست' : 'انتخاب نشده');
    const correctVal = q.correctAnswer ?? '';
    isCorrect =
      !timedOut &&
      (input.selectedOptionId === 'true' || input.selectedOptionId === 'false') &&
      input.selectedOptionId === correctVal;
    selectedAnswerSummary = timedOut ? 'زمان به پایان رسید' : toLabel(input.selectedOptionId);
    correctAnswerSummary = toLabel(correctVal);
  } else if (q.questionType === 'select_all') {
    const correctIds = new Set(q.correctOptionIds ?? []);
    const selectedIds = new Set(
      timedOut ? [] : Array.isArray(input.selectedOptionIds) ? input.selectedOptionIds.map(String) : [],
    );
    statementFeedback = q.options.map((opt) => ({
      id: opt.id,
      text: opt.text,
      selected: selectedIds.has(opt.id),
      isActuallyCorrect: correctIds.has(opt.id),
    }));
    isCorrect =
      !timedOut &&
      correctIds.size > 0 &&
      selectedIds.size === correctIds.size &&
      [...correctIds].every((id) => selectedIds.has(id));
    selectedAnswerSummary = timedOut
      ? 'زمان به پایان رسید'
      : q.options
          .filter((o) => selectedIds.has(o.id))
          .map((o) => o.text)
          .join(' | ') || 'موردی انتخاب نشد';
    correctAnswerSummary = q.options
      .filter((o) => correctIds.has(o.id))
      .map((o) => o.text)
      .join(' | ');
  } else if (q.questionType === 'matching') {
    const pairs = q.matchingPairs ?? [];
    const selections =
      input.matchingSelections && typeof input.matchingSelections === 'object'
        ? input.matchingSelections
        : {};
    isCorrect =
      !timedOut &&
      pairs.length > 0 &&
      pairs.every((pair) => selections[pair.id] === pair.match);
    selectedAnswerSummary = timedOut
      ? 'زمان به پایان رسید'
      : pairs.map((pair) => `${pair.prompt} ← ${selections[pair.id] ?? 'بدون پاسخ'}`).join(' | ');
    correctAnswerSummary = pairs.map((pair) => `${pair.prompt} ← ${pair.match}`).join(' | ');
  } else if (q.questionType === 'fill_blank') {
    const userNorm = normalizeBlankAnswer(typeof input.blankText === 'string' ? input.blankText : '');
    const acceptedList = (q.correctAnswer ?? '')
      .split(/[\/،]/)
      .map((part) => normalizeBlankAnswer(part))
      .filter(Boolean);
    isCorrect = !timedOut && userNorm.length > 0 && acceptedList.includes(userNorm);
    selectedAnswerSummary = timedOut
      ? 'زمان به پایان رسید'
      : (typeof input.blankText === 'string' && input.blankText.trim()) || 'پاسخی وارد نشد';
    correctAnswerSummary = q.correctAnswer ?? '';
  }

  const basePoints = isCorrect ? rules.correctPoints : rules.incorrectPoints;
  let speedBonus = 0;
  if (
    isCorrect &&
    params.timeLimitSeconds !== null &&
    params.timeLimitSeconds > 0 &&
    rules.maxSpeedBonus > 0
  ) {
    const clampedSec = Math.max(0, Math.min(params.timeLimitSeconds, serverElapsedSeconds));
    const remainingRatio = (params.timeLimitSeconds - clampedSec) / params.timeLimitSeconds;
    speedBonus = Math.round(rules.maxSpeedBonus * remainingRatio);
  }

  return {
    isCorrect,
    timedOut,
    serverElapsedMs: Math.round(serverElapsedMs),
    serverElapsedSeconds: Math.round(serverElapsedSeconds * 10) / 10,
    basePoints,
    speedBonus,
    earnedPoints: basePoints + speedBonus,
    selectedAnswerSummary,
    correctAnswerSummary,
    explanation: q.explanation,
    statementFeedback,
  };
}

export interface ComputedSessionRewards {
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPercent: number;
  basePointsTotal: number;
  speedBonusTotal: number;
  totalPoints: number;
  baseCoins: number;
  bonusCoins: number;
  totalCoins: number;
  baseXp: number;
  bonusXp: number;
  totalXp: number;
}

export function computeSessionRewards(
  mode: ServerGameModeId,
  evaluations: ReadonlyArray<{ isCorrect: boolean; basePoints: number; speedBonus: number }>,
  rules: ServerScoringRules = DEFAULT_SERVER_SCORING_RULES_V1,
): ComputedSessionRewards {
  const totalQuestions = evaluations.length;
  const correctCount = evaluations.filter((e) => e.isCorrect).length;
  const incorrectCount = totalQuestions - correctCount;
  const accuracyPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const basePointsTotal = evaluations.reduce((sum, e) => sum + e.basePoints, 0);
  const speedBonusTotal = evaluations.reduce((sum, e) => sum + e.speedBonus, 0);

  let baseCoins = 0;
  let baseXp = 0;
  let bonusCoins = 0;
  let bonusXp = 0;

  if (mode === 'daily_challenge') {
    if (correctCount > 0) {
      baseCoins = rules.dailyChallengeRewardCoins;
      baseXp = rules.dailyChallengeRewardXp;
    }
  } else {
    baseCoins = correctCount * Math.max(0, rules.coinsPerCorrectAnswer);
    baseXp = correctCount * Math.max(0, rules.xpPerCorrectAnswer);

    if (mode === 'smart_review' && totalQuestions > 0) {
      bonusCoins += rules.scheduledReviewBonusCoins;
      bonusXp += rules.scheduledReviewBonusXp;
    }
    if (accuracyPercent >= 90 && totalQuestions > 0) {
      bonusCoins += rules.accuracy90BonusCoins;
      bonusXp += rules.accuracy90BonusXp;
    }
  }

  return {
    totalQuestions,
    correctCount,
    incorrectCount,
    accuracyPercent,
    basePointsTotal,
    speedBonusTotal,
    totalPoints: basePointsTotal + speedBonusTotal,
    baseCoins,
    bonusCoins,
    totalCoins: baseCoins + bonusCoins,
    baseXp,
    bonusXp,
    totalXp: baseXp + bonusXp,
  };
}

export function computeLevelFromXp(
  totalXp: number,
  thresholds: readonly number[] = DEFAULT_SERVER_SCORING_RULES_V1.levelThresholds,
): number {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const sorted = [...thresholds].sort((a, b) => a - b);
  if (sorted.length === 0) return 1;
  let level = 1;
  for (let i = 0; i < sorted.length; i += 1) {
    if (safeXp >= sorted[i]) {
      level = i + 1;
    } else {
      break;
    }
  }
  return level;
}

export function getServerIsoDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function computeServerStreak(
  activeDates: readonly string[],
  todayIso: string,
): { currentStreak: number; longestStreak: number } {
  const uniqueSorted = Array.from(new Set(activeDates)).sort();
  if (uniqueSorted.length === 0) return { currentStreak: 0, longestStreak: 0 };

  const toDayNum = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
  };

  let longest = 1;
  let running = 1;
  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const diff = toDayNum(uniqueSorted[i]) - toDayNum(uniqueSorted[i - 1]);
    if (diff === 1) {
      running += 1;
      if (running > longest) longest = running;
    } else if (diff > 1) {
      running = 1;
    }
  }

  const dayNums = new Set(uniqueSorted.map(toDayNum));
  const todayNum = toDayNum(todayIso);
  let cursor = dayNums.has(todayNum)
    ? todayNum
    : dayNums.has(todayNum - 1)
      ? todayNum - 1
      : -1;
  let current = 0;
  while (cursor >= 0 && dayNums.has(cursor)) {
    current += 1;
    cursor -= 1;
  }

  return { currentStreak: current, longestStreak: Math.max(longest, current) };
}

export interface RedemptionTransitionCheck {
  allowed: boolean;
  shouldRefund: boolean;
  reason?: string;
}

const ALLOWED_REDEMPTION_TRANSITIONS: Record<RedemptionWorkflowStatus, RedemptionWorkflowStatus[]> = {
  PENDING_FULFILLMENT: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['FULFILLED', 'CANCELLED'],
  REJECTED: [],
  FULFILLED: [],
  CANCELLED: [],
};

export function validateRedemptionTransition(
  current: RedemptionWorkflowStatus,
  next: RedemptionWorkflowStatus,
  note?: string,
): RedemptionTransitionCheck {
  const allowedTargets = ALLOWED_REDEMPTION_TRANSITIONS[current] ?? [];
  if (!allowedTargets.includes(next)) {
    return {
      allowed: false,
      shouldRefund: false,
      reason: `تغییر وضعیت از ${current} به ${next} مجاز نیست.`,
    };
  }
  if ((next === 'REJECTED' || next === 'CANCELLED') && (!note || note.trim().length < 3)) {
    return {
      allowed: false,
      shouldRefund: false,
      reason: 'ثبت علت رد یا لغو درخواست جایزه الزامی است.',
    };
  }
  return {
    allowed: true,
    shouldRefund: next === 'REJECTED' || next === 'CANCELLED',
  };
}

export interface LedgerReconciliationResult {
  balanced: boolean;
  ledgerCoinBalance: number;
  storedCoinBalance: number;
  coinDiff: number;
  ledgerXpTotal: number;
  storedXpTotal: number;
  xpDiff: number;
  negativeBalance: boolean;
  duplicateReferences: string[];
}

/**
 * Verifies exact mathematical equality between cached user balances and immutable ledgers.
 */
export function reconcileWalletLedger(params: {
  storedCoinBalance: number;
  storedXpTotal: number;
  coinTransactions: ReadonlyArray<{ amount: number; referenceId: string }>;
  xpEvents: ReadonlyArray<{ amount: number; referenceId: string }>;
}): LedgerReconciliationResult {
  const seenCoinRefs = new Set<string>();
  const duplicateReferences: string[] = [];
  let ledgerCoinBalance = 0;

  for (const tx of params.coinTransactions) {
    if (seenCoinRefs.has(tx.referenceId)) {
      duplicateReferences.push(`coin:${tx.referenceId}`);
    } else {
      seenCoinRefs.add(tx.referenceId);
    }
    ledgerCoinBalance += tx.amount;
  }

  const seenXpRefs = new Set<string>();
  let ledgerXpTotal = 0;
  for (const ev of params.xpEvents) {
    if (seenXpRefs.has(ev.referenceId)) {
      duplicateReferences.push(`xp:${ev.referenceId}`);
    } else {
      seenXpRefs.add(ev.referenceId);
    }
    ledgerXpTotal += ev.amount;
  }

  const coinDiff = params.storedCoinBalance - ledgerCoinBalance;
  const xpDiff = params.storedXpTotal - ledgerXpTotal;
  const negativeBalance = params.storedCoinBalance < 0 || ledgerCoinBalance < 0;

  return {
    balanced: coinDiff === 0 && xpDiff === 0 && !negativeBalance && duplicateReferences.length === 0,
    ledgerCoinBalance,
    storedCoinBalance: params.storedCoinBalance,
    coinDiff,
    ledgerXpTotal,
    storedXpTotal: params.storedXpTotal,
    xpDiff,
    negativeBalance,
    duplicateReferences,
  };
}

/**
 * Enforces that real-world rewards remain blocked unless BOTH system flag and rule version enable them.
 */
export function canRedeemRewardItem(params: {
  isActive: boolean;
  isRealReward: boolean;
  envRealRewardsEnabled: boolean;
  ruleVersionRealRewardsEnabled: boolean;
  stockRemaining: number | null;
  singleClaim: boolean;
  alreadyClaimedCount: number;
  userBalance: number;
  coinCost: number;
}): { allowed: true } | { allowed: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT'; message: string } {
  if (!params.isActive) {
    return { allowed: false, code: 'NOT_FOUND', message: 'این پاداش فعال نیست.' };
  }
  if (
    params.isRealReward &&
    (!params.envRealRewardsEnabled || !params.ruleVersionRealRewardsEnabled)
  ) {
    return {
      allowed: false,
      code: 'FORBIDDEN',
      message: 'دریافت پاداش‌های واقعی تا تأیید نهایی امنیت و مالی غیرفعال است.',
    };
  }
  if (params.singleClaim && params.alreadyClaimedCount > 0) {
    return {
      allowed: false,
      code: 'CONFLICT',
      message: 'این پاداش یک‌بارمصرف قبلاً توسط شما دریافت شده است.',
    };
  }
  if (params.stockRemaining !== null && params.stockRemaining <= 0) {
    return { allowed: false, code: 'CONFLICT', message: 'موجودی این پاداش به اتمام رسیده است.' };
  }
  if (params.coinCost <= 0 || params.userBalance < params.coinCost) {
    return {
      allowed: false,
      code: 'CONFLICT',
      message: 'موجودی سولی‌کوین شما برای دریافت این پاداش کافی نیست.',
    };
  }
  return { allowed: true };
}
