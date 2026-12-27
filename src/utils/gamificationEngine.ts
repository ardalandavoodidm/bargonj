import type {
  BadgeDefinition,
  GameSessionResult,
  GamificationConfig,
  GamificationUserState,
  MissionDefinition,
  MissionProgressItem,
  NumeralLocale,
  Product,
  ProductKnowledgeRecord,
  RewardCatalogItem,
  RewardRedemptionRecord,
  RewardRuleConfig,
  RewardRuleId,
  SoliCoinTransaction,
  TransactionDirection,
  TransactionType,
  UnlockedBadgeRecord,
  UserProgressState,
  XpLevelDefinition,
} from '../types/domain';
import { createNowDisplayTimestamp } from './adminLogic';
import { formatNumber } from './formatters';
import type { LearningPathProgress } from './learningEngine';

// ---------- Local Date & Week Helpers (consistent user local date) ----------

/**
 * Formats a JS Date into local YYYY-MM-DD without UTC shifting.
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map((part) => Number.parseInt(part, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return new Date(y, m - 1, d);
}

export function addLocalDays(isoDate: string, days: number): string {
  const base = parseLocalIsoDate(isoDate);
  base.setDate(base.getDate() + days);
  return getLocalIsoDate(base);
}

export function diffLocalDays(laterIso: string, earlierIso: string): number {
  const later = parseLocalIsoDate(laterIso).getTime();
  const earlier = parseLocalIsoDate(earlierIso).getTime();
  return Math.round((later - earlier) / (24 * 60 * 60 * 1000));
}

/**
 * Returns the Saturday-starting Persian calendar week start date (local YYYY-MM-DD).
 */
export function getLocalWeekStartIso(isoDate: string = getLocalIsoDate()): string {
  const dt = parseLocalIsoDate(isoDate);
  // JS getDay(): 0 = Sun ... 6 = Sat. In Iran, week starts Saturday (offset 0 on Sat, 1 on Sun, ..., 6 on Fri).
  const offsetFromSaturday = (dt.getDay() + 1) % 7;
  dt.setDate(dt.getDate() - offsetFromSaturday);
  return getLocalIsoDate(dt);
}

export function getLocalWeekEndIso(isoDate: string = getLocalIsoDate()): string {
  return addLocalDays(getLocalWeekStartIso(isoDate), 6);
}

export interface WeekCalendarDay {
  isoDate: string;
  labelShort: string;
  dayNumberLabel: string;
  isToday: boolean;
  isActive: boolean;
  isFuture: boolean;
}

const PERSIAN_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

function formatPersianCalendarDay(dt: Date, numeralLocale: NumeralLocale): string {
  try {
    const raw = new Intl.DateTimeFormat(
      numeralLocale === 'fa' ? 'fa-IR-u-ca-persian' : 'fa-IR-u-ca-persian-nu-latn',
      { day: 'numeric' }
    ).format(dt);
    return raw;
  } catch {
    return formatNumber(dt.getDate(), numeralLocale);
  }
}

export function buildWeeklyStreakCalendar(
  activeLocalDates: string[],
  todayIso: string = getLocalIsoDate(),
  numeralLocale: NumeralLocale = 'fa'
): WeekCalendarDay[] {
  const activeSet = new Set(activeLocalDates);
  const weekStart = getLocalWeekStartIso(todayIso);
  return PERSIAN_WEEKDAYS_SHORT.map((labelShort, index) => {
    const isoDate = addLocalDays(weekStart, index);
    const dt = parseLocalIsoDate(isoDate);
    return {
      isoDate,
      labelShort,
      dayNumberLabel: formatPersianCalendarDay(dt, numeralLocale),
      isToday: isoDate === todayIso,
      isActive: activeSet.has(isoDate),
      isFuture: isoDate > todayIso,
    };
  });
}

// ---------- Streak Calculation ----------

export interface ComputedStreakInfo {
  currentStreak: number;
  longestStreak: number;
  isActiveToday: boolean;
}

/**
 * Computes current & longest consecutive learning streak strictly from local active dates.
 * Simply opening the app or browsing products must never add a date here.
 */
