import type {
  CampaignRecord,
  CompetitionNotificationItem,
  CompetitionRecord,
  CompetitionStoreState,
  CompetitionUserState,
  DemoColleagueProfile,
  DuelAnswerSummary,
  DuelParticipantInfo,
  DuelRecord,
  GamificationUserState,
  GameSessionResult,
  LeaderboardDimension,
  LeaderboardRankingConfig,
  LeagueConfig,
  LeagueDivisionMeta,
  LeagueMemberRecord,
  LeagueSeasonResult,
  LeagueState,
  LeagueTierId,
  ProductCategoryId,
  Question,
  QuestionAnswerInput,
  RankedLeaderboardRow,
  TeamRecord,
} from '../types/domain';
import { createNowDisplayTimestamp } from './adminLogic';
import { evaluateQuestionAnswer, isQuestionPlayable, shuffleItems } from './gameEngine';
import {
  appendLedgerTransaction,
  getLocalIsoDate,
  getLocalWeekStartIso,
  grantXpOnce,
} from './gamificationEngine';

// ---------- Centralized Competition & Duel Scoring ----------

export const DUEL_CORRECT_BASE_POINTS = 100;
export const DUEL_MAX_SPEED_BONUS = 15; // Small bonus ONLY after a correct answer; accuracy always wins.

/**
 * Grades a single duel answer strictly reusing the centralized game engine evaluator
 * while applying duel-specific scoring rules (accuracy dominates, tiny speed bonus only on correct).
 */
export function scoreDuelAnswer(params: {
  question: Question;
  answer: QuestionAnswerInput;
  timeSpentSeconds: number;
  timeLimitSeconds: number;
  timedOut?: boolean;
}): {
  summary: DuelAnswerSummary;
  correctAnswerSummary: string;
  explanation: string;
} {
  const { question, answer, timeSpentSeconds, timeLimitSeconds, timedOut = false } = params;
  const evalResult = evaluateQuestionAnswer({
    question,
    answer,
    timeSpentSeconds,
    timeLimitSeconds,
    timedOut,
    scoringConfig: {
      correctPoints: DUEL_CORRECT_BASE_POINTS,
      incorrectPoints: 0,
      maxSpeedBonus: DUEL_MAX_SPEED_BONUS,
      timerSecondsByMode: {
        quick_quiz: timeLimitSeconds,
        correct_statements: timeLimitSeconds,
        product_challenge: timeLimitSeconds,
        daily_challenge: timeLimitSeconds,
        smart_review: timeLimitSeconds,
      },
      dailyChallengeRewardCoins: 0,
      dailyChallengeRewardXp: 0,
      coinsPerCorrectAnswer: 0,
      xpPerCorrectAnswer: 0,
    },
  });

  const basePoints = evalResult.isCorrect ? DUEL_CORRECT_BASE_POINTS : 0;
  const speedRatio =
    timeLimitSeconds > 0 ? Math.max(0, Math.min(1, 1 - timeSpentSeconds / timeLimitSeconds)) : 0;
  const speedBonus = evalResult.isCorrect ? Math.round(speedRatio * DUEL_MAX_SPEED_BONUS) : 0;

  return {
    summary: {
      questionId: question.id,
      isCorrect: evalResult.isCorrect,
      basePoints,
      speedBonus,
      totalPoints: basePoints + speedBonus,
      timeSpentSeconds: Math.max(0, Math.round(timeSpentSeconds)),
    },
    correctAnswerSummary: evalResult.correctAnswerSummary,
    explanation: evalResult.explanation,
  };
}

/**
 * Selects identical published, source-verified questions for a duel under the chosen filters.
 */
export function selectDuelQuestions(params: {
  allQuestions: Question[];
  categoryId: ProductCategoryId | 'all';
  productId: string | 'all';
  requestedCount: number;
  randomFn?: () => number;
}): Question[] {
  const { allQuestions, categoryId, productId, requestedCount, randomFn } = params;
  const playable = allQuestions.filter((q) => isQuestionPlayable(q));
  let filtered = playable;
  if (productId !== 'all') {
    filtered = playable.filter((q) => q.relatedProductId === productId);
  } else if (categoryId !== 'all') {
    filtered = playable.filter((q) => q.relatedCategory === categoryId);
  }
  const sourcePool = filtered.length >= requestedCount ? filtered : playable;
  const shuffled = shuffleItems(sourcePool, randomFn);
  return shuffled.slice(0, Math.min(requestedCount, shuffled.length));
}

