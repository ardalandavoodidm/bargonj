import { buildInitialContentStore } from '../data/adminSeedData';
import { BARGONJ_DEMO_DATASET, INITIAL_DEMO_PROGRESS } from '../data/demoData';
import {
  createInitialCompetitionStore,
  createInitialCompetitionUserState,
} from '../data/competitionSeedData';
import {
  createDefaultGamificationConfig,
  createEmptyGamificationUserState,
} from '../data/gamificationSeedData';
import type {
  BargonjDataset,
  ContentStoreState,
  GamificationConfig,
  GamificationUserState,
  UserProgressState,
  UserRole,
} from '../types/domain';
import { createEmptyLearningProfile } from '../utils/learningEngine';
import { PHASE_1_STORAGE_KEY, PHASE_3_CMS_STORAGE_KEY } from './firebase.config';

/**
 * Abstraction layer separating UI components from the underlying data source.
 * Uses DemoBargonjRepository with localStorage persistence for progress and Phase 3 CMS.
 * Ready to be replaced by FirebaseBargonjRepository implementing the same interface.
 */
export interface BargonjRepository {
  getDataset(): Promise<BargonjDataset>;
  loadUserProgress(): UserProgressState;
  saveUserProgress(progress: UserProgressState): void;
  resetUserProgress(): UserProgressState;
  createEmptyProgressState(): UserProgressState;
  loadContentStore(dataset: BargonjDataset): ContentStoreState;
  saveContentStore(state: ContentStoreState): void;
  resetContentStore(dataset: BargonjDataset): ContentStoreState;
}

function isValidObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidRole(value: unknown): value is UserRole {
  return value === 'employee' || value === 'content_manager' || value === 'admin';
}

export class DemoBargonjRepository implements BargonjRepository {
  async getDataset(): Promise<BargonjDataset> {
    return BARGONJ_DEMO_DATASET;
  }

