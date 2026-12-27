export type MasteryLevel = 'not_started' | 'viewed' | 'studied' | 'practicing' | 'mastered';

export interface MasteryInput {
  studied: boolean;
  viewCount?: number;
  questionsAnswered: number;
  correctAnswers: number;
  attempts: number;
}

export interface MasteryResult {
  level: MasteryLevel;
  accuracyPercent: number;
  isMastered: boolean;
}

/**
 * Strictly separates product viewing from true mastery.
 * BARGONJ mastery rule: studied === true AND questionsAnswered >= 4
 * AND accuracyPercent >= 85 AND attempts >= 2.
 */
export function determineMasteryLevel(input: MasteryInput): MasteryResult {
  const safeAnswered = Math.max(0, Math.floor(input.questionsAnswered));
  const safeCorrect = Math.min(safeAnswered, Math.max(0, Math.floor(input.correctAnswers)));
  const safeAttempts = Math.max(0, Math.floor(input.attempts));
  const safeViews = Math.max(0, Math.floor(input.viewCount ?? 0));

  const accuracyPercent =
    safeAnswered > 0 ? Math.round((safeCorrect / safeAnswered) * 10000) / 100 : 0;

  if (input.studied && safeAnswered >= 4 && accuracyPercent >= 85 && safeAttempts >= 2) {
    return { level: 'mastered', accuracyPercent, isMastered: true };
  }

  if (safeAnswered > 0 || safeAttempts > 0) {
    return { level: 'practicing', accuracyPercent, isMastered: false };
  }

  if (input.studied) {
    return { level: 'studied', accuracyPercent: 0, isMastered: false };
  }

  if (safeViews > 0) {
    return { level: 'viewed', accuracyPercent: 0, isMastered: false };
  }

  return { level: 'not_started', accuracyPercent: 0, isMastered: false };
}

export const SPACED_REPETITION_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;

export interface SpacedReviewInput {
  currentStage: number;
  isCorrect: boolean;
  todayIso?: string;
}

export interface SpacedReviewResult {
  nextStage: number;
  intervalDays: number;
  nextDueDate: string; // YYYY-MM-DD (UTC)
}

function addUtcDays(isoDate: string, days: number): string {
  const base = isoDate.slice(0, 10);
  const [y, m, d] = base.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Deterministic BARGONJ spaced-repetition scheduler.
 * - Correct answer advances stage along [1, 3, 7, 14, 30] days.
 * - Incorrect answer resets stage to 0 and schedules review for today.
 */
export function computeNextSpacedReview(input: SpacedReviewInput): SpacedReviewResult {
  const today = (input.todayIso ?? new Date().toISOString()).slice(0, 10);
  if (!input.isCorrect) {
    return {
      nextStage: 0,
      intervalDays: 0,
      nextDueDate: today,
    };
  }

  const maxIdx = SPACED_REPETITION_INTERVALS_DAYS.length - 1;
  const clampedCurrent = Math.max(0, Math.min(maxIdx, Math.floor(input.currentStage)));
  const intervalDays = SPACED_REPETITION_INTERVALS_DAYS[clampedCurrent];
  const nextStage = Math.min(maxIdx, clampedCurrent + 1);

  return {
    nextStage,
    intervalDays,
    nextDueDate: addUtcDays(today, intervalDays),
  };
}

export interface RankableParticipant {
  userId: string;
  score: number;
  accuracyPercent: number;
  totalTimeSeconds: number;
  joinedAt: string | Date;
}

export interface RankedParticipant extends RankableParticipant {
  rank: number;
  isTie: boolean;
}

function toTimestamp(value: string | Date): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * Canonical competition/league ranking with strict tie-breaking:
 * 1) score DESC
 * 2) accuracyPercent DESC
 * 3) totalTimeSeconds ASC
 * 4) joinedAt ASC
 * Entries with identical (score, accuracyPercent, totalTimeSeconds) share the same rank and are marked isTie=true.
 */