export function computeLearningStreak(
  activeLocalDates: string[],
  todayIso: string = getLocalIsoDate()
): ComputedStreakInfo {
  const uniqueSorted = Array.from(new Set(activeLocalDates)).sort();
  if (uniqueSorted.length === 0) {
    return { currentStreak: 0, longestStreak: 0, isActiveToday: false };
  }

  let longest = 1;
  let running = 1;
  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const delta = diffLocalDays(uniqueSorted[i], uniqueSorted[i - 1]);
    if (delta === 1) {
      running += 1;
      if (running > longest) longest = running;
    } else if (delta > 1) {
      running = 1;
    }
  }

  const activeSet = new Set(uniqueSorted);
  const isActiveToday = activeSet.has(todayIso);
  const yesterdayIso = addLocalDays(todayIso, -1);

  let current = 0;
  let cursor = isActiveToday ? todayIso : activeSet.has(yesterdayIso) ? yesterdayIso : '';
  while (cursor && activeSet.has(cursor)) {
    current += 1;
    cursor = addLocalDays(cursor, -1);
  }

  return {
    currentStreak: current,
    longestStreak: Math.max(longest, current),
    isActiveToday,
  };
}

export function recordMeaningfulStreakDay(
  state: GamificationUserState,
  localIsoDate: string = getLocalIsoDate()
): GamificationUserState {
  if (state.streak.activeLocalDates.includes(localIsoDate)) {
    return state;
  }
  const nextDates = [...state.streak.activeLocalDates, localIsoDate].sort();
  const computed = computeLearningStreak(nextDates, localIsoDate);
  return {
    ...state,
    streak: {
      activeLocalDates: nextDates,
      longestStreakDays: Math.max(state.streak.longestStreakDays, computed.longestStreak),
    },
  };
}

// ---------- Transaction Ledger & Wallet Math ----------

export interface WalletSummary {
  currentBalance: number;
  totalEarned: number;
  totalSpent: number;
  totalAdjustmentsNet: number;
  transactionCount: number;
}

/**
 * Computes wallet balance strictly by folding over the auditable transaction ledger.
 */
export function computeWalletSummary(transactions: SoliCoinTransaction[]): WalletSummary {
  let totalEarned = 0;
  let totalSpent = 0;
  let totalAdjustmentsNet = 0;

  for (const tx of transactions) {
    const amt = Math.max(0, Math.round(tx.amount));
    if (tx.type === 'earned') {
      totalEarned += tx.direction === 'debit' ? -amt : amt;
    } else if (tx.type === 'spent') {
      totalSpent += tx.direction === 'credit' ? -amt : amt;
    } else {
      totalAdjustmentsNet += tx.direction === 'debit' ? -amt : amt;
    }
  }

  const currentBalance = totalEarned - totalSpent + totalAdjustmentsNet;
  return {
    currentBalance: Math.max(0, currentBalance),
    totalEarned: Math.max(0, totalEarned),
    totalSpent: Math.max(0, totalSpent),
    totalAdjustmentsNet,
    transactionCount: transactions.length,
  };
}

export function generateTransactionId(existingCount: number): string {
  const num = 1001 + existingCount;
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `TX-${num}-${suffix}`;
}

export interface AppendTransactionResult {
  added: boolean;
  transaction?: SoliCoinTransaction;
  nextState: GamificationUserState;
}

/**
 * Appends a SoliCoin transaction if its `referenceId` does not already exist in the ledger.
 * Guarantees duplicate rewards or duplicate redemptions are strictly blocked.
 */
export function appendLedgerTransaction(
  state: GamificationUserState,
  params: {
    userId: string;
    type: TransactionType;
    direction?: TransactionDirection;
    amount: number;
    description: string;
    relatedActivity: string;
    referenceId: string;
    isoDate?: string;
    timestamp?: string;
    isDemoRecord?: boolean;
  }
): AppendTransactionResult {
  const cleanAmount = Math.round(params.amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    return { added: false, nextState: state };
  }
  if (!params.referenceId.trim()) {
    return { added: false, nextState: state };
  }
  if (state.transactions.some((t) => t.referenceId === params.referenceId)) {
    return { added: false, nextState: state };
  }

  const direction: TransactionDirection =
    params.direction ?? (params.type === 'spent' ? 'debit' : 'credit');

  const tx: SoliCoinTransaction = {
    id: generateTransactionId(state.transactions.length),
    userId: params.userId,
    type: params.type,
    direction,
    amount: cleanAmount,
    description: params.description,
    isoDate: params.isoDate ?? getLocalIsoDate(),
    timestamp: params.timestamp ?? createNowDisplayTimestamp(),
    relatedActivity: params.relatedActivity,
    referenceId: params.referenceId,
    isDemoRecord: params.isDemoRecord ?? true,
  };

  return {
    added: true,
    transaction: tx,
    nextState: {
      ...state,
      transactions: [tx, ...state.transactions],
    },
  };
}

