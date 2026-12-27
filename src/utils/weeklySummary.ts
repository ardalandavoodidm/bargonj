import type {
  GameSessionResult,
  MissionProgressItem,
  NumeralLocale,
  UserProgressState,
} from '../types/domain';
import { formatNumber } from './formatters';
import {
  addLocalDays,
  buildWeeklyStreakCalendar,
  computeLearningStreak,
  getLocalIsoDate,
  getLocalWeekEndIso,
  getLocalWeekStartIso,
  parseLocalIsoDate,
} from './gamificationEngine';

export interface WeeklyDayBreakdown {
  isoDate: string;
  labelShort: string;
  labelFull: string;
  dayNumberLabel: string;
  isToday: boolean;
  isActive: boolean;
  isFuture: boolean;
  sessionsCount: number;
  questionsAnswered: number;
  correctAnswers: number;
  accuracyPercent: number | null;
  productsStudiedCount: number;
  minutesSpent: number;
  coinsEarned: number;
  activityUnits: number;
}

export interface StreakMilestoneInfo {
  targetDays: number;
  remainingDays: number;
  percent: number;
  isAllAchieved: boolean;
}

export interface WeeklySummaryMetrics {
  weekStartIso: string;
  weekEndIso: string;
  weekOffset: number;
  weekRangeLabel: string;
  activeDaysCount: number;
  sessionsCount: number;
  questionsAnswered: number;
  correctAnswers: number;
  accuracyPercent: number | null;
  productsStudiedCount: number;
  minutesSpent: number;
  coinsEarned: number;
  xpEarned: number;
  hasAnyActivity: boolean;
  dailyBreakdown: WeeklyDayBreakdown[];
  maxDailyUnits: number;
  // Active streak counters (live relative to today)
  currentStreakDays: number;
  longestStreakDays: number;
  isActiveToday: boolean;
  currentCorrectAnswerStreak: number;
  bestCorrectAnswerStreak: number;
  nextMilestone: StreakMilestoneInfo;
  // Deltas vs previous week (for current week view or selected week vs prior)
  previousActiveDaysCount: number;
  previousSessionsCount: number;
  previousQuestionsAnswered: number;
  // Weekly missions progress (optional, derived from missionProgressList)
  weeklyMissionsCompleted: number;
  weeklyMissionsTotal: number;
}

const PERSIAN_WEEKDAYS_FULL = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
];

const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];