export function rankParticipantsWithTieBreak<T extends RankableParticipant>(
  rows: T[],
): Array<T & { rank: number; isTie: boolean }> {
  const sorted = [...rows].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.accuracyPercent !== a.accuracyPercent) return b.accuracyPercent - a.accuracyPercent;
    if (a.totalTimeSeconds !== b.totalTimeSeconds) return a.totalTimeSeconds - b.totalTimeSeconds;
    return toTimestamp(a.joinedAt) - toTimestamp(b.joinedAt);
  });

  const tieCounts = new Map<string, number>();
  for (const row of sorted) {
    const key = `${row.score}|${row.accuracyPercent}|${row.totalTimeSeconds}`;
    tieCounts.set(key, (tieCounts.get(key) ?? 0) + 1);
  }

  let currentRank = 0;
  let prevKey = '';
  return sorted.map((row, idx) => {
    const key = `${row.score}|${row.accuracyPercent}|${row.totalTimeSeconds}`;
    if (idx === 0 || key !== prevKey) {
      currentRank = idx + 1;
      prevKey = key;
    }
    return {
      ...row,
      rank: currentRank,
      isTie: (tieCounts.get(key) ?? 0) > 1,
    };
  });
}

export type LeagueOutcome = 'promoted' | 'stayed' | 'relegated';

export function computeLeagueOutcomes<T extends RankableParticipant>(
  rows: T[],
  promotionCount: number,
  relegationCount: number,
): Array<T & { rank: number; isTie: boolean; outcome: LeagueOutcome }> {
  const ranked = rankParticipantsWithTieBreak(rows);
  const total = ranked.length;
  const safePromote = Math.max(0, Math.floor(promotionCount));
  const safeRelegate = Math.max(0, Math.floor(relegationCount));

  return ranked.map((entry, idx) => {
    const position = idx + 1;
    let outcome: LeagueOutcome = 'stayed';
    if (total > 0 && position <= safePromote && entry.score > 0) {
      outcome = 'promoted';
    } else if (total > safePromote && position > total - safeRelegate) {
      outcome = 'relegated';
    }
    return { ...entry, outcome };
  });
}

export type DuelStatus =
  | 'pending'
  | 'accepted'
  | 'active'
  | 'completed'
  | 'declined'
  | 'expired'
  | 'forfeited'
  | 'cancelled';

const ALLOWED_DUEL_TRANSITIONS: Record<DuelStatus, DuelStatus[]> = {
  pending: ['accepted', 'declined', 'expired', 'cancelled'],
  accepted: ['active', 'forfeited', 'expired', 'cancelled'],
  active: ['completed', 'forfeited', 'expired'],
  completed: [],
  declined: [],
  expired: [],
  forfeited: [],
  cancelled: [],
};

export function validateDuelTransition(
  current: DuelStatus,
  next: DuelStatus,
  actorIsParticipant: boolean,
): { ok: boolean; reason?: string } {
  if (!actorIsParticipant) {
    return { ok: false, reason: 'Only duel participants may perform this action.' };
  }
  const allowed = ALLOWED_DUEL_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    return { ok: false, reason: `Invalid duel status transition from ${current} to ${next}.` };
  }
  return { ok: true };
}

export interface DuelOutcomeInput {
  challengerId: string;
  opponentId: string;
  challengerScore: number;
  opponentScore: number;
  challengerCorrect?: number;
  opponentCorrect?: number;
  challengerTimeSeconds: number;
  opponentTimeSeconds: number;
  forfeitedByUserId?: string | null;
}

export function determineDuelWinner(
  duel: DuelOutcomeInput,
): { winnerId: string | null; result: 'challenger' | 'opponent' | 'draw' } {
  if (duel.forfeitedByUserId === duel.challengerId) {
    return { winnerId: duel.opponentId, result: 'opponent' };
  }
  if (duel.forfeitedByUserId === duel.opponentId) {
    return { winnerId: duel.challengerId, result: 'challenger' };
  }

  if (duel.challengerScore !== duel.opponentScore) {
    return duel.challengerScore > duel.opponentScore
      ? { winnerId: duel.challengerId, result: 'challenger' }
      : { winnerId: duel.opponentId, result: 'opponent' };
  }

  const cCorrect = duel.challengerCorrect ?? 0;
  const oCorrect = duel.opponentCorrect ?? 0;
  if (cCorrect !== oCorrect) {
    return cCorrect > oCorrect
      ? { winnerId: duel.challengerId, result: 'challenger' }
      : { winnerId: duel.opponentId, result: 'opponent' };
  }

  if (duel.challengerTimeSeconds !== duel.opponentTimeSeconds) {
    return duel.challengerTimeSeconds < duel.opponentTimeSeconds
      ? { winnerId: duel.challengerId, result: 'challenger' }
      : { winnerId: duel.opponentId, result: 'opponent' };
  }

  return { winnerId: null, result: 'draw' };
}