function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

/**
 * Deterministic simulated opponent performance so both players face the same question count & time limit
 * and results stay completely transparent and reproducible for the demo environment.
 */
export function simulateOpponentDuelResult(params: {
  duelId: string;
  opponentAccuracyHint?: number;
  questionCount: number;
  timeLimitSeconds: number;
}): {
  correctCount: number;
  totalScore: number;
  totalTimeSeconds: number;
} {
  const { duelId, opponentAccuracyHint = 72, questionCount, timeLimitSeconds } = params;
  const safeCount = Math.max(1, questionCount);
  const clampedHint = Math.max(30, Math.min(92, opponentAccuracyHint));
  let correctCount = 0;
  let totalScore = 0;
  let totalTimeSeconds = 0;

  for (let i = 0; i < safeCount; i += 1) {
    const roll = deterministicHash(`${duelId}:q:${i}`) % 100;
    const isCorrect = roll < clampedHint;
    const spent = Math.max(
      4,
      Math.min(timeLimitSeconds, 5 + (deterministicHash(`${duelId}:t:${i}`) % Math.max(6, timeLimitSeconds - 5)))
    );
    totalTimeSeconds += spent;
    if (isCorrect) {
      correctCount += 1;
      const speedRatio = Math.max(0, Math.min(1, 1 - spent / Math.max(1, timeLimitSeconds)));
      totalScore += DUEL_CORRECT_BASE_POINTS + Math.round(speedRatio * DUEL_MAX_SPEED_BONUS);
    }
  }

  return { correctCount, totalScore, totalTimeSeconds };
}

/**
 * Finalizes a completed duel strictly comparing final scores (winner or exact tie = draw).
 * Accuracy beats speed by design because DUEL_CORRECT_BASE_POINTS (100) >> DUEL_MAX_SPEED_BONUS (15).
 */
export function finalizeDuelOutcome(params: {
  duel: DuelRecord;
  currentUserId: string;
  userAnswers: DuelAnswerSummary[];
  opponentAccuracyHint?: number;
  completedAtIso?: string;
}): DuelRecord {
  const {
    duel,
    currentUserId,
    userAnswers,
    opponentAccuracyHint = 70,
    completedAtIso = getLocalIsoDate(),
  } = params;

  const userCorrect = userAnswers.filter((a) => a.isCorrect).length;
  const userScore = userAnswers.reduce((sum, a) => sum + a.totalPoints, 0);
  const userTime = userAnswers.reduce((sum, a) => sum + a.timeSpentSeconds, 0);

  const sim = simulateOpponentDuelResult({
    duelId: duel.id,
    opponentAccuracyHint,
    questionCount: userAnswers.length || duel.questionCount,
    timeLimitSeconds: duel.timeLimitSeconds,
  });

  const opponentId = duel.challenger.id === currentUserId ? duel.opponent.id : duel.challenger.id;
  let winnerId: string | 'draw';
  let resultNote: string;

  if (userScore > sim.totalScore) {
    winnerId = currentUserId;
    resultNote = `پیروزی شما با امتیاز ${userScore} در برابر ${sim.totalScore} (${userCorrect} پاسخ صحیح در برابر ${sim.correctCount} پاسخ صحیح).`;
  } else if (userScore < sim.totalScore) {
    winnerId = opponentId;
    resultNote = `پیروزی حریف شبیه‌سازی‌شده با امتیاز ${sim.totalScore} در برابر ${userScore}.`;
  } else {
    winnerId = 'draw';
    resultNote = `مساوی! هر دو شرکت‌کننده دقیقاً امتیاز ${userScore} را کسب کردند.`;
  }

  return {
    ...duel,
    status: 'completed',
    completedAtIso,
    challengerAnswers: userAnswers,
    challengerCorrect: userCorrect,
    challengerScore: userScore,
    challengerTimeSeconds: userTime,
    opponentCorrect: sim.correctCount,
    opponentScore: sim.totalScore,
    opponentTimeSeconds: sim.totalTimeSeconds,
    winnerId,
    isSimulatedOpponent: true,
    resultNote,
  };
}