  loadUserProgress(): UserProgressState {
    try {
      const raw = window.localStorage.getItem(PHASE_1_STORAGE_KEY);
      if (!raw) {
        return { ...INITIAL_DEMO_PROGRESS };
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isValidObject(parsed)) {
        return { ...INITIAL_DEMO_PROGRESS };
      }
      return {
        reviewedProductIds: Array.isArray(parsed.reviewedProductIds)
          ? parsed.reviewedProductIds.filter((x): x is string => typeof x === 'string')
          : INITIAL_DEMO_PROGRESS.reviewedProductIds,
        recentlyViewedProductIds: Array.isArray(parsed.recentlyViewedProductIds)
          ? parsed.recentlyViewedProductIds.filter((x): x is string => typeof x === 'string')
          : INITIAL_DEMO_PROGRESS.recentlyViewedProductIds,
        completedDailyChallengeIds: Array.isArray(parsed.completedDailyChallengeIds)
          ? parsed.completedDailyChallengeIds.filter((x): x is string => typeof x === 'string')
          : INITIAL_DEMO_PROGRESS.completedDailyChallengeIds,
        savedGameReminderIds: Array.isArray(parsed.savedGameReminderIds)
          ? parsed.savedGameReminderIds.filter((x): x is string => typeof x === 'string')
          : INITIAL_DEMO_PROGRESS.savedGameReminderIds,
        interestedCampaignIds: Array.isArray(parsed.interestedCampaignIds)
          ? parsed.interestedCampaignIds.filter((x): x is string => typeof x === 'string')
          : INITIAL_DEMO_PROGRESS.interestedCampaignIds,
        earnedBonusCoins:
          typeof parsed.earnedBonusCoins === 'number' && Number.isFinite(parsed.earnedBonusCoins)
            ? parsed.earnedBonusCoins
            : INITIAL_DEMO_PROGRESS.earnedBonusCoins,
        earnedBonusXp:
          typeof parsed.earnedBonusXp === 'number' && Number.isFinite(parsed.earnedBonusXp)
            ? parsed.earnedBonusXp
            : INITIAL_DEMO_PROGRESS.earnedBonusXp,
        numeralLocale: parsed.numeralLocale === 'en' ? 'en' : 'fa',
        gameHistory: Array.isArray(parsed.gameHistory)
          ? (parsed.gameHistory as UserProgressState['gameHistory'])
          : INITIAL_DEMO_PROGRESS.gameHistory,
        learningProfile: isValidObject(parsed.learningProfile)
          ? (() => {
              const lp = parsed.learningProfile as Record<string, unknown>;
              const fallback = createEmptyLearningProfile();
              return {
                productStudyDates: isValidObject(lp.productStudyDates)
                  ? (lp.productStudyDates as UserProgressState['learningProfile']['productStudyDates'])
                  : fallback.productStudyDates,
                reviewSchedule: isValidObject(lp.reviewSchedule)
                  ? (lp.reviewSchedule as UserProgressState['learningProfile']['reviewSchedule'])
                  : fallback.reviewSchedule,
                processedSessionIds: Array.isArray(lp.processedSessionIds)
                  ? lp.processedSessionIds.filter((x): x is string => typeof x === 'string')
                  : fallback.processedSessionIds,
                recentActivities: Array.isArray(lp.recentActivities)
                  ? (lp.recentActivities as UserProgressState['learningProfile']['recentActivities'])
                  : fallback.recentActivities,
                knowledgeTrend: Array.isArray(lp.knowledgeTrend)
                  ? (lp.knowledgeTrend as UserProgressState['learningProfile']['knowledgeTrend'])
                  : fallback.knowledgeTrend,
                reviewSessionsCompleted:
                  typeof lp.reviewSessionsCompleted === 'number' &&
                  Number.isFinite(lp.reviewSessionsCompleted)
                    ? lp.reviewSessionsCompleted
                    : fallback.reviewSessionsCompleted,
                readNotificationIds: Array.isArray(lp.readNotificationIds)
                  ? lp.readNotificationIds.filter((x): x is string => typeof x === 'string')
                  : fallback.readNotificationIds,
                categoryAccuracySnapshots: isValidObject(lp.categoryAccuracySnapshots)
                  ? (lp.categoryAccuracySnapshots as UserProgressState['learningProfile']['categoryAccuracySnapshots'])
                  : fallback.categoryAccuracySnapshots,
              };
            })()
          : createEmptyLearningProfile(),
        gamification: isValidObject(parsed.gamification)
          ? (() => {
              const g = parsed.gamification as Record<string, unknown>;
              const fallback = createEmptyGamificationUserState(
                BARGONJ_DEMO_DATASET.profile.id,
                BARGONJ_DEMO_DATASET.profile.baseSoliCoins,
                true
              );
              const txs = Array.isArray(g.transactions) && g.transactions.length > 0
                ? (g.transactions as GamificationUserState['transactions'])
                : fallback.transactions;
              return {
                transactions: txs,
                unlockedBadges: isValidObject(g.unlockedBadges)
                  ? (g.unlockedBadges as GamificationUserState['unlockedBadges'])
                  : fallback.unlockedBadges,
                claimedMissionKeys: Array.isArray(g.claimedMissionKeys)
                  ? g.claimedMissionKeys.filter((x): x is string => typeof x === 'string')
                  : fallback.claimedMissionKeys,
                redemptions: Array.isArray(g.redemptions)
                  ? (g.redemptions as GamificationUserState['redemptions'])
                  : fallback.redemptions,
                streak: isValidObject(g.streak)
                  ? {
                      activeLocalDates: Array.isArray((g.streak as Record<string, unknown>).activeLocalDates)
                        ? ((g.streak as Record<string, unknown>).activeLocalDates as unknown[]).filter(
                            (x): x is string => typeof x === 'string'
                          )
                        : fallback.streak.activeLocalDates,
                      longestStreakDays:
                        typeof (g.streak as Record<string, unknown>).longestStreakDays === 'number'
                          ? ((g.streak as Record<string, unknown>).longestStreakDays as number)
                          : fallback.streak.longestStreakDays,
                    }
                  : fallback.streak,
                bestCorrectAnswerStreak:
                  typeof g.bestCorrectAnswerStreak === 'number' &&
                  Number.isFinite(g.bestCorrectAnswerStreak)
                    ? g.bestCorrectAnswerStreak
                    : 0,
                currentCorrectAnswerStreak:
                  typeof g.currentCorrectAnswerStreak === 'number' &&
                  Number.isFinite(g.currentCorrectAnswerStreak)
                    ? g.currentCorrectAnswerStreak
                    : 0,
                xpEventLedger: isValidObject(g.xpEventLedger)
                  ? (g.xpEventLedger as GamificationUserState['xpEventLedger'])
                  : fallback.xpEventLedger,
                equippedProfileFrameRewardId:
                  typeof g.equippedProfileFrameRewardId === 'string'
                    ? g.equippedProfileFrameRewardId
                    : null,
                lastUnlockedBadgeIds: Array.isArray(g.lastUnlockedBadgeIds)
                  ? g.lastUnlockedBadgeIds.filter((x): x is string => typeof x === 'string')
                  : [],
              };
            })()
          : createEmptyGamificationUserState(
              BARGONJ_DEMO_DATASET.profile.id,
              BARGONJ_DEMO_DATASET.profile.baseSoliCoins,
              true
            ),
        competitions: isValidObject(parsed.competitions)
          ? (() => {
              const c = parsed.competitions as Record<string, unknown>;
              const fallback = createInitialCompetitionUserState(
                BARGONJ_DEMO_DATASET.profile.id,
                BARGONJ_DEMO_DATASET.profile.fullName,
                BARGONJ_DEMO_DATASET.profile.avatarUrl
              );
              return {
                joinedCompetitionIds: Array.isArray(c.joinedCompetitionIds)
                  ? c.joinedCompetitionIds.filter((x): x is string => typeof x === 'string')
                  : fallback.joinedCompetitionIds,
                joinedCampaignIds: Array.isArray(c.joinedCampaignIds)
                  ? c.joinedCampaignIds.filter((x): x is string => typeof x === 'string')
                  : fallback.joinedCampaignIds,
                activeTeamId:
                  typeof c.activeTeamId === 'string' || c.activeTeamId === null
                    ? (c.activeTeamId as string | null)
                    : fallback.activeTeamId,
                duels: Array.isArray(c.duels) && c.duels.length > 0
                  ? (c.duels as UserProgressState['competitions']['duels'])
                  : fallback.duels,
                league: isValidObject(c.league)
                  ? (c.league as unknown as UserProgressState['competitions']['league'])
                  : fallback.league,
                claimedCompetitionRewardKeys: Array.isArray(c.claimedCompetitionRewardKeys)
                  ? c.claimedCompetitionRewardKeys.filter((x): x is string => typeof x === 'string')
                  : fallback.claimedCompetitionRewardKeys,
                earnedCertificates: Array.isArray(c.earnedCertificates)
                  ? (c.earnedCertificates as UserProgressState['competitions']['earnedCertificates'])
                  : fallback.earnedCertificates,
                notifications: Array.isArray(c.notifications)
                  ? (c.notifications as UserProgressState['competitions']['notifications'])
                  : fallback.notifications,
                duelWins: typeof c.duelWins === 'number' ? c.duelWins : fallback.duelWins,
                duelDraws: typeof c.duelDraws === 'number' ? c.duelDraws : fallback.duelDraws,
                duelLosses: typeof c.duelLosses === 'number' ? c.duelLosses : fallback.duelLosses,
                leagueWeeklyBonusScore:
                  typeof c.leagueWeeklyBonusScore === 'number'
                    ? c.leagueWeeklyBonusScore
                    : fallback.leagueWeeklyBonusScore,
                countedActivityIds: Array.isArray(c.countedActivityIds)
                  ? c.countedActivityIds.filter((x): x is string => typeof x === 'string')
                  : fallback.countedActivityIds,
              };
            })()
          : createInitialCompetitionUserState(
              BARGONJ_DEMO_DATASET.profile.id,
              BARGONJ_DEMO_DATASET.profile.fullName,
              BARGONJ_DEMO_DATASET.profile.avatarUrl
            ),
      };
    } catch {
      return { ...INITIAL_DEMO_PROGRESS };
    }
  }