export function validateDuelCreation(input: {
  challengerId: string;
  opponentId: string;
  challengerCompanyId?: string | null;
  opponentCompanyId?: string | null;
}): { ok: boolean; reason?: string } {
  if (!input.challengerId || !input.opponentId) {
    return { ok: false, reason: 'Both challenger and opponent are required.' };
  }
  if (input.challengerId === input.opponentId) {
    return { ok: false, reason: 'Self-duels are not permitted.' };
  }
  if (
    input.challengerCompanyId &&
    input.opponentCompanyId &&
    input.challengerCompanyId !== input.opponentCompanyId
  ) {
    return { ok: false, reason: 'Cross-company duels are not permitted.' };
  }
  return { ok: true };
}

export interface UserOrgScope {
  companyId?: string | null;
  branchId?: string | null;
  unitId?: string | null;
  departmentId?: string | null;
  positionId?: string | null;
}

export interface LearningPathAssignmentScope {
  companyId?: string | null;
  branchId?: string | null;
  unitId?: string | null;
  departmentId?: string | null;
  positionId?: string | null;
  prerequisitePathId?: string | null;
  dueDate?: string | Date | null;
  maxAttempts?: number | null;
  passingScorePercent?: number;
  issueCertificate?: boolean;
}

export interface LearningPathEligibilityResult {
  matchesOrg: boolean;
  prerequisiteMet: boolean;
  isPastDeadline: boolean;
  attemptsRemaining: number | null;
  canAttempt: boolean;
  reasons: string[];
}

export function evaluateLearningPathEligibility(input: {
  userOrg: UserOrgScope;
  assignment: LearningPathAssignmentScope;
  completedPathIds: string[];
  attemptsUsed: number;
  now?: Date;
}): LearningPathEligibilityResult {
  const { userOrg, assignment, completedPathIds, attemptsUsed } = input;
  const now = input.now ?? new Date();
  const reasons: string[] = [];

  const matchesOrg =
    (!assignment.companyId || assignment.companyId === userOrg.companyId) &&
    (!assignment.branchId || assignment.branchId === userOrg.branchId) &&
    (!assignment.unitId || assignment.unitId === userOrg.unitId) &&
    (!assignment.departmentId || assignment.departmentId === userOrg.departmentId) &&
    (!assignment.positionId || assignment.positionId === userOrg.positionId);
  if (!matchesOrg) {
    reasons.push('User organizational scope does not match assignment.');
  }

  const prerequisiteMet =
    !assignment.prerequisitePathId || completedPathIds.includes(assignment.prerequisitePathId);
  if (!prerequisiteMet) {
    reasons.push('Prerequisite learning path has not been completed.');
  }

  const dueMs = assignment.dueDate ? new Date(assignment.dueDate).getTime() : null;
  const isPastDeadline = dueMs !== null && Number.isFinite(dueMs) && now.getTime() > dueMs;
  if (isPastDeadline) {
    reasons.push('Assignment deadline has passed.');
  }

  const safeMax =
    assignment.maxAttempts !== undefined && assignment.maxAttempts !== null
      ? Math.max(1, Math.floor(assignment.maxAttempts))
      : null;
  const attemptsRemaining = safeMax !== null ? Math.max(0, safeMax - Math.max(0, attemptsUsed)) : null;
  if (attemptsRemaining !== null && attemptsRemaining <= 0) {
    reasons.push('Maximum allowed attempts reached.');
  }

  return {
    matchesOrg,
    prerequisiteMet,
    isPastDeadline,
    attemptsRemaining,
    canAttempt: matchesOrg && prerequisiteMet && !isPastDeadline && (attemptsRemaining === null || attemptsRemaining > 0),
    reasons,
  };
}

export function isCertificateEligible(input: {
  scorePercent: number;
  passingScorePercent: number;
  issueCertificate: boolean;
}): boolean {
  return Boolean(input.issueCertificate && input.scorePercent >= input.passingScorePercent);
}