function isIsoDateValid(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function formatPersianDayMonth(isoDate: string, numeralLocale: NumeralLocale): string {
  const dt = parseLocalIsoDate(isoDate);
  try {
    return new Intl.DateTimeFormat(
      numeralLocale === 'fa' ? 'fa-IR-u-ca-persian' : 'fa-IR-u-ca-persian-nu-latn',
      { day: 'numeric', month: 'long' }
    ).format(dt);
  } catch {
    return isoDate;
  }
}

export function formatWeekRangeLabel(
  weekStartIso: string,
  weekEndIso: string,
  numeralLocale: NumeralLocale
): string {
  const startDt = parseLocalIsoDate(weekStartIso);
  const endDt = parseLocalIsoDate(weekEndIso);
  try {
    const locale =
      numeralLocale === 'fa' ? 'fa-IR-u-ca-persian' : 'fa-IR-u-ca-persian-nu-latn';
    const startMonth = new Intl.DateTimeFormat(locale, { month: 'long' }).format(startDt);
    const endMonth = new Intl.DateTimeFormat(locale, { month: 'long' }).format(endDt);
    const startDay = new Intl.DateTimeFormat(locale, { day: 'numeric' }).format(startDt);
    const endDay = new Intl.DateTimeFormat(locale, { day: 'numeric' }).format(endDt);
    if (startMonth === endMonth) {
      return `${startDay} تا ${endDay} ${endMonth}`;
    }
    return `${startDay} ${startMonth} تا ${endDay} ${endMonth}`;
  } catch {
    return `${weekStartIso} – ${weekEndIso}`;
  }
}

export function computeNextStreakMilestone(currentStreakDays: number): StreakMilestoneInfo {
  const safe = Math.max(0, Math.floor(currentStreakDays));
  const next = STREAK_MILESTONES.find((m) => m > safe);
  if (!next) {
    return {
      targetDays: STREAK_MILESTONES[STREAK_MILESTONES.length - 1],
      remainingDays: 0,
      percent: 100,
      isAllAchieved: true,
    };
  }
  const remainingDays = next - safe;
  const percent = Math.min(100, Math.round((safe / next) * 100));
  return {
    targetDays: next,
    remainingDays,
    percent,
    isAllAchieved: false,
  };
}

function getSessionIsoDate(session: GameSessionResult): string | null {
  return isIsoDateValid(session.isoDate) ? session.isoDate : null;
}

function countWeekStats(
  progress: UserProgressState,
  weekStartIso: string,
  weekEndIso: string
): { activeDays: number; sessions: number; questions: number } {
  const activeSet = new Set<string>(
    progress.gamification.streak.activeLocalDates.filter(
      (dt) => isIsoDateValid(dt) && dt >= weekStartIso && dt <= weekEndIso
    )
  );
  const weekSessions = progress.gameHistory.filter((s) => {
    const dt = getSessionIsoDate(s);
    if (dt !== null && dt >= weekStartIso && dt <= weekEndIso) {
      activeSet.add(dt);
      return true;
    }
    return false;
  });
  for (const dt of Object.values(progress.learningProfile.productStudyDates)) {
    if (isIsoDateValid(dt) && dt >= weekStartIso && dt <= weekEndIso) {
      activeSet.add(dt);
    }
  }
  const questions = weekSessions.reduce((sum, s) => sum + s.totalQuestions, 0);
  return {
    activeDays: activeSet.size,
    sessions: weekSessions.length,
    questions,
  };
}

/**
 * Computes real employee weekly learning statistics and active streak counters
 * strictly from stored local activity dates, game sessions, study dates, and wallet ledger.
 * Zero fabricated or placeholder metrics are generated.
 */
export function computeWeeklyLearningSummary(params: {
  progress: UserProgressState;
  missionProgressList?: MissionProgressItem[];
  weekOffset?: number;
  todayIso?: string;
  numeralLocale?: NumeralLocale;
}): WeeklySummaryMetrics {
  const {
    progress,
    missionProgressList = [],
    weekOffset = 0,
    todayIso = getLocalIsoDate(),
    numeralLocale = progress.numeralLocale,
  } = params;

  const anchorIso = addLocalDays(todayIso, weekOffset * 7);
  const weekStartIso = getLocalWeekStartIso(anchorIso);
  const weekEndIso = getLocalWeekEndIso(anchorIso);

  const prevWeekStartIso = addLocalDays(weekStartIso, -7);
  const prevWeekEndIso = addLocalDays(weekEndIso, -7);

  // Active streak is always relative to today (not the browsed past week)
  const streakInfo = computeLearningStreak(
    progress.gamification.streak.activeLocalDates,
    todayIso
  );
  const longestStreakDays = Math.max(
    progress.gamification.streak.longestStreakDays,
    streakInfo.longestStreak
  );
  const nextMilestone = computeNextStreakMilestone(streakInfo.currentStreak);

  // Build Sat–Fri calendar for the selected week
  const calendarDays = buildWeeklyStreakCalendar(
    progress.gamification.streak.activeLocalDates,
    anchorIso,
    numeralLocale
  );

  // Index sessions, product study dates, and earned coins/XP inside the selected week
  const sessionsByDay = new Map<string, GameSessionResult[]>();
  let sessionsCount = 0;
  let questionsAnswered = 0;
  let correctAnswers = 0;
  let totalSessionSeconds = 0;
  let xpEarned = 0;

  for (const session of progress.gameHistory) {
    const dt = getSessionIsoDate(session);
    if (!dt || dt < weekStartIso || dt > weekEndIso) continue;
    const list = sessionsByDay.get(dt) ?? [];
    list.push(session);
    sessionsByDay.set(dt, list);
    sessionsCount += 1;
    questionsAnswered += session.totalQuestions;
    correctAnswers += session.correctCount;
    totalSessionSeconds += Math.max(0, session.totalTimeSpentSeconds || 0);
    xpEarned += Math.max(0, session.rewardXp || 0);
  }

  const studiedByDay = new Map<string, number>();
  let productsStudiedCount = 0;
  for (const dt of Object.values(progress.learningProfile.productStudyDates)) {
    if (!isIsoDateValid(dt) || dt < weekStartIso || dt > weekEndIso) continue;
    studiedByDay.set(dt, (studiedByDay.get(dt) ?? 0) + 1);
    productsStudiedCount += 1;
  }

  const coinsByDay = new Map<string, number>();
  let coinsEarned = 0;
  for (const tx of progress.gamification.transactions) {
    if (tx.type !== 'earned' || tx.direction === 'debit') continue;
    if (!isIsoDateValid(tx.isoDate) || tx.isoDate < weekStartIso || tx.isoDate > weekEndIso) {
      continue;
    }
    const amt = Math.max(0, Math.round(tx.amount));
    coinsByDay.set(tx.isoDate, (coinsByDay.get(tx.isoDate) ?? 0) + amt);
    coinsEarned += amt;
  }

  const activeDateSet = new Set(progress.gamification.streak.activeLocalDates);

  const dailyBreakdown: WeeklyDayBreakdown[] = calendarDays.map((calDay, idx) => {
    const daySessions = sessionsByDay.get(calDay.isoDate) ?? [];
    const dayQuestions = daySessions.reduce((sum, s) => sum + s.totalQuestions, 0);
    const dayCorrect = daySessions.reduce((sum, s) => sum + s.correctCount, 0);
    const daySeconds = daySessions.reduce((sum, s) => sum + Math.max(0, s.totalTimeSpentSeconds || 0), 0);
    const dayStudied = studiedByDay.get(calDay.isoDate) ?? 0;
    const dayMinutes =
      daySeconds > 0 || dayStudied > 0
        ? Math.max(1, Math.round(daySeconds / 60 + dayStudied * 2))
        : 0;
    const dayCoins = coinsByDay.get(calDay.isoDate) ?? 0;
    const isActive =
      activeDateSet.has(calDay.isoDate) || daySessions.length > 0 || dayStudied > 0;
    const activityUnits = daySessions.length * 2 + dayStudied + (dayQuestions > 0 ? 1 : 0);

    return {
      isoDate: calDay.isoDate,
      labelShort: calDay.labelShort,
      labelFull: PERSIAN_WEEKDAYS_FULL[idx] ?? calDay.labelShort,
      dayNumberLabel: calDay.dayNumberLabel,
      isToday: calDay.isoDate === todayIso,
      isActive,
      isFuture: calDay.isoDate > todayIso,
      sessionsCount: daySessions.length,
      questionsAnswered: dayQuestions,
      correctAnswers: dayCorrect,
      accuracyPercent: dayQuestions > 0 ? Math.round((dayCorrect / dayQuestions) * 100) : null,
      productsStudiedCount: dayStudied,
      minutesSpent: dayMinutes,
      coinsEarned: dayCoins,
      activityUnits: isActive ? Math.max(1, activityUnits) : 0,
    };
  });

  const maxDailyUnits = Math.max(1, ...dailyBreakdown.map((d) => d.activityUnits));
  const activeDaysCount = dailyBreakdown.filter((d) => d.isActive).length;
  const accuracyPercent =
    questionsAnswered > 0 ? Math.round((correctAnswers / questionsAnswered) * 100) : null;
  const minutesSpent =
    totalSessionSeconds > 0 || productsStudiedCount > 0
      ? Math.max(1, Math.round(totalSessionSeconds / 60 + productsStudiedCount * 2))
      : 0;

  const prevStats = countWeekStats(progress, prevWeekStartIso, prevWeekEndIso);

  const weeklyMissions = missionProgressList.filter((m) => m.mission.period === 'weekly');
  const weeklyMissionsCompleted = weeklyMissions.filter((m) => m.completed).length;

  const hasAnyActivity =
    activeDaysCount > 0 || sessionsCount > 0 || productsStudiedCount > 0 || coinsEarned > 0;

  return {
    weekStartIso,
    weekEndIso,
    weekOffset,
    weekRangeLabel: formatWeekRangeLabel(weekStartIso, weekEndIso, numeralLocale),
    activeDaysCount,
    sessionsCount,
    questionsAnswered,
    correctAnswers,
    accuracyPercent,
    productsStudiedCount,
    minutesSpent,
    coinsEarned,
    xpEarned,
    hasAnyActivity,
    dailyBreakdown,
    maxDailyUnits,
    currentStreakDays: streakInfo.currentStreak,
    longestStreakDays,
    isActiveToday: streakInfo.isActiveToday,
    currentCorrectAnswerStreak: progress.gamification.currentCorrectAnswerStreak,
    bestCorrectAnswerStreak: progress.gamification.bestCorrectAnswerStreak,
    nextMilestone,
    previousActiveDaysCount: prevStats.activeDays,
    previousSessionsCount: prevStats.sessions,
    previousQuestionsAnswered: prevStats.questions,
    weeklyMissionsCompleted,
    weeklyMissionsTotal: weeklyMissions.length,
  };
}

export function formatDaySummaryLine(
  day: WeeklyDayBreakdown,
  numeralLocale: NumeralLocale
): string {
  const dateLabel = `${day.labelFull} ${formatPersianDayMonth(day.isoDate, numeralLocale)}`;
  if (day.isFuture) {
    return `${dateLabel} · هنوز فرا نرسیده است`;
  }
  const parts: string[] = [];
  if (day.productsStudiedCount > 0) {
    parts.push(`${formatNumber(day.productsStudiedCount, numeralLocale)} مطالعه`);
  }
  if (day.sessionsCount > 0) {
    parts.push(`${formatNumber(day.sessionsCount, numeralLocale)} جلسه تمرینی`);
  }
  if (day.questionsAnswered > 0 && day.accuracyPercent !== null) {
    parts.push(
      `${formatNumber(day.questionsAnswered, numeralLocale)} سؤال (${formatNumber(day.accuracyPercent, numeralLocale)}٪ دقت)`
    );
  }
  if (day.coinsEarned > 0) {
    parts.push(`+${formatNumber(day.coinsEarned, numeralLocale)} سولی‌کوین`);
  }
  if (parts.length === 0) {
    return day.isActive
      ? `${dateLabel} · فعالیت یادگیری ثبت شده است`
      : `${dateLabel} · فعالیت یادگیری ثبت نشده است`;
  }
  return `${dateLabel} · ${parts.join(' · ')}`;
}