export function createDuelRecord(params: {
  id?: string;
  challenger: DuelParticipantInfo;
  opponent: DuelParticipantInfo;
  categoryId: ProductCategoryId | 'all';
  productId: string | 'all';
  questionIds: string[];
  timeLimitSeconds?: number;
  rewardCoins?: number;
  rewardXp?: number;
  createdAtIso?: string;
}): DuelRecord {
  return {
    id: params.id ?? `duel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    challenger: params.challenger,
    opponent: params.opponent,
    categoryId: params.categoryId,
    productId: params.productId,
    questionCount: params.questionIds.length,
    timeLimitSeconds: params.timeLimitSeconds ?? 25,
    questionIds: params.questionIds,
    status: 'accepted',
    createdAtIso: params.createdAtIso ?? getLocalIsoDate(),
    createdDisplayTime: createNowDisplayTimestamp(),
    challengerAnswers: [],
    challengerCorrect: 0,
    challengerScore: 0,
    challengerTimeSeconds: 0,
    opponentCorrect: 0,
    opponentScore: 0,
    opponentTimeSeconds: 0,
    winnerId: null,
    rewardCoins: params.rewardCoins ?? 35,
    rewardXp: params.rewardXp ?? 65,
    isSimulatedOpponent: params.opponent.isSimulated,
  };
}

// ---------- Multi-Dimensional Leaderboards ----------

export function computeVerifiedUserCompetitionScore(params: {
  gameHistory: GameSessionResult[];
  reviewedCount: number;
  duelWins: number;
  rankingConfig: LeaderboardRankingConfig;
  categoryId?: ProductCategoryId;
  isoDateFrom?: string;
}): { score: number; accuracyPercent: number; answeredCount: number; correctCount: number } {
  const { gameHistory, reviewedCount, duelWins, rankingConfig, categoryId, isoDateFrom } = params;
  let answeredCount = 0;
  let correctCount = 0;
  let completedSessions = 0;

  for (const session of gameHistory) {
    if (isoDateFrom && session.isoDate < isoDateFrom) continue;
    const answers = categoryId
      ? session.answers.filter((a) => a.categoryId === categoryId)
      : session.answers;
    if (answers.length === 0) continue;
    completedSessions += 1;
    answeredCount += answers.length;
    correctCount += answers.filter((a) => a.isCorrect).length;
  }

  const accuracyPercent = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
  const accuracyBonus =
    answeredCount >= rankingConfig.minQuestionsForAccuracyBonus
      ? Math.round(accuracyPercent * rankingConfig.accuracyMultiplier)
      : 0;
  const studyCredit = categoryId ? 0 : reviewedCount * rankingConfig.activityCompletionPoints;
  const duelCredit = categoryId ? 0 : duelWins * rankingConfig.duelWinPoints;

  const score =
    correctCount * rankingConfig.correctAnswerPoints +
    accuracyBonus +
    completedSessions * rankingConfig.activityCompletionPoints +
    studyCredit +
    duelCredit;

  return { score, accuracyPercent, answeredCount, correctCount };
}

export function buildMultiDimensionLeaderboard(params: {
  dimension: LeaderboardDimension;
  colleagues: DemoColleagueProfile[];
  currentUser: {
    id: string;
    name: string;
    roleTitle: string;
    avatarUrl?: string;
    departmentLabel?: string;
    level: number;
    baseOverallScore: number;
    baseWeeklyScore: number;
    baseMonthlyScore: number;
    previousOverallRank: number;
    previousWeeklyRank: number;
    previousMonthlyRank: number;
    reviewedCount: number;
    duelWins: number;
    gameHistory: GameSessionResult[];
  };
  rankingConfig: LeaderboardRankingConfig;
  categoryId?: ProductCategoryId;
  competition?: CompetitionRecord;
  todayIso?: string;
}): { rows: RankedLeaderboardRow[]; currentUserRow: RankedLeaderboardRow | null } {
  const { dimension, colleagues, currentUser, rankingConfig, categoryId, competition, todayIso = getLocalIsoDate() } = params;

  if (dimension === 'competition' && competition) {
    const raw = competition.participants.map((p, idx) => ({
      userId: p.userId,
      name: p.name,
      avatarUrl: p.avatarUrl,
      departmentLabel: p.departmentLabel,
      score: p.score,
      accuracyPercent: p.accuracyPercent,
      duelWins: 0,
      level: p.userId === currentUser.id ? currentUser.level : 4,
      previousRank: idx + 1,
      isCurrentUser: p.userId === currentUser.id,
      isSimulated: p.isSimulated,
    }));
    raw.sort((a, b) => b.score - a.score || b.accuracyPercent - a.accuracyPercent);
    const rows: RankedLeaderboardRow[] = raw.map((item, idx) => ({
      ...item,
      rank: idx + 1,
      rankDelta: item.previousRank - (idx + 1),
    }));
    return {
      rows,
      currentUserRow: rows.find((r) => r.isCurrentUser) ?? null,
    };
  }

  const weekStart = getLocalWeekStartIso(todayIso);
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const userLiveOverall = computeVerifiedUserCompetitionScore({
    gameHistory: currentUser.gameHistory,
    reviewedCount: Math.max(0, currentUser.reviewedCount - 3),
    duelWins: currentUser.duelWins,
    rankingConfig,
  });
  const userLiveWeekly = computeVerifiedUserCompetitionScore({
    gameHistory: currentUser.gameHistory,
    reviewedCount: Math.max(0, currentUser.reviewedCount - 3),
    duelWins: currentUser.duelWins,
    rankingConfig,
    isoDateFrom: weekStart,
  });
  const userLiveMonthly = computeVerifiedUserCompetitionScore({
    gameHistory: currentUser.gameHistory,
    reviewedCount: Math.max(0, currentUser.reviewedCount - 3),
    duelWins: currentUser.duelWins,
    rankingConfig,
    isoDateFrom: monthStart,
  });
  const userLiveCat =
    dimension === 'category' && categoryId
      ? computeVerifiedUserCompetitionScore({
          gameHistory: currentUser.gameHistory,
          reviewedCount: 0,
          duelWins: 0,
          rankingConfig,
          categoryId,
        })
      : null;

  const combined = [
    ...colleagues.map((c) => {
      const score =
        dimension === 'weekly'
          ? c.weeklyScore
          : dimension === 'monthly'
            ? c.monthlyScore
            : dimension === 'category' && categoryId
              ? c.categoryScores[categoryId] ?? 0
              : c.overallScore;
      const previousRank =
        dimension === 'weekly'
          ? c.previousWeeklyRank
          : dimension === 'monthly'
            ? c.previousMonthlyRank
            : c.previousOverallRank;
      return {
        userId: c.id,
        name: c.fullName,
        roleTitle: c.roleTitle,
        avatarUrl: c.avatarUrl,
        departmentLabel: c.departmentLabel,
        score,
        accuracyPercent: c.accuracyPercent,
        duelWins: c.duelWins,
        level: c.level,
        previousRank,
        isCurrentUser: false,
        isSimulated: c.isSimulated,
      };
    }),
    {
      userId: currentUser.id,
      name: currentUser.name,
      roleTitle: currentUser.roleTitle,
      avatarUrl: currentUser.avatarUrl,
      departmentLabel: currentUser.departmentLabel,
      score:
        dimension === 'weekly'
          ? currentUser.baseWeeklyScore + userLiveWeekly.score
          : dimension === 'monthly'
            ? currentUser.baseMonthlyScore + userLiveMonthly.score
            : dimension === 'category' && categoryId
              ? 180 + (userLiveCat?.score ?? 0)
              : currentUser.baseOverallScore + userLiveOverall.score,
      accuracyPercent:
        dimension === 'category' && userLiveCat
          ? userLiveCat.accuracyPercent
          : userLiveOverall.accuracyPercent,
      duelWins: currentUser.duelWins,
      level: currentUser.level,
      previousRank:
        dimension === 'weekly'
          ? currentUser.previousWeeklyRank
          : dimension === 'monthly'
            ? currentUser.previousMonthlyRank
            : currentUser.previousOverallRank,
      isCurrentUser: true,
      isSimulated: false,
    },
  ];

  combined.sort((a, b) => b.score - a.score || b.accuracyPercent - a.accuracyPercent);
  const rows: RankedLeaderboardRow[] = combined.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
    rankDelta: entry.previousRank - (idx + 1),
  }));

  return {
    rows,
    currentUserRow: rows.find((r) => r.isCurrentUser) ?? null,
  };
}

// ---------- Weekly League Divisions & Promotion / Demotion ----------

export function getLeagueTierMeta(leagueConfig: LeagueConfig, tier: LeagueTierId): LeagueDivisionMeta {
  return (
    leagueConfig.tiers.find((t) => t.id === tier) ??
    leagueConfig.tiers[0]
  );
}

export function sortLeagueMembers(members: LeagueMemberRecord[]): Array<LeagueMemberRecord & { rank: number }> {
  return [...members]
    .sort((a, b) => b.weeklyScore - a.weeklyScore || b.accuracyPercent - a.accuracyPercent)
    .map((m, idx) => ({ ...m, rank: idx + 1 }));
}

export function resolveLeagueOutcome(params: {
  league: LeagueState;
  leagueConfig: LeagueConfig;
  currentUserId: string;
  completedAtIso?: string;
}): {
  nextLeague: LeagueState;
  result: LeagueSeasonResult;
} {
  const { league, leagueConfig, currentUserId, completedAtIso = getLocalIsoDate() } = params;
  const ranked = sortLeagueMembers(league.members);
  const userEntry = ranked.find((m) => m.userId === currentUserId || m.isCurrentUser) ?? ranked[ranked.length - 1];
  const sortedTiers = [...leagueConfig.tiers].sort((a, b) => a.order - b.order);
  const currentIdx = sortedTiers.findIndex((t) => t.id === league.currentTier);
  const total = ranked.length;

  let outcome: 'promoted' | 'stayed' | 'demoted' = 'stayed';
  let nextIdx = currentIdx;

  if (userEntry.rank <= leagueConfig.promotionCount && currentIdx < sortedTiers.length - 1) {
    outcome = 'promoted';
    nextIdx = currentIdx + 1;
  } else if (
    userEntry.rank > total - leagueConfig.demotionCount &&
    currentIdx > 0
  ) {
    outcome = 'demoted';
    nextIdx = currentIdx - 1;
  }

  const nextTier = sortedTiers[Math.max(0, nextIdx)].id;
  const nextTierMeta = sortedTiers[Math.max(0, nextIdx)];
  const rewardCoins = outcome === 'promoted' ? nextTierMeta.promotionRewardCoins : outcome === 'stayed' ? 20 : 0;
  const rewardXp = outcome === 'promoted' ? nextTierMeta.promotionRewardXp : outcome === 'stayed' ? 35 : 0;

  const result: LeagueSeasonResult = {
    seasonNumber: league.seasonNumber,
    weekKey: league.currentWeekKey,
    completedAtIso,
    previousTier: league.currentTier,
    nextTier,
    finalRank: userEntry.rank,
    totalInDivision: total,
    outcome,
    finalScore: userEntry.weeklyScore,
    rewardCoins,
    rewardXp,
  };

  // Start next weekly cycle cleanly with adjusted scores for the new division
  const nextMembers: LeagueMemberRecord[] = ranked.map((m) => ({
    ...m,
    tier: m.isCurrentUser ? nextTier : m.tier,
    weeklyScore: Math.round(m.weeklyScore * 0.25),
  }));

  return {
    result,
    nextLeague: {
      currentTier: nextTier,
      seasonNumber: league.seasonNumber + 1,
      currentWeekKey: completedAtIso,
      members: nextMembers,
      lastSeasonResult: result,
      history: [result, ...league.history].slice(0, 12),
    },
  };
}

// ---------- Team Competition Math ----------

export interface TeamStandingRow {
  team: TeamRecord;
  rank: number;
  memberCount: number;
  totalVerifiedScore: number;
  averageAccuracy: number;
  totalActivities: number;
}

export function computeTeamStandings(teams: TeamRecord[]): TeamStandingRow[] {
  const rows = teams.map((team) => {
    const memberCount = team.members.length;
    const totalVerifiedScore = team.members.reduce((sum, m) => sum + m.verifiedContributionScore, 0);
    const totalActivities = team.members.reduce((sum, m) => sum + m.completedActivities, 0);
    const averageAccuracy =
      memberCount > 0
        ? Math.round(team.members.reduce((sum, m) => sum + m.accuracyPercent, 0) / memberCount)
        : 0;
    return {
      team,
      rank: 0,
      memberCount,
      totalVerifiedScore,
      averageAccuracy,
      totalActivities,
    };
  });
  rows.sort((a, b) => b.totalVerifiedScore - a.totalVerifiedScore || b.averageAccuracy - a.averageAccuracy);
  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

export function createNewTeam(params: {
  nameFa: string;
  description: string;
  departmentLabel?: string;
  creator: {
    userId: string;
    name: string;
    roleTitle?: string;
    avatarUrl?: string;
    departmentLabel?: string;
  };
}): TeamRecord {
  const code = `SL-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  return {
    id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    nameFa: params.nameFa.trim(),
    description: params.description.trim() || 'تیم یادگیری جدید در بارگُنج.',
    inviteCode: code,
    departmentLabel: params.departmentLabel?.trim() || undefined,
    createdByUserId: params.creator.userId,
    createdAtIso: getLocalIsoDate(),
    isDemoTeam: false,
    members: [
      {
        userId: params.creator.userId,
        name: params.creator.name,
        roleTitle: params.creator.roleTitle,
        avatarUrl: params.creator.avatarUrl,
        departmentLabel: params.creator.departmentLabel,
        verifiedContributionScore: 0,
        accuracyPercent: 0,
        completedActivities: 0,
        isSimulated: false,
      },
    ],
  };
}

export function addMemberToTeam(
  team: TeamRecord,
  member: {
    userId: string;
    name: string;
    roleTitle?: string;
    avatarUrl?: string;
    departmentLabel?: string;
    verifiedContributionScore?: number;
    accuracyPercent?: number;
    completedActivities?: number;
  }
): TeamRecord {
  if (team.members.some((m) => m.userId === member.userId)) {
    return team;
  }
  return {
    ...team,
    members: [
      ...team.members,
      {
        userId: member.userId,
        name: member.name,
        roleTitle: member.roleTitle,
        avatarUrl: member.avatarUrl,
        departmentLabel: member.departmentLabel,
        verifiedContributionScore: member.verifiedContributionScore ?? 0,
        accuracyPercent: member.accuracyPercent ?? 0,
        completedActivities: member.completedActivities ?? 0,
        isSimulated: false,
      },
    ],
  };
}

// ---------- Campaign Progress from Actual Verified Activities ----------

export interface ComputedCampaignProgress {
  campaign: CampaignRecord;
  isJoined: boolean;
  userCompletedActivities: number;
  individualGoal: number;
  individualPercent: number;
  individualCompleted: boolean;
  activityBreakdown: Array<{
    id: string;
    labelFa: string;
    current: number;
    target: number;
    completed: boolean;
  }>;
  totalParticipants: number;
  totalCompletedActivities: number;
  averageAccuracy: number;
  teamCompletedActivities: number;
  teamGoal: number;
  overallProgressPercent: number;
}

export function computeCampaignProgress(params: {
  campaign: CampaignRecord;
  userId: string;
  reviewedProductIds: string[];
  gameHistory: GameSessionResult[];
  duels: DuelRecord[];
  activeTeam: TeamRecord | null;
}): ComputedCampaignProgress {
  const { campaign, userId, reviewedProductIds, gameHistory, duels, activeTeam } = params;
  const isJoined = campaign.joinedUserIds.includes(userId);
  const categorySet = new Set(campaign.categoryIds);
  const productSet = new Set(campaign.selectedProductIds);

  // Only count actual completed activities within campaign scope (never plain page views!)
  const studiedInScope = reviewedProductIds.filter((pid) => {
    if (productSet.size === 0 && categorySet.size === 0) return true;
    return productSet.has(pid);
  }).length;

  const gamesInScope = gameHistory.filter((g) => {
    if (g.totalQuestions === 0) return false;
    if (g.isoDate < campaign.startDateIso || g.isoDate > campaign.endDateIso) return false;
    if (categorySet.size === 0) return true;
    return g.answers.some((a) => categorySet.has(a.categoryId));
  });

  const duelsCompletedInScope = duels.filter(
    (d) => d.status === 'completed' && (categorySet.size === 0 || d.categoryId === 'all' || categorySet.has(d.categoryId))
  ).length;

  const activityBreakdown = campaign.requiredActivities.map((req) => {
    let current = 0;
    if (req.type === 'study_product') {
      current = studiedInScope;
    } else if (req.type === 'complete_game') {
      current = gamesInScope.length;
    } else if (req.type === 'complete_duel') {
      current = duelsCompletedInScope;
    }
    return {
      id: req.id,
      labelFa: req.labelFa,
      current: Math.min(current, req.targetCount),
      target: req.targetCount,
      completed: current >= req.targetCount,
    };
  });

  const userCompletedActivities = activityBreakdown.reduce((sum, a) => sum + a.current, 0);
  const individualGoal = Math.max(
    1,
    activityBreakdown.reduce((sum, a) => sum + a.target, 0) || campaign.individualGoalCount
  );
  const individualPercent = Math.min(100, Math.round((userCompletedActivities / individualGoal) * 100));
  const individualCompleted = userCompletedActivities >= individualGoal;

  const userGameAccAvg =
    gamesInScope.length > 0
      ? Math.round(gamesInScope.reduce((sum, g) => sum + g.accuracyPercent, 0) / gamesInScope.length)
      : 0;

  const totalParticipants = campaign.baseParticipantsCount + (isJoined ? 1 : 0);
  const totalCompletedActivities = campaign.baseCompletedActivitiesCount + userCompletedActivities;
  const averageAccuracy =
    campaign.baseAverageAccuracy > 0 && userGameAccAvg > 0
      ? Math.round((campaign.baseAverageAccuracy * 0.85) + (userGameAccAvg * 0.15))
      : campaign.baseAverageAccuracy || userGameAccAvg;

  const teamCompletedActivities = activeTeam
    ? activeTeam.members.reduce((sum, m) => sum + m.completedActivities, 0)
    : userCompletedActivities;
  const teamGoal = campaign.teamGoalCount ?? 10;

  const overallProgressPercent =
    campaign.status === 'completed'
      ? 100
      : Math.min(
          100,
          Math.round(
            campaign.isTeamCampaign
              ? (individualPercent * 0.5) + (Math.min(100, (teamCompletedActivities / teamGoal) * 100) * 0.5)
              : individualPercent
          )
        );

  return {
    campaign,
    isJoined,
    userCompletedActivities,
    individualGoal,
    individualPercent,
    individualCompleted,
    activityBreakdown,
    totalParticipants,
    totalCompletedActivities,
    averageAccuracy,
    teamCompletedActivities,
    teamGoal,
    overallProgressPercent,
  };
}

// ---------- Duplicate-Safe Competition Rewards & Ledger Bridge ----------

export function grantCompetitionRewardOnce(params: {
  userId: string;
  gamification: GamificationUserState;
  competitionsState: CompetitionUserState;
  rewardKey: string;
  coins: number;
  xp: number;
  description: string;
  relatedActivity: string;
  certificate?: { titleFa: string; sourceTitleFa: string };
  isoDate?: string;
}): {
  granted: boolean;
  nextGamification: GamificationUserState;
  nextCompetitionsState: CompetitionUserState;
} {
  const {
    userId,
    gamification,
    competitionsState,
    rewardKey,
    coins,
    xp,
    description,
    relatedActivity,
    certificate,
    isoDate = getLocalIsoDate(),
  } = params;

  if (competitionsState.claimedCompetitionRewardKeys.includes(rewardKey)) {
    return {
      granted: false,
      nextGamification: gamification,
      nextCompetitionsState: competitionsState,
    };
  }

  let nextGamification = gamification;
  let coinGranted = false;
  if (coins > 0) {
    const ledgerRes = appendLedgerTransaction(nextGamification, {
      userId,
      type: 'earned',
      direction: 'credit',
      amount: coins,
      description,
      relatedActivity,
      referenceId: rewardKey,
      isoDate,
      isDemoRecord: true,
    });
    nextGamification = ledgerRes.nextState;
    coinGranted = ledgerRes.added;
  }

  let xpGranted = 0;
  if (xp > 0) {
    const xpRes = grantXpOnce(nextGamification, rewardKey, xp);
    nextGamification = xpRes.nextState;
    xpGranted = xpRes.added ? xp : 0;
  }

  const nextCertificates = certificate
    ? [
        {
          id: `cert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          titleFa: certificate.titleFa,
          sourceTitleFa: certificate.sourceTitleFa,
          isoDate,
          isDemoRecord: true,
        },
        ...competitionsState.earnedCertificates,
      ]
    : competitionsState.earnedCertificates;

  const granted = coinGranted || xpGranted > 0 || Boolean(certificate);
  return {
    granted,
    nextGamification,
    nextCompetitionsState: {
      ...competitionsState,
      claimedCompetitionRewardKeys: granted
        ? [...competitionsState.claimedCompetitionRewardKeys, rewardKey]
        : competitionsState.claimedCompetitionRewardKeys,
      earnedCertificates: nextCertificates,
    },
  };
}

export function createCompetitionNotification(params: {
  type: CompetitionNotificationItem['type'];
  title: string;
  message: string;
  targetTab?: CompetitionNotificationItem['targetTab'];
  targetId?: string;
  isoDate?: string;
}): CompetitionNotificationItem {
  return {
    id: `cnot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: params.type,
    title: params.title,
    message: params.message,
    isoDate: params.isoDate ?? getLocalIsoDate(),
    timestamp: createNowDisplayTimestamp(),
    targetTab: params.targetTab,
    targetId: params.targetId,
    isRead: false,
    isDemoNotification: true,
  };
}

/**
 * Updates active competition participant snapshot & user's team verified score after a real activity.
 */
export function applyVerifiedActivityToStore(params: {
  store: CompetitionStoreState;
  userId: string;
  userName: string;
  userAvatar?: string;
  userDepartment?: string;
  activeTeamId: string | null;
  addedScore: number;
  correctCount: number;
  answeredCount: number;
  categoryIds: ProductCategoryId[];
}): CompetitionStoreState {
  const {
    store,
    userId,
    userName,
    userAvatar,
    userDepartment,
    activeTeamId,
    addedScore,
    correctCount,
    answeredCount,
    categoryIds,
  } = params;
  if (addedScore <= 0 && correctCount <= 0) return store;

  const nextCompetitions = store.competitions.map((comp) => {
    if (comp.status !== 'active') return comp;
    const isMember = comp.joinedUserIds.includes(userId);
    if (!isMember) return comp;
    const overlaps =
      comp.categoryIds.length === 0 || categoryIds.some((c) => comp.categoryIds.includes(c));
    if (!overlaps) return comp;

    const existing = comp.participants.find((p) => p.userId === userId);
    if (existing) {
      const nextAnswered = existing.answeredCount + answeredCount;
      const nextCorrect = existing.correctCount + correctCount;
      return {
        ...comp,
        participants: comp.participants.map((p) =>
          p.userId === userId
            ? {
                ...p,
                score: p.score + addedScore,
                correctCount: nextCorrect,
                answeredCount: nextAnswered,
                accuracyPercent:
                  nextAnswered > 0 ? Math.round((nextCorrect / nextAnswered) * 100) : p.accuracyPercent,
                completedActivities: p.completedActivities + 1,
              }
            : p
        ),
      };
    }

    return {
      ...comp,
      participants: [
        ...comp.participants,
        {
          userId,
          name: userName,
          avatarUrl: userAvatar,
          departmentLabel: userDepartment,
          teamId: activeTeamId ?? undefined,
          score: addedScore,
          correctCount,
          answeredCount,
          accuracyPercent: answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0,
          completedActivities: 1,
          isSimulated: false,
        },
      ],
    };
  });

  const nextTeams = activeTeamId
    ? store.teams.map((team) => {
        if (team.id !== activeTeamId) return team;
        return {
          ...team,
          members: team.members.map((m) =>
            m.userId === userId
              ? {
                  ...m,
                  verifiedContributionScore: m.verifiedContributionScore + addedScore,
                  completedActivities: m.completedActivities + 1,
                  accuracyPercent:
                    answeredCount > 0
                      ? Math.round((m.accuracyPercent + Math.round((correctCount / answeredCount) * 100)) / 2)
                      : m.accuracyPercent,
                }
              : m
          ),
        };
      })
    : store.teams;

  return {
    ...store,
    competitions: nextCompetitions,
    teams: nextTeams,
  };
}