export type NotificationChannel = 'in_app' | 'sms' | 'email';

export interface NotificationPreferenceInput {
  inAppEnabled: boolean;
  smsEnabled: boolean;
  emailEnabled: boolean;
  disabledCategories: string[];
  quietHoursStart?: string | null; // "HH:MM"
  quietHoursEnd?: string | null; // "HH:MM"
}

function parseHHMM(value: string | null | undefined): number | null {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hh, mm] = value.split(':').map((p) => Number.parseInt(p, 10));
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function isInsideQuietHours(
  nowHHMM: string,
  quietStart?: string | null,
  quietEnd?: string | null,
): boolean {
  const nowMin = parseHHMM(nowHHMM);
  const startMin = parseHHMM(quietStart);
  const endMin = parseHHMM(quietEnd);
  if (nowMin === null || startMin === null || endMin === null || startMin === endMin) {
    return false;
  }
  if (startMin < endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  // Wrap-around midnight (e.g., 22:00 -> 07:00)
  return nowMin >= startMin || nowMin < endMin;
}

export function shouldDeliverNotificationChannel(input: {
  pref: NotificationPreferenceInput;
  category: string;
  channel: NotificationChannel;
  nowHHMM: string;
}): { deliver: boolean; reason?: string } {
  const { pref, category, channel, nowHHMM } = input;
  if (pref.disabledCategories.includes(category)) {
    return { deliver: false, reason: 'category_disabled' };
  }

  if (channel === 'in_app' && !pref.inAppEnabled) {
    return { deliver: false, reason: 'channel_disabled' };
  }
  if (channel === 'sms' && !pref.smsEnabled) {
    return { deliver: false, reason: 'channel_disabled' };
  }
  if (channel === 'email' && !pref.emailEnabled) {
    return { deliver: false, reason: 'channel_disabled' };
  }

  // Quiet hours suppress outbound SMS/email interrupts while keeping in-app inbox intact.
  if (
    channel !== 'in_app' &&
    isInsideQuietHours(nowHHMM, pref.quietHoursStart, pref.quietHoursEnd)
  ) {
    return { deliver: false, reason: 'quiet_hours' };
  }

  return { deliver: true };
}

/**
 * SSRF guard for optional internal SMS/Email webhook URLs.
 * Allows http/https only, blocks credentials in URL, cloud metadata IPs, and link-local hosts.
 */
export function validateInternalWebhookUrl(rawUrl: string): { ok: boolean; reason?: string } {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { ok: false, reason: 'Webhook URL is empty.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Invalid webhook URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Only http and https webhook protocols are allowed.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded credentials in webhook URLs are not permitted.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host.startsWith('169.254.') ||
    host === '0.0.0.0'
  ) {
    return { ok: false, reason: 'Metadata and unspecified hosts are blocked for webhook delivery.' };
  }
  return { ok: true };
}

export interface AnalyticsKpiInput {
  totalActiveEmployees: number;
  participatingEmployees: number;
  totalKnowledgeRecords: number;
  masteredRecords: number;
  totalQuizSessions: number;
  passedQuizSessions: number;
  totalQuestionsAnswered: number;
  totalCorrectAnswers: number;
  weakTopicsCount: number;
  coinsEarned: number;
  coinsSpent: number;
}

export interface AnalyticsKpiSummary {
  participationRatePercent: number;
  masteryRatePercent: number;
  quizPassRatePercent: number;
  averageAccuracyPercent: number;
  weakTopicsCount: number;
  netCoinCirculation: number;
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((Math.max(0, part) / whole) * 10000) / 100;
}

export function buildAnalyticsKpiSummary(input: AnalyticsKpiInput): AnalyticsKpiSummary {
  return {
    participationRatePercent: pct(input.participatingEmployees, input.totalActiveEmployees),
    masteryRatePercent: pct(input.masteredRecords, input.totalKnowledgeRecords),
    quizPassRatePercent: pct(input.passedQuizSessions, input.totalQuizSessions),
    averageAccuracyPercent: pct(input.totalCorrectAnswers, input.totalQuestionsAnswered),
    weakTopicsCount: Math.max(0, Math.floor(input.weakTopicsCount)),
    netCoinCirculation: Math.round((input.coinsEarned - input.coinsSpent) * 100) / 100,
  };
}