/**
 * Records XP separately from SoliCoins with idempotent reference keys.
 */
export function grantXpOnce(
  state: GamificationUserState,
  referenceId: string,
  xpAmount: number
): { added: boolean; nextState: GamificationUserState } {
  const clean = Math.round(xpAmount);
  if (!Number.isFinite(clean) || clean <= 0 || !referenceId.trim()) {
    return { added: false, nextState: state };
  }
  if (Object.prototype.hasOwnProperty.call(state.xpEventLedger, referenceId)) {
    return { added: false, nextState: state };
  }
  return {
    added: true,
    nextState: {
      ...state,
      xpEventLedger: {
        ...state.xpEventLedger,
        [referenceId]: clean,
      },
    },
  };
}

export function computeTotalXpFromLedger(baseXp: number, state: GamificationUserState): number {
  const bonus = Object.values(state.xpEventLedger).reduce(
    (sum, val) => sum + (Number.isFinite(val) ? val : 0),
    0
  );
  return Math.max(0, Math.round(baseXp + bonus));
}

// ---------- Progressive 7-Level XP System ----------

export interface GamifiedLevelProgress {
  level: number;
  levelTitle: string;
  levelDescription: string;
  accentTone: XpLevelDefinition['accentTone'];
  totalXp: number;
  currentLevelThreshold: number;
  nextLevelThreshold: number | null;
  nextLevelTitle: string | null;
  currentLevelXp: number;
  xpForNextLevel: number;
  remainingXp: number;
  percent: number;
  isMaxLevel: boolean;
}

export function calculateGamifiedLevelProgress(
  totalXp: number,
  levels: XpLevelDefinition[]
): GamifiedLevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const sorted = [...levels].sort((a, b) => a.requiredXp - b.requiredXp);
  if (sorted.length === 0) {
    return {
      level: 1,
      levelTitle: 'تازه‌وارد',
      levelDescription: '',
      accentTone: 'neutral',
      totalXp: safeXp,
      currentLevelThreshold: 0,
      nextLevelThreshold: 300,
      nextLevelTitle: 'جویای دانش',
      currentLevelXp: safeXp,
      xpForNextLevel: 300,
      remainingXp: Math.max(0, 300 - safeXp),
      percent: Math.min(100, Math.round((safeXp / 300) * 100)),
      isMaxLevel: false,
    };
  }

  let currentIdx = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    if (safeXp >= sorted[i].requiredXp) {
      currentIdx = i;
    } else {
      break;
    }
  }

  const current = sorted[currentIdx];
  const next = sorted[currentIdx + 1] ?? null;

  if (!next) {
    return {
      level: current.level,
      levelTitle: current.nameFa,
      levelDescription: current.description,
      accentTone: current.accentTone,
      totalXp: safeXp,
      currentLevelThreshold: current.requiredXp,
      nextLevelThreshold: null,
      nextLevelTitle: null,
      currentLevelXp: safeXp - current.requiredXp,
      xpForNextLevel: 0,
      remainingXp: 0,
      percent: 100,
      isMaxLevel: true,
    };
  }

  const span = Math.max(1, next.requiredXp - current.requiredXp);
  const progressInLevel = Math.max(0, safeXp - current.requiredXp);
  const percent = Math.min(100, Math.round((progressInLevel / span) * 100));

  return {
    level: current.level,
    levelTitle: current.nameFa,
    levelDescription: current.description,
    accentTone: current.accentTone,
    totalXp: safeXp,
    currentLevelThreshold: current.requiredXp,
    nextLevelThreshold: next.requiredXp,
    nextLevelTitle: next.nameFa,
    currentLevelXp: progressInLevel,
    xpForNextLevel: span,
    remainingXp: Math.max(0, next.requiredXp - safeXp),
    percent,
    isMaxLevel: false,
  };
}

// ---------- Rule Helper ----------

export function getRewardRule(
  config: GamificationConfig,
  ruleId: RewardRuleId
): RewardRuleConfig | undefined {
  return config.rewardRules.find((r) => r.id === ruleId);
}

// ---------- Badges & Achievements Evaluation ----------

