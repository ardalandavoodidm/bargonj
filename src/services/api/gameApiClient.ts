/**
 * Server-Authoritative Games & Gamification API Client (Phase 4).
 * - Never sends client-calculated scores, elapsed time, XP, or coins.
 * - Uses Idempotency-Key headers for safe retries on session creation, answers, redemptions, and adjustments.
 * - Surfaces real backend errors without silent demo fallback.
 */

import { API_V1_ROUTES } from '../../contracts/api';
import { bargonjApiClient } from './apiClient';

export type ApiGameMode =
  | 'quick_quiz'
  | 'correct_statements'
  | 'product_challenge'
  | 'daily_challenge'
  | 'smart_review';

export interface SanitizedServerQuestion {
  id: string;
  versionNumber: number;
  productId: string;
  questionType: 'multiple_choice' | 'true_false' | 'select_all' | 'matching' | 'fill_blank';
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  options: Array<{ id: string; text: string }>;
  matchingPrompts?: Array<{ id: string; prompt: string }>;
  matchingChoices?: string[];
}

export interface ServerSessionItem {
  orderIndex: number;
  servedAt: string | null;
  deadlineAt: string | null;
  remainingSeconds: number | null;
  answered: boolean;
  answerReview: {
    questionId: string;
    isCorrect: boolean;
    timedOut: boolean;
    earnedPoints: number;
    selectedAnswerSummary: string | null;
    correctAnswerSummary: string | null;
  } | null;
  question: SanitizedServerQuestion;
}

export interface ServerGameSessionDto {
  id: string;
  mode: ApiGameMode;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED' | 'ABANDONED';
  serverNow: string;
  startedAt: string;
  expiresAt: string | null;
  completedAt: string | null;
  timeLimitPerQuestionSec: number | null;
  totalQuestions: number;
  answeredCount: number;
  result: ServerSessionCompletionResult | null;
  questions: ServerSessionItem[];
}

export interface ServerAnswerInput {
  questionId: string;
  expectedQuestionVersion?: number;
  selectedOptionId?: string;
  selectedOptionIds?: string[];
  matchingSelections?: Record<string, string>;
  blankText?: string;
}

export interface ServerAnswerResponse {
  replayed: boolean;
  answer: {
    id: string;
    questionId: string;
    isCorrect: boolean;
    timedOut: boolean;
    responseTimeMs: number;
    basePoints: number;
    speedBonus: number;
    earnedPoints: number;
    selectedAnswerSummary: string | null;
    correctAnswerSummary: string | null;
    explanation?: string;
  };
}

export interface ServerSessionCompletionResult {
  sessionId: string;
  mode: ApiGameMode;
  completedAt: string;
  scoringRuleVersion: number;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPercent: number;
  basePointsTotal: number;
  speedBonusTotal: number;
  totalPoints: number;
  coinsCreditedTotal: number;
  xpCreditedTotal: number;
  newCoinBalance: number;
  newTotalXp: number;
  newLevel: number;
  currentStreak: number;
  longestStreak: number;
  durationSeconds: number;
}

export interface ServerWalletDto {
  coinBalance: number;
  totalXp: number;
  level: number;
  currentStreak: number;
  longestStreak: number;
  realRewardsEnabled: boolean;
  activeRuleVersion: {
    versionNumber: number;
    label: string;
    realRewardsEnabled: boolean;
  };
}

export interface RedemptionRecordDto {
  id: string;
  userId: string;
  rewardId: string;
  coinCost: number;
  status: 'PENDING_FULFILLMENT' | 'APPROVED' | 'REJECTED' | 'FULFILLED' | 'CANCELLED';
  redeemedAt: string;
  rejectionReason?: string | null;
  fulfillmentNote?: string | null;
  user?: { id: string; displayName: string; employeeCode: string | null };
  reward?: { id: string; title: string; isRealReward: boolean; coinCost: number };
}

export interface ReconciliationReportDto {
  id: string;
  usersScanned: number;
  discrepanciesCnt: number;
  status: 'BALANCED' | 'DISCREPANCY_FOUND';
  createdAt: string;
}