  saveUserProgress(progress: UserProgressState): void {
    try {
      window.localStorage.setItem(PHASE_1_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota or private browsing errors cleanly
    }
  }

  resetUserProgress(): UserProgressState {
    const fresh: UserProgressState = JSON.parse(JSON.stringify(INITIAL_DEMO_PROGRESS));
    this.saveUserProgress(fresh);
    return fresh;
  }

  createEmptyProgressState(): UserProgressState {
    return {
      reviewedProductIds: [],
      recentlyViewedProductIds: [],
      completedDailyChallengeIds: [],
      savedGameReminderIds: [],
      interestedCampaignIds: [],
      earnedBonusCoins: 0,
      earnedBonusXp: 0,
      numeralLocale: 'fa',
      gameHistory: [],
      learningProfile: createEmptyLearningProfile(),
      gamification: createEmptyGamificationUserState(),
      competitions: createInitialCompetitionUserState(),
    };
  }

  loadContentStore(dataset: BargonjDataset): ContentStoreState {
    const fallback = buildInitialContentStore(dataset.categories, dataset.products);
    try {
      const raw = window.localStorage.getItem(PHASE_3_CMS_STORAGE_KEY);
      if (!raw) {
        return fallback;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isValidObject(parsed)) {
        return fallback;
      }
      return {
        categories: Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? (parsed.categories as ContentStoreState['categories'])
          : fallback.categories,
        products: Array.isArray(parsed.products) && parsed.products.length > 0
          ? (parsed.products as ContentStoreState['products'])
          : fallback.products,
        questions: Array.isArray(parsed.questions)
          ? (parsed.questions as ContentStoreState['questions'])
          : fallback.questions,
        learningMaterials: Array.isArray(parsed.learningMaterials)
          ? (parsed.learningMaterials as ContentStoreState['learningMaterials'])
          : fallback.learningMaterials,
        activityLog: Array.isArray(parsed.activityLog)
          ? (parsed.activityLog as ContentStoreState['activityLog'])
          : fallback.activityLog,
        activeRole: isValidRole(parsed.activeRole) ? parsed.activeRole : fallback.activeRole,
        requireSourceVerification:
          typeof parsed.requireSourceVerification === 'boolean'
            ? parsed.requireSourceVerification
            : fallback.requireSourceVerification,
        gamificationConfig: isValidObject(parsed.gamificationConfig)
          ? (() => {
              const cfg = parsed.gamificationConfig as Record<string, unknown>;
              const def = createDefaultGamificationConfig();
              return {
                rewardRules:
                  Array.isArray(cfg.rewardRules) && cfg.rewardRules.length > 0
                    ? (cfg.rewardRules as GamificationConfig['rewardRules'])
                    : def.rewardRules,
                levels:
                  Array.isArray(cfg.levels) && cfg.levels.length > 0
                    ? (cfg.levels as GamificationConfig['levels'])
                    : def.levels,
                badges:
                  Array.isArray(cfg.badges) && cfg.badges.length > 0
                    ? (cfg.badges as GamificationConfig['badges'])
                    : def.badges,
                missions:
                  Array.isArray(cfg.missions) && cfg.missions.length > 0
                    ? (cfg.missions as GamificationConfig['missions'])
                    : def.missions,
                rewardCatalog:
                  Array.isArray(cfg.rewardCatalog) && cfg.rewardCatalog.length > 0
                    ? (cfg.rewardCatalog as GamificationConfig['rewardCatalog'])
                    : def.rewardCatalog,
                coinsPerCorrectAnswer:
                  typeof cfg.coinsPerCorrectAnswer === 'number'
                    ? cfg.coinsPerCorrectAnswer
                    : def.coinsPerCorrectAnswer,
                xpPerCorrectAnswer:
                  typeof cfg.xpPerCorrectAnswer === 'number'
                    ? cfg.xpPerCorrectAnswer
                    : def.xpPerCorrectAnswer,
                xpPerProductStudy:
                  typeof cfg.xpPerProductStudy === 'number'
                    ? cfg.xpPerProductStudy
                    : def.xpPerProductStudy,
                coinsPerProductStudy:
                  typeof cfg.coinsPerProductStudy === 'number'
                    ? cfg.coinsPerProductStudy
                    : def.coinsPerProductStudy,
              };
            })()
          : fallback.gamificationConfig,
        competitionStore: isValidObject(parsed.competitionStore)
          ? (() => {
              const cs = parsed.competitionStore as Record<string, unknown>;
              const def = createInitialCompetitionStore();
              return {
                competitions:
                  Array.isArray(cs.competitions) && cs.competitions.length > 0
                    ? (cs.competitions as ContentStoreState['competitionStore']['competitions'])
                    : def.competitions,
                campaigns:
                  Array.isArray(cs.campaigns) && cs.campaigns.length > 0
                    ? (cs.campaigns as ContentStoreState['competitionStore']['campaigns'])
                    : def.campaigns,
                teams:
                  Array.isArray(cs.teams) && cs.teams.length > 0
                    ? (cs.teams as ContentStoreState['competitionStore']['teams'])
                    : def.teams,
                rankingConfig: isValidObject(cs.rankingConfig)
                  ? (cs.rankingConfig as unknown as ContentStoreState['competitionStore']['rankingConfig'])
                  : def.rankingConfig,
                leagueConfig: isValidObject(cs.leagueConfig)
                  ? (cs.leagueConfig as unknown as ContentStoreState['competitionStore']['leagueConfig'])
                  : def.leagueConfig,
                colleagues:
                  Array.isArray(cs.colleagues) && cs.colleagues.length > 0
                    ? (cs.colleagues as ContentStoreState['competitionStore']['colleagues'])
                    : def.colleagues,
              };
            })()
          : fallback.competitionStore,
      };
    } catch {
      return fallback;
    }
  }

  saveContentStore(state: ContentStoreState): void {
    try {
      window.localStorage.setItem(PHASE_3_CMS_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors (e.g. very large uploaded images) cleanly
    }
  }

  resetContentStore(dataset: BargonjDataset): ContentStoreState {
    const fresh = buildInitialContentStore(dataset.categories, dataset.products);
    this.saveContentStore(fresh);
    return fresh;
  }
}

export function createEmptyDataset(): BargonjDataset {
  return {
    isDemoData: false,
    demoNoticeText: '',
    profile: {
      id: '',
      fullName: 'کاربر سازمانی',
      roleTitle: '',
      departmentId: 'sales',
      departmentLabel: '',
      locationLabel: '',
      employeeCode: '',
      avatarUrl: '',
      baseSoliCoins: 0,
      baseXp: 0,
      xpPerLevel: 500,
      currentStreakDays: 0,
      joinedLabel: '',
      isDemoProfile: false,
    },
    categories: [],
    products: [],
    dailyChallenge: {
      id: '',
      dateLabel: '',
      title: 'چالش روزانه',
      topicFa: '',
      estimatedMinutes: 2,
      question: '',
      options: [],
      correctOptionId: '',
      explanation: '',
      rewardCoins: 0,
      rewardXp: 0,
      relatedProductId: '',
    },
    recommendedActivities: [],
    games: [],
    campaigns: [],
    leaderboard: [],
    achievements: [],
  };
}

export function createEmptyContentStore(): ContentStoreState {
  const emptyComp = createInitialCompetitionStore();
  return {
    categories: [],
    products: [],
    questions: [],
    learningMaterials: [],
    activityLog: [],
    activeRole: 'employee',
    requireSourceVerification: true,
    gamificationConfig: createDefaultGamificationConfig(),
    competitionStore: {
      competitions: [],
      campaigns: [],
      teams: [],
      rankingConfig: emptyComp.rankingConfig,
      leagueConfig: emptyComp.leagueConfig,
      colleagues: [],
    },
  };
}

export const bargonjRepository: BargonjRepository = new DemoBargonjRepository();