export interface BadgeEvaluationContext {
  products: Product[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  reviewedProductIds: string[];
  gameHistory: GameSessionResult[];
  pathProgressList: LearningPathProgress[];
  streakDays: number;
  bestCorrectAnswerStreak: number;
}

export interface BadgeProgressItem {
  badge: BadgeDefinition;
  currentValue: number;
  threshold: number;
  percent: number;
  unlocked: boolean;
  unlockedRecord?: UnlockedBadgeRecord;
}

export function evaluateBadgeMetric(
  badge: BadgeDefinition,
  ctx: BadgeEvaluationContext
): number {
  const productById = new Map(ctx.products.map((p) => [p.id, p]));
  const studiedIds = new Set<string>(ctx.reviewedProductIds);
  for (const [prodId, rec] of Object.entries(ctx.productKnowledge)) {
    if (rec.studied) studiedIds.add(prodId);
  }
  const masteredProducts = ctx.products.filter(
    (p) => ctx.productKnowledge[p.id]?.masteryLevel === 'mastered'
  );

  switch (badge.metric) {
    case 'products_studied':
      return studiedIds.size;
    case 'products_mastered':
      return masteredProducts.length;
    case 'correct_streak':
      return ctx.bestCorrectAnswerStreak;
    case 'max_game_accuracy': {
      const completed = ctx.gameHistory.filter((g) => g.totalQuestions > 0);
      if (completed.length === 0) return 0;
      return Math.max(...completed.map((g) => g.accuracyPercent));
    }
    case 'perfect_game_count':
      return ctx.gameHistory.filter((g) => g.totalQuestions > 0 && g.accuracyPercent === 100).length;
    case 'learning_streak_days':
      return ctx.streakDays;
    case 'categories_explored': {
      const cats = new Set<string>();
      for (const id of studiedIds) {
        const prod = productById.get(id);
        if (prod) cats.add(prod.category);
      }
      for (const g of ctx.gameHistory) {
        for (const ans of g.answers) {
          cats.add(ans.categoryId);
        }
      }
      return cats.size;
    }
    case 'paths_completed':
      return ctx.pathProgressList.filter((p) => p.status === 'completed').length;
    case 'categories_with_mastery': {
      const masteredCats = new Set(masteredProducts.map((p) => p.category));
      return masteredCats.size;
    }
  }
}

export function computeBadgeProgressList(
  badges: BadgeDefinition[],
  unlockedMap: Record<string, UnlockedBadgeRecord>,
  ctx: BadgeEvaluationContext
): BadgeProgressItem[] {
  return badges
    .filter((b) => b.enabled)
    .map((badge) => {
      const currentValue = evaluateBadgeMetric(badge, ctx);
      const safeThreshold = Math.max(1, badge.threshold);
      const existingUnlock = unlockedMap[badge.id];
      const unlocked = Boolean(existingUnlock) || currentValue >= safeThreshold;
      const percent = unlocked ? 100 : Math.min(99, Math.round((currentValue / safeThreshold) * 100));
      return {
        badge,
        currentValue,
        threshold: safeThreshold,
        percent,
        unlocked,
        unlockedRecord: existingUnlock,
      };
    });
}

// ---------- Daily & Weekly Missions Evaluation ----------

function getSessionLocalDate(session: GameSessionResult): string {
  // Prefer session.isoDate (YYYY-MM-DD); otherwise fallback to today
  return /^\d{4}-\d{2}-\d{2}$/.test(session.isoDate) ? session.isoDate : getLocalIsoDate();
}

export function computeMissionProgressList(params: {
  missions: MissionDefinition[];
  progress: UserProgressState;
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  todayIso?: string;
}): MissionProgressItem[] {
  const todayIso = params.todayIso ?? getLocalIsoDate();
  const weekStartIso = getLocalWeekStartIso(todayIso);
  const weekEndIso = getLocalWeekEndIso(todayIso);
  const claimedSet = new Set(params.progress.gamification.claimedMissionKeys);

  const studyDates = params.progress.learningProfile.productStudyDates;
  const studiedTodayIds = Object.entries(studyDates)
    .filter(([, dt]) => dt === todayIso)
    .map(([pid]) => pid);
  const studiedWeekIds = Object.entries(studyDates)
    .filter(([, dt]) => dt >= weekStartIso && dt <= weekEndIso)
    .map(([pid]) => pid);

  const sessionsToday = params.progress.gameHistory.filter(
    (g) => getSessionLocalDate(g) === todayIso
  );
  const sessionsWeek = params.progress.gameHistory.filter((g) => {
    const dt = getSessionLocalDate(g);
    return dt >= weekStartIso && dt <= weekEndIso;
  });

  const reviewSessionsToday = sessionsToday.filter((g) => g.mode === 'smart_review');
  const reviewedQuestionsToday = reviewSessionsToday.reduce((sum, g) => sum + g.totalQuestions, 0);

  const masteredCount = Object.values(params.productKnowledge).filter(
    (rec) => rec.masteryLevel === 'mastered'
  ).length;

  const weekAnswered = sessionsWeek.reduce((sum, g) => sum + g.totalQuestions, 0);
  const weekCorrect = sessionsWeek.reduce((sum, g) => sum + g.correctCount, 0);
  const weekAccuracy = weekAnswered > 0 ? Math.round((weekCorrect / weekAnswered) * 100) : 0;

  return params.missions
    .filter((m) => m.enabled)
    .map((mission) => {
      const isDaily = mission.period === 'daily';
      const periodKey = isDaily ? `daily:${todayIso}` : `weekly:${weekStartIso}`;
      const deadlineIso = isDaily ? todayIso : weekEndIso;

      let current = 0;
      switch (mission.metric) {
        case 'study_product':
          current = isDaily ? studiedTodayIds.length : studiedWeekIds.length;
          break;
        case 'complete_game':
          current = isDaily
            ? sessionsToday.filter((g) => g.mode !== 'smart_review').length
            : sessionsWeek.filter((g) => g.mode !== 'smart_review').length;
          break;
        case 'review_incorrect':
          current = isDaily
            ? reviewedQuestionsToday
            : sessionsWeek
                .filter((g) => g.mode === 'smart_review')
                .reduce((sum, g) => sum + g.totalQuestions, 0);
          break;
        case 'complete_scheduled_review':
          current = isDaily
            ? reviewSessionsToday.length
            : sessionsWeek.filter((g) => g.mode === 'smart_review').length;
          break;
        case 'master_product':
          current = masteredCount;
          break;
        case 'complete_learning_activity':
          current = isDaily ? sessionsToday.length : sessionsWeek.length;
          break;
        case 'accuracy_percent':
          current = weekAnswered > 0 ? weekAccuracy : 0;
          break;
      }

      const safeTarget = Math.max(1, mission.target);
      const completed =
        mission.metric === 'accuracy_percent'
          ? weekAnswered > 0 && current >= safeTarget
          : current >= safeTarget;
      const percent = Math.min(100, Math.round((Math.min(current, safeTarget) / safeTarget) * 100));
      const claimKey = `mission:${mission.id}:${periodKey}`;

      return {
        mission,
        current,
        target: safeTarget,
        percent,
        completed,
        rewardClaimed: claimedSet.has(claimKey),
        deadlineIso,
        periodKey,
      };
    });
}

// ---------- Reward Redemption Flow ----------

export interface RedemptionResult {
  success: boolean;
  error?: string;
  nextState: GamificationUserState;
  redemption?: RewardRedemptionRecord;
  transaction?: SoliCoinTransaction;
}

export function redeemCatalogReward(params: {
  userId: string;
  state: GamificationUserState;
  reward: RewardCatalogItem;
  isoDate?: string;
}): RedemptionResult {
  const { userId, state, reward } = params;
  const isoDate = params.isoDate ?? getLocalIsoDate();

  if (!reward.available) {
    return {
      success: false,
      error: 'این پاداش در حال حاضر ناموجود است.',
      nextState: state,
    };
  }

  if (reward.singleClaim && state.redemptions.some((r) => r.rewardId === reward.id)) {
    return {
      success: false,
      error: 'این پاداش یک‌بارمصرف قبلاً توسط شما دریافت شده است.',
      nextState: state,
    };
  }

  const wallet = computeWalletSummary(state.transactions);
  if (wallet.currentBalance < reward.costCoins) {
    return {
      success: false,
      error: 'موجودی سولی‌کوین شما برای دریافت این پاداش کافی نیست.',
      nextState: state,
    };
  }

  const referenceId = reward.singleClaim
    ? `redeem:${reward.id}`
    : `redeem:${reward.id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`;

  const txResult = appendLedgerTransaction(state, {
    userId,
    type: 'spent',
    direction: 'debit',
    amount: reward.costCoins,
    description: `دریافت پاداش نمایشی: ${reward.nameFa}`,
    relatedActivity: 'مرکز پاداش‌ها',
    referenceId,
    isoDate,
    isDemoRecord: true,
  });

  if (!txResult.added || !txResult.transaction) {
    return {
      success: false,
      error: 'این تراکنش قبلاً ثبت شده است.',
      nextState: state,
    };
  }

  const redemption: RewardRedemptionRecord = {
    id: `RDM-${Date.now().toString(36).toUpperCase()}`,
    rewardId: reward.id,
    rewardNameFa: reward.nameFa,
    costCoins: reward.costCoins,
    isoDate,
    timestamp: createNowDisplayTimestamp(),
    statusLabel: 'دریافت‌شده (نمایشی)',
    transactionId: txResult.transaction.id,
    isDemoRecord: true,
  };

  return {
    success: true,
    redemption,
    transaction: txResult.transaction,
    nextState: {
      ...txResult.nextState,
      redemptions: [redemption, ...txResult.nextState.redemptions],
      equippedProfileFrameRewardId:
        reward.category === 'profile_frame' && !txResult.nextState.equippedProfileFrameRewardId
          ? reward.id
          : txResult.nextState.equippedProfileFrameRewardId,
    },
  };
}

// ---------- Centralized Reward Engine ----------

export type GamificationTriggerEvent =
  | { kind: 'study_product'; product: Product }
  | { kind: 'game_session'; result: GameSessionResult }
  | { kind: 'daily_challenge'; result: GameSessionResult; dailyKey: string }
  | { kind: 'sync_only' };

export interface GamificationEvaluationOutput {
  nextGamification: GamificationUserState;
  coinsAwarded: number;
  xpAwarded: number;
  newTransactions: SoliCoinTransaction[];
  newlyUnlockedBadges: BadgeDefinition[];
  completedMissionTitles: string[];
  rewardNotes: string[];
}

/**
 * Single centralized, idempotent reward engine evaluating:
 * 1. Meaningful streak tracking (local date)
 * 2. Eligible activity rewards (never browsing!)
 * 3. Newly mastered product rewards (`mastery:<productId>`)
 * 4. Newly completed learning path rewards (`path:<pathId>`)
 * 5. 7-day & 30-day streak milestone rewards (`streak:7`, `streak:30`)
 * 6. Daily & Weekly mission auto-completion rewards (`mission:<id>:<periodKey>`)
 * 7. Automatic achievement/badge unlocks across all 4 categories
 */
export function evaluateAndApplyGamification(params: {
  userId: string;
  progress: UserProgressState;
  config: GamificationConfig;
  products: Product[];
  productKnowledge: Record<string, ProductKnowledgeRecord>;
  pathProgressList: LearningPathProgress[];
  trigger: GamificationTriggerEvent;
  todayIso?: string;
}): GamificationEvaluationOutput {
  const { userId, config, products, productKnowledge, pathProgressList, trigger } = params;
  const todayIso = params.todayIso ?? getLocalIsoDate();
  let state: GamificationUserState = params.progress.gamification;

  let coinsAwarded = 0;
  let xpAwarded = 0;
  const newTransactions: SoliCoinTransaction[] = [];
  const completedMissionTitles: string[] = [];
  const rewardNotes: string[] = [];

  const creditOnce = (
    refId: string,
    coins: number,
    xp: number,
    description: string,
    relatedActivity: string
  ) => {
    if (coins > 0) {
      const txRes = appendLedgerTransaction(state, {
        userId,
        type: 'earned',
        direction: 'credit',
        amount: coins,
        description,
        relatedActivity,
        referenceId: refId,
        isoDate: todayIso,
      });
      if (txRes.added && txRes.transaction) {
        state = txRes.nextState;
        coinsAwarded += coins;
        newTransactions.push(txRes.transaction);
      }
    }
    if (xp > 0) {
      const xpRes = grantXpOnce(state, refId, xp);
      if (xpRes.added) {
        state = xpRes.nextState;
        xpAwarded += xp;
      }
    }
  };

  // 1. Apply trigger-specific rewards & streak recording
  if (trigger.kind === 'study_product') {
    state = recordMeaningfulStreakDay(state, todayIso);
    const refId = `study:${trigger.product.id}`;
    const xpRes = grantXpOnce(state, refId, config.xpPerProductStudy);
    if (xpRes.added) {
      state = xpRes.nextState;
      xpAwarded += config.xpPerProductStudy;
      rewardNotes.push(`ثبت مطالعه محصول (${trigger.product.name})`);
    }
    if (config.coinsPerProductStudy > 0) {
      creditOnce(
        refId,
        config.coinsPerProductStudy,
        0,
        `مطالعه محصول: ${trigger.product.name}`,
        'مطالعه محصول'
      );
    }
  } else if (trigger.kind === 'game_session') {
    const res = trigger.result;
    state = recordMeaningfulStreakDay(state, todayIso);

    // Track consecutive correct answer streak across game answers
    let runningStreak = state.currentCorrectAnswerStreak;
    let bestStreak = state.bestCorrectAnswerStreak;
    for (const ans of res.answers) {
      if (ans.isCorrect) {
        runningStreak += 1;
        if (runningStreak > bestStreak) bestStreak = runningStreak;
      } else {
        runningStreak = 0;
      }
    }
    state = {
      ...state,
      currentCorrectAnswerStreak: runningStreak,
      bestCorrectAnswerStreak: bestStreak,
    };

    // Base earned rewards from correct answers ONLY (wrong answers never earn reward)
    if (res.correctCount > 0) {
      const baseCoins = res.correctCount * Math.max(0, config.coinsPerCorrectAnswer);
      const baseXp = res.correctCount * Math.max(0, config.xpPerCorrectAnswer);
      creditOnce(
        `game-base:${res.id}`,
        baseCoins,
        baseXp,
        `تکمیل ${res.modeLabelFa} (${res.correctCount} پاسخ صحیح)`,
        res.modeLabelFa
      );
    }

    // Scheduled Smart Review reward rule
    if (res.mode === 'smart_review' && res.totalQuestions > 0) {
      const reviewRule = getRewardRule(config, 'scheduled_review');
      if (reviewRule?.enabled) {
        const before = coinsAwarded;
        creditOnce(
          `review:${res.id}`,
          reviewRule.soliCoins,
          reviewRule.xp,
          `پاداش تکمیل مرور هوشمند (${res.modeLabelFa})`,
          'مرور هوشمند'
        );
        if (coinsAwarded > before) {
          rewardNotes.push(`تکمیل مرور هوشمند (+${reviewRule.soliCoins} سولی‌کوین)`);
        }
      }
    }

    // 90%+ accuracy bonus reward rule
    if (res.accuracyPercent >= 90 && res.totalQuestions > 0) {
      const accRule = getRewardRule(config, 'game_accuracy_90');
      if (accRule?.enabled) {
        const before = coinsAwarded;
        creditOnce(
          `accuracy90:${res.id}`,
          accRule.soliCoins,
          accRule.xp,
          `پاداش دقت بالا (${res.accuracyPercent}٪) در ${res.modeLabelFa}`,
          'دقت بالای بازی'
        );
        if (coinsAwarded > before) {
          rewardNotes.push(`دقت ۹۰٪ یا بیشتر (+${accRule.soliCoins} سولی‌کوین)`);
        }
      }
    }
  } else if (trigger.kind === 'daily_challenge') {
    const res = trigger.result;
    state = recordMeaningfulStreakDay(state, todayIso);

    if (res.correctCount > 0) {
      let runningStreak = state.currentCorrectAnswerStreak + res.correctCount;
      state = {
        ...state,
        currentCorrectAnswerStreak: runningStreak,
        bestCorrectAnswerStreak: Math.max(state.bestCorrectAnswerStreak, runningStreak),
      };
      const dailyRule = getRewardRule(config, 'daily_challenge');
      if (dailyRule?.enabled) {
        creditOnce(
          `daily:${trigger.dailyKey}`,
          dailyRule.soliCoins,
          dailyRule.xp,
          `تکمیل صحیح چالش روزانه (${trigger.dailyKey})`,
          'چالش روزانه'
        );
        rewardNotes.push(`پاداش چالش روزانه (+${dailyRule.soliCoins} سولی‌کوین)`);
      }
    } else {
      state = { ...state, currentCorrectAnswerStreak: 0 };
    }
  }

  // 2. Check newly mastered products
  const masterRule = getRewardRule(config, 'master_product');
  if (masterRule?.enabled) {
    for (const product of products) {
      const rec = productKnowledge[product.id];
      if (rec?.masteryLevel === 'mastered') {
        const before = coinsAwarded;
        creditOnce(
          `mastery:${product.id}`,
          masterRule.soliCoins,
          masterRule.xp,
          `تسلط کامل بر محصول: ${product.name}`,
          'تسلط بر محصول'
        );
        if (coinsAwarded > before) {
          rewardNotes.push(`تسلط بر «${product.name}» (+${masterRule.soliCoins} سولی‌کوین)`);
        }
      }
    }
  }

  // 3. Check newly completed learning paths
  const pathRule = getRewardRule(config, 'learning_path');
  if (pathRule?.enabled) {
    for (const lp of pathProgressList) {
      if (lp.status === 'completed') {
        const before = coinsAwarded;
        creditOnce(
          `path:${lp.path.id}`,
          pathRule.soliCoins,
          pathRule.xp,
          `تکمیل مسیر یادگیری: ${lp.path.titleFa}`,
          'مسیر یادگیری'
        );
        if (coinsAwarded > before) {
          rewardNotes.push(`تکمیل مسیر «${lp.path.titleFa}» (+${pathRule.soliCoins} سولی‌کوین)`);
        }
      }
    }
  }

  // 4. Check streak milestones (7-day & 30-day)
  const streakInfo = computeLearningStreak(state.streak.activeLocalDates, todayIso);
  if (streakInfo.currentStreak >= 7) {
    const s7 = getRewardRule(config, 'streak_7_days');
    if (s7?.enabled) {
      const before = coinsAwarded;
      creditOnce(
        'streak:7',
        s7.soliCoins,
        s7.xp,
        'پاداش حفظ پیوستگی ۷ روزه یادگیری',
        'پیوستگی یادگیری'
      );
      if (coinsAwarded > before) {
        rewardNotes.push(`پیوستگی ۷ روزه (+${s7.soliCoins} سولی‌کوین)`);
      }
    }
  }
  if (streakInfo.currentStreak >= 30) {
    const s30 = getRewardRule(config, 'streak_30_days');
    if (s30?.enabled) {
      const before = coinsAwarded;
      creditOnce(
        'streak:30',
        s30.soliCoins,
        s30.xp,
        'پاداش حفظ پیوستگی ۳۰ روزه یادگیری',
        'پیوستگی یادگیری'
      );
      if (coinsAwarded > before) {
        rewardNotes.push(`پیوستگی ۳۰ روزه (+${s30.soliCoins} سولی‌کوین)`);
      }
    }
  }

  // 5. Evaluate Daily & Weekly Missions and claim rewards once per period
  const missionList = computeMissionProgressList({
    missions: config.missions,
    progress: { ...params.progress, gamification: state },
    productKnowledge,
    todayIso,
  });

  const nextClaimed = new Set(state.claimedMissionKeys);
  for (const item of missionList) {
    const claimKey = `mission:${item.mission.id}:${item.periodKey}`;
    if (item.completed && !nextClaimed.has(claimKey)) {
      nextClaimed.add(claimKey);
      creditOnce(
        claimKey,
        item.mission.rewardCoins,
        item.mission.rewardXp,
        `تکمیل مأموریت ${item.mission.period === 'daily' ? 'روزانه' : 'هفتگی'}: ${item.mission.titleFa}`,
        item.mission.period === 'daily' ? 'مأموریت روزانه' : 'مأموریت هفتگی'
      );
      completedMissionTitles.push(item.mission.titleFa);
    }
  }
  if (nextClaimed.size !== state.claimedMissionKeys.length) {
    state = {
      ...state,
      claimedMissionKeys: Array.from(nextClaimed),
    };
  }

  // 6. Automatically unlock qualifying badges
  const badgeItems = computeBadgeProgressList(config.badges, state.unlockedBadges, {
    products,
    productKnowledge,
    reviewedProductIds: params.progress.reviewedProductIds,
    gameHistory: params.progress.gameHistory,
    pathProgressList,
    streakDays: streakInfo.currentStreak,
    bestCorrectAnswerStreak: state.bestCorrectAnswerStreak,
  });

  const newlyUnlockedBadges: BadgeDefinition[] = [];
  const nextUnlockedMap = { ...state.unlockedBadges };
  const displayDate = createNowDisplayTimestamp();

  for (const item of badgeItems) {
    if (item.unlocked && !nextUnlockedMap[item.badge.id]) {
      nextUnlockedMap[item.badge.id] = {
        badgeId: item.badge.id,
        unlockedAtIso: todayIso,
        unlockedDisplayDate: displayDate,
      };
      newlyUnlockedBadges.push(item.badge);
    }
  }

  if (newlyUnlockedBadges.length > 0) {
    state = {
      ...state,
      unlockedBadges: nextUnlockedMap,
      lastUnlockedBadgeIds: newlyUnlockedBadges.map((b) => b.id),
    };
  }

  return {
    nextGamification: state,
    coinsAwarded,
    xpAwarded,
    newTransactions,
    newlyUnlockedBadges,
    completedMissionTitles,
    rewardNotes,
  };
}