export function createIdempotencyKey(prefix = 'op'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface DailyChallengeDto {
  dailyChallengeKey: string;
  serverDate: string;
  available: boolean;
  alreadyCompleted: boolean;
  activeSessionId?: string | null;
  completedSummary?: {
    id: string;
    status: string;
    completedAt: string | null;
    accuracyPercent: number | null;
    coinsAwarded: number;
    xpAwarded: number;
  } | null;
  question: SanitizedServerQuestion | null;
}

export interface ServerRewardItemDto {
  id: string;
  code: string;
  title: string;
  description: string | null;
  coinCost: number;
  stockRemaining: number | null;
  isRealReward: boolean;
  isActive: boolean;
}

export interface ServerLedgerEntryDto {
  id: string;
  txType: string;
  direction: 'credit' | 'debit';
  amount: number;
  balanceAfter: number;
  referenceId: string;
  description: string;
  createdAt: string;
}

export interface ServerGameHistoryItemDto {
  id: string;
  mode: ApiGameMode;
  status: string;
  totalQuestions: number;
  correctAnswers: number;
  accuracyPercent: number;
  durationSeconds: number;
  totalPoints: number;
  xpAwarded: number;
  coinsAwarded: number;
  startedAt: string;
  completedAt: string | null;
}

export const gameApiClient = {
  getDailyChallenge: () =>
    bargonjApiClient.get<DailyChallengeDto>(API_V1_ROUTES.games.dailyChallenge),

  startSession: (
    payload: {
      mode: ApiGameMode;
      categorySlug?: string;
      productId?: string;
      difficulty?: 'easy' | 'medium' | 'hard';
      questionCount?: number;
    },
    idempotencyKey = createIdempotencyKey('game-start'),
  ) =>
    bargonjApiClient.post<ServerGameSessionDto>(API_V1_ROUTES.games.sessions, payload, {
      idempotencyKey,
    }),

  getActiveSessions: () =>
    bargonjApiClient.get<ServerGameSessionDto[]>(API_V1_ROUTES.games.activeSessions),

  getSession: (sessionId: string) =>
    bargonjApiClient.get<ServerGameSessionDto>(API_V1_ROUTES.games.sessionById(sessionId)),

  submitAnswer: (
    sessionId: string,
    payload: ServerAnswerInput,
    idempotencyKey = createIdempotencyKey('ans'),
  ) =>
    bargonjApiClient.post<ServerAnswerResponse>(
      API_V1_ROUTES.games.submitAnswer(sessionId),
      payload,
      { idempotencyKey },
    ),

  completeSession: (sessionId: string) =>
    bargonjApiClient.post<{ replayed: boolean; result: ServerSessionCompletionResult }>(
      API_V1_ROUTES.games.completeSession(sessionId),
      {},
    ),

  abandonSession: (sessionId: string) =>
    bargonjApiClient.post<{ id: string; status: string }>(
      API_V1_ROUTES.games.abandonSession(sessionId),
      {},
    ),

  getHistory: (query?: { page?: number; pageSize?: number }) =>
    bargonjApiClient.get<ServerGameHistoryItemDto[]>(API_V1_ROUTES.games.history, { query }),

  getWallet: () => bargonjApiClient.get<ServerWalletDto>(API_V1_ROUTES.gamification.wallet),

  getRewards: () =>
    bargonjApiClient.get<ServerRewardItemDto[]>(API_V1_ROUTES.gamification.rewardsCatalog),

  getLedger: (query?: { page?: number; pageSize?: number }) =>
    bargonjApiClient.get<ServerLedgerEntryDto[]>(API_V1_ROUTES.gamification.ledger, { query }),

  getMyRedemptions: () =>
    bargonjApiClient.get<RedemptionRecordDto[]>(API_V1_ROUTES.gamification.myRedemptions),

  redeemReward: (rewardId: string, idempotencyKey = createIdempotencyKey('redeem')) =>
    bargonjApiClient.post(API_V1_ROUTES.gamification.redeemReward(rewardId), {}, { idempotencyKey }),

  listAllRedemptions: (status?: RedemptionRecordDto['status']) =>
    bargonjApiClient.get<RedemptionRecordDto[]>(API_V1_ROUTES.gamification.redemptions, {
      query: status ? { status } : undefined,
    }),

  transitionRedemption: (
    id: string,
    nextStatus: RedemptionRecordDto['status'],
    note?: string,
  ) =>
    bargonjApiClient.patch<RedemptionRecordDto>(
      API_V1_ROUTES.gamification.redemptionStatus(id),
      { nextStatus, note },
    ),

  runReconciliation: () =>
    bargonjApiClient.post<ReconciliationReportDto>(API_V1_ROUTES.gamification.reconcile, {}),

  listReconciliationReports: () =>
    bargonjApiClient.get<ReconciliationReportDto[]>(API_V1_ROUTES.gamification.reconcileReports),
};
