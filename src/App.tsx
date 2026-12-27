import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageSkeleton } from './components/ui/PageSkeleton';
import { ToastBanner, type ToastMessage } from './components/admin/ToastBanner';
import { EnterpriseAuthModal } from './components/auth/EnterpriseAuthModal';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { RouteGuard } from './components/auth/RouteGuard';
import { FeedbackModal } from './components/feedback/FeedbackModal';
import { PilotEmployeeModal } from './components/pilot/PilotEmployeeModal';
import { AchievementUnlockBanner } from './components/gamification/AchievementUnlockBanner';
import { DailyChallengeGameModal } from './components/games/DailyChallengeGameModal';
import { AppShell } from './components/layout/AppShell';
import { useAuth } from './context/AuthContext';
import { FRONTEND_ENV } from './config/environment';
import { normalizeToEnterpriseRole, toLegacyUiRole } from './config/rbac';
import { ApiClientError, bargonjApiClient } from './services/api/apiClient';
import { createIdempotencyKey, gameApiClient } from './services/api/gameApiClient';
import { socialAnalyticsClient } from './services/api/socialAnalyticsClient';
import { qaPilotClient } from './services/api/qaPilotClient';
import { enterpriseRepository } from './services/repositories/repositoryFactory';
import { mapServerGameHistoryItem } from './services/repositories/apiMappers';
import { useCmsDomainActions } from './hooks/app/useCmsDomainActions';
import { useQaPilotDomainActions } from './hooks/app/useQaPilotDomainActions';
import { CampaignDetailDrawer } from './components/modals/CampaignDetailDrawer';
import { GamePreviewDrawer } from './components/modals/GamePreviewDrawer';
import { getNavItem, getRoleMeta } from './config/navigation';
import { BARGONJ_DEMO_DATASET } from './data/demoData';
import { DEMO_LEARNING_PATHS } from './data/learningPaths';
import { createInitialPilotState } from './data/pilotSeedData';
import { createInitialQaState } from './data/qaSeedData';
import type { PilotExecutionState } from './types/pilot';
import type { AchievementsTabId } from './pages/AchievementsPage';
import type { CompetitionsSubTab } from './pages/CompetitionsPage';
import { HomePage } from './pages/HomePage';
import type { LearningTabId } from './pages/LearningPage';

const AchievementsPage = lazy(() =>
  import('./pages/AchievementsPage').then((m) => ({ default: m.AchievementsPage })),
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const CompetitionsPage = lazy(() =>
  import('./pages/CompetitionsPage').then((m) => ({ default: m.CompetitionsPage })),
);
const GamesPage = lazy(() => import('./pages/GamesPage').then((m) => ({ default: m.GamesPage })));
const LearningPage = lazy(() =>
  import('./pages/LearningPage').then((m) => ({ default: m.LearningPage })),
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })),
);
const ProductsPage = lazy(() =>
  import('./pages/ProductsPage').then((m) => ({ default: m.ProductsPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const CommercialLandingView = lazy(() =>
  import('./components/marketing/CommercialLandingView').then((m) => ({
    default: m.CommercialLandingView,
  })),
);
import {
  bargonjRepository,
  createEmptyContentStore,
  createEmptyDataset,
} from './services/repository';
import type {
  LearningPath,
  AdminTabId,
  BadgeDefinition,
  BargonjDataset,
  Campaign,
  CampaignRecord,
  CampaignStatus,
  CompetitionRecord,
  CompetitionStatus,
  ContentStoreState,
  DemoColleagueProfile,
  DuelAnswerSummary,
  DuelRecord,
  GameModule,
  GameSessionResult,
  GamificationConfig,
  LeaderboardRankingConfig,
  LeagueConfig,
  NavSectionId,
  NumeralLocale,
  Product,
  ProductCategoryId,
  ProductSortMode,
  RewardCatalogItem,
  TransactionDirection,
  UserProgressState,
} from './types/domain';
import type { QaStoreState } from './types/qa';
import {
  generateSlugId,
  parseRouteFromHash,
  type ParsedRoute,
} from './utils/appRoute';
import {
  canEditContent,
  canManageSettings,
  computeAdminKpis,
  createActivityEntry,
  createNowIsoDate,
  getGameEligibleQuestions,
  getPublishedLearningMaterials,
  getPublishedProducts,
} from './utils/adminLogic';
import {
  DEFAULT_SCORING_CONFIG,
  computeGameLearningStats,
  getTodayDailyChallengeKey,
  pickDailyChallengeQuestion,
} from './utils/gameEngine';
import {
  appendLedgerTransaction,
  calculateGamifiedLevelProgress,
  computeBadgeProgressList,
  computeLearningStreak,
  computeMissionProgressList,
  computeTotalXpFromLedger,
  computeWalletSummary,
  evaluateAndApplyGamification,
  getLocalIsoDate,
  getRewardRule,
  redeemCatalogReward,
} from './utils/gamificationEngine';
import {
  buildRankedLeaderboard,
  computeCategoryMastery,
  formatNumber,
  type LevelProgress,
} from './utils/formatters';
import {
  applyGameSessionToLearningProfile,
  buildSmartReviewQueue,
  computeCategoryKnowledgeMap,
  computeLearningPathProgress,
  computeOverallLearningSummary,
  computeProductKnowledgeProfiles,
  generateLearningNotifications,
  generatePersonalizedRecommendations,
} from './utils/learningEngine';
import {
  addMemberToTeam,
  applyVerifiedActivityToStore,
  createDuelRecord,
  createCompetitionNotification,
  createNewTeam,
  finalizeDuelOutcome,
  getLeagueTierMeta,
  grantCompetitionRewardOnce,
  resolveLeagueOutcome,
  selectDuelQuestions,
} from './utils/competitionEngine';

export default function App() {
  const enterpriseAuth = useAuth();
  const [isEnterpriseAuthOpen, setIsEnterpriseAuthOpen] = useState(false);
  const [isIntroOpen, setIsIntroOpen] = useState(false);
  const [prodSyncError, setProdSyncError] = useState<string | null>(null);
  const [apiLearningPaths, setApiLearningPaths] = useState<LearningPath[]>([]);
  const [serverWalletSnapshot, setServerWalletSnapshot] = useState<{
    coinBalance: number;
    totalXp: number;
    level: number;
    currentStreak: number;
  } | null>(null);
  const effectiveAppMode: 'demo' | 'production' =
    enterpriseAuth.isApiAuthMode || enterpriseAuth.isProduction ? 'production' : 'demo';
  const effectiveUiRole = toLegacyUiRole(enterpriseAuth.user?.role ?? 'employee');
  const activeAuthModalOpen = isEnterpriseAuthOpen || enterpriseAuth.isAuthModalOpen;
  const openEnterpriseLogin = useCallback(() => {
    setIsEnterpriseAuthOpen(true);
    enterpriseAuth.openAuthModal();
  }, [enterpriseAuth]);
  const closeEnterpriseLogin = useCallback(() => {
    setIsEnterpriseAuthOpen(false);
    enterpriseAuth.closeAuthModal();
  }, [enterpriseAuth]);

  const [baseDataset, setBaseDataset] = useState<BargonjDataset>(() =>
    effectiveAppMode === 'production' ? createEmptyDataset() : BARGONJ_DEMO_DATASET
  );
  const [contentStore, setContentStore] = useState<ContentStoreState>(() =>
    effectiveAppMode === 'production'
      ? createEmptyContentStore()
      : bargonjRepository.loadContentStore(BARGONJ_DEMO_DATASET)
  );
  const [progress, setProgress] = useState<UserProgressState>(() =>
    effectiveAppMode === 'production'
      ? bargonjRepository.createEmptyProgressState()
      : bargonjRepository.loadUserProgress()
  );
  const activeLearningPaths = useMemo(
    () => (effectiveAppMode === 'production' ? apiLearningPaths : DEMO_LEARNING_PATHS),
    [apiLearningPaths, effectiveAppMode]
  );
  const progressRef = useRef<UserProgressState>(progress);
  progressRef.current = progress;
  const [route, setRoute] = useState<ParsedRoute>(() => parseRouteFromHash());
  const [productReturnSection, setProductReturnSection] = useState<NavSectionId>('products');

  // Product Library filter state (preserved across detail page back navigation)
  const [productQuery, setProductQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategoryId | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'reviewed' | 'pending'>('all');
  const [isNewOnly, setIsNewOnly] = useState(false);
  const [sortMode, setSortMode] = useState<ProductSortMode>('default');

  // Interactive modals, drawers & toast feedback
  const [activeGame, setActiveGame] = useState<GameModule | null>(null);
  const [activeCampaign, setActiveCampaign] = useState<Campaign | null>(null);
  const [activeDuel, setActiveDuel] = useState<DuelRecord | null>(null);
  const [isDailyModalOpen, setIsDailyModalOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isPilotModalOpen, setIsPilotModalOpen] = useState(false);
  const [qaState, setQaState] = useState<QaStoreState>(() => {
    if (effectiveAppMode === 'production') {
      return createInitialQaState();
    }
    try {
      const raw = window.localStorage.getItem('bargonj_qa_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as QaStoreState;
        if (parsed && Array.isArray(parsed.feedbackReports) && Array.isArray(parsed.uatScenarios)) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted local storage
    }
    return createInitialQaState();
  });
  const [pilotState, setPilotState] = useState<PilotExecutionState>(() => {
    if (effectiveAppMode === 'production') {
      return createInitialPilotState('production');
    }
    try {
      const raw = window.localStorage.getItem('bargonj_pilot_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as PilotExecutionState;
        if (parsed && parsed.config && Array.isArray(parsed.readinessChecks)) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted local storage
    }
    return createInitialPilotState('demo');
  });
  const wasProductionRef = useRef(false);
  const [learningFocusPathId, setLearningFocusPathId] = useState<string | null>(null);
  const [newlyUnlockedBadges, setNewlyUnlockedBadges] = useState<BadgeDefinition[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    setToast({ id: Date.now() + Math.floor(Math.random() * 1000), text, tone });
  }, []);

  // Hydrate via demo repository ONLY in isolated demo_local mode (never in Production/API mode)
  useEffect(() => {
    if (effectiveAppMode === 'production') return;
    let mounted = true;
    bargonjRepository.getDataset().then((loaded) => {
      if (mounted) {
        setBaseDataset(loaded);
      }
    });
    return () => {
      mounted = false;
    };
  }, [effectiveAppMode]);

  // Sync browser back/forward with hash routes including #products/<id> and #admin/<tab>
  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRouteFromHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Clear user state and cached domain data immediately on logout or account switch.
  useEffect(() => {
    return enterpriseAuth.registerCachePurgeHandler(() => {
      setProgress(bargonjRepository.createEmptyProgressState());
      setBaseDataset(effectiveAppMode === 'production' ? createEmptyDataset() : BARGONJ_DEMO_DATASET);
      setContentStore(
        effectiveAppMode === 'production'
          ? createEmptyContentStore()
          : bargonjRepository.loadContentStore(BARGONJ_DEMO_DATASET)
      );
      setApiLearningPaths([]);
      setServerWalletSnapshot(null);
      setQaState(createInitialQaState());
      setPilotState(createInitialPilotState('production'));
      setActiveDuel(null);
      setActiveCampaign(null);
      setActiveGame(null);
      setNewlyUnlockedBadges([]);
    });
  }, [effectiveAppMode, enterpriseAuth]);

  // Persist user progress and CMS store locally ONLY in Demo mode (never in Production/API mode).
  useEffect(() => {
    if (enterpriseAuth.isolation.allowLocalStoragePersistence && effectiveAppMode === 'demo') {
      bargonjRepository.saveUserProgress(progress);
    }
  }, [progress, effectiveAppMode, enterpriseAuth.isolation.allowLocalStoragePersistence]);

  useEffect(() => {
    if (enterpriseAuth.isolation.allowLocalStoragePersistence && effectiveAppMode === 'demo') {
      bargonjRepository.saveContentStore(contentStore);
    }
  }, [contentStore, effectiveAppMode, enterpriseAuth.isolation.allowLocalStoragePersistence]);

  useEffect(() => {
    if (enterpriseAuth.isolation.allowLocalStoragePersistence && effectiveAppMode === 'demo') {
      try {
        window.localStorage.setItem('bargonj_qa_state_v1', JSON.stringify(qaState));
      } catch {
        // ignore quota errors
      }
    }
  }, [qaState, effectiveAppMode, enterpriseAuth.isolation.allowLocalStoragePersistence]);

  useEffect(() => {
    if (enterpriseAuth.isolation.allowLocalStoragePersistence && effectiveAppMode === 'demo') {
      try {
        window.localStorage.setItem('bargonj_pilot_state_v1', JSON.stringify(pilotState));
      } catch {
        // ignore quota errors
      }
    }
  }, [pilotState, effectiveAppMode, enterpriseAuth.isolation.allowLocalStoragePersistence]);

  // Production/API hydration strictly from NestJS /api/v1/* + PostgreSQL (zero Firebase, zero Demo leak)
  const hydrateFromBackendApi = useCallback(async () => {
    if (effectiveAppMode !== 'production') return;
    if (!enterpriseAuth.user) {
      setProdSyncError('در حالت عملیاتی، برای دریافت داده‌های واقعی از PostgreSQL وارد حساب سازمانی شوید.');
      return;
    }

    setProdSyncError(null);
    const isPrivileged =
      enterpriseAuth.user.role !== 'employee';

    const [
      catRes,
      prodRes,
      qRes,
      matRes,
      pathsRes,
      walletRes,
      compsRes,
      duelsRes,
      teamsRes,
      leaguesRes,
      campaignsRes,
      notifRes,
      feedbackRes,
      uatRes,
      pilotCfgRes,
      pilotParticipantsRes,
      gameHistoryRes,
      learningProgressRes,
    ] = await Promise.allSettled([
      enterpriseRepository.listCategories(),
      enterpriseRepository.listProducts({ pageSize: 100 }),
      isPrivileged
        ? enterpriseRepository.listQuestions({ pageSize: 100 })
        : enterpriseRepository.listPlayableQuestions({ pageSize: 100 }),
      enterpriseRepository.listLearningMaterials({ pageSize: 100 }),
      socialAnalyticsClient.listLearningPaths(),
      gameApiClient.getWallet(),
      socialAnalyticsClient.listCompetitions(),
      socialAnalyticsClient.listDuels(),
      socialAnalyticsClient.listTeams(),
      socialAnalyticsClient.listLeagues(),
      socialAnalyticsClient.listCampaigns(),
      socialAnalyticsClient.listNotifications({ pageSize: 50 }),
      isPrivileged ? qaPilotClient.listFeedback({ pageSize: 50 }) : Promise.resolve({ data: [] }),
      isPrivileged ? qaPilotClient.listUatScenarios() : Promise.resolve({ data: [] }),
      enterpriseAuth.user.role === 'super_admin' || enterpriseAuth.user.role === 'org_admin'
        ? qaPilotClient.getPilotConfig()
        : Promise.resolve({ data: null }),
      isPrivileged ? qaPilotClient.listParticipants() : Promise.resolve({ data: [] }),
      gameApiClient.getHistory({ pageSize: 50 }),
      socialAnalyticsClient.getLearningProgress(),
    ]);

    const errors: string[] = [];

    if (catRes.status === 'fulfilled') {
      setContentStore((prev) => ({ ...prev, categories: catRes.value }));
      setBaseDataset((prev) => ({ ...prev, isDemoData: false, categories: catRes.value }));
    } else {
      errors.push('دسته‌بندی‌ها');
    }

    if (prodRes.status === 'fulfilled') {
      setContentStore((prev) => ({ ...prev, products: prodRes.value.items }));
      setBaseDataset((prev) => ({ ...prev, isDemoData: false, products: prodRes.value.items }));
    } else {
      errors.push('محصولات');
    }

    if (qRes.status === 'fulfilled') {
      setContentStore((prev) => ({ ...prev, questions: qRes.value.items }));
    } else {
      errors.push('سؤالات');
    }

    if (matRes.status === 'fulfilled') {
      setContentStore((prev) => ({ ...prev, learningMaterials: matRes.value.items }));
    }

    if (pathsRes.status === 'fulfilled' && Array.isArray(pathsRes.value.data)) {
      setApiLearningPaths(pathsRes.value.data as LearningPath[]);
    }

    if (walletRes.status === 'fulfilled') {
      const w = walletRes.value.data;
      setServerWalletSnapshot({
        coinBalance: w.coinBalance,
        totalXp: w.totalXp,
        level: w.level,
        currentStreak: w.currentStreak,
      });
      setBaseDataset((prev) => ({
        ...prev,
        isDemoData: false,
        profile: {
          ...prev.profile,
          id: enterpriseAuth.user?.id ?? '',
          fullName: enterpriseAuth.user?.displayName ?? prev.profile.fullName,
          roleTitle: enterpriseAuth.user?.jobTitle ?? '',
          departmentLabel: enterpriseAuth.user?.department ?? '',
          avatarUrl: enterpriseAuth.user?.avatarUrl ?? '',
          level: w.level,
          baseXp: w.totalXp,
          baseSoliCoins: w.coinBalance,
          streakDays: w.currentStreak,
        },
      }));
    }

    if (compsRes.status === 'fulfilled' && Array.isArray(compsRes.value.data)) {
      setContentStore((prev) => ({
        ...prev,
        competitionStore: {
          ...prev.competitionStore,
          competitions: compsRes.value.data as CompetitionRecord[],
        },
      }));
    }

    if (duelsRes.status === 'fulfilled' && Array.isArray(duelsRes.value.data)) {
      setProgress((prev) => ({
        ...prev,
        competitions: {
          ...prev.competitions,
          duels: duelsRes.value.data as DuelRecord[],
        },
      }));
    }

    if (teamsRes.status === 'fulfilled' && Array.isArray(teamsRes.value.data)) {
      setContentStore((prev) => ({
        ...prev,
        competitionStore: {
          ...prev.competitionStore,
          teams: teamsRes.value.data as ContentStoreState['competitionStore']['teams'],
        },
      }));
    }

    if (campaignsRes.status === 'fulfilled' && Array.isArray(campaignsRes.value.data)) {
      setContentStore((prev) => ({
        ...prev,
        competitionStore: {
          ...prev.competitionStore,
          campaigns: campaignsRes.value.data as CampaignRecord[],
        },
      }));
    }

    void leaguesRes;
    void notifRes;

    if (gameHistoryRes.status === 'fulfilled' && Array.isArray(gameHistoryRes.value.data)) {
      const mappedHistory = gameHistoryRes.value.data.map(mapServerGameHistoryItem);
      setProgress((prev) => ({
        ...prev,
        gameHistory: mappedHistory,
      }));
    }

    if (learningProgressRes.status === 'fulfilled' && learningProgressRes.value.data) {
      const lp = learningProgressRes.value.data as {
        reviewedProductIds?: unknown;
        completedDailyChallengeIds?: unknown;
        earnedBonusXp?: unknown;
        earnedBonusCoins?: unknown;
        xpEarned?: unknown;
        coinsEarned?: unknown;
      };
      setProgress((prev) => ({
        ...prev,
        reviewedProductIds: Array.isArray(lp.reviewedProductIds)
          ? lp.reviewedProductIds.filter((id): id is string => typeof id === 'string')
          : prev.reviewedProductIds,
        completedDailyChallengeIds: Array.isArray(lp.completedDailyChallengeIds)
          ? lp.completedDailyChallengeIds.filter((id): id is string => typeof id === 'string')
          : prev.completedDailyChallengeIds,
        earnedBonusXp:
          typeof lp.earnedBonusXp === 'number'
            ? lp.earnedBonusXp
            : typeof lp.xpEarned === 'number'
              ? lp.xpEarned
              : prev.earnedBonusXp,
        earnedBonusCoins:
          typeof lp.earnedBonusCoins === 'number'
            ? lp.earnedBonusCoins
            : typeof lp.coinsEarned === 'number'
              ? lp.coinsEarned
              : prev.earnedBonusCoins,
      }));
    }

    if (feedbackRes.status === 'fulfilled' && Array.isArray(feedbackRes.value.data) && feedbackRes.value.data.length > 0) {
      setQaState((prev) => ({
        ...prev,
        feedbackReports: feedbackRes.value.data.map((f) => ({
          id: f.id,
          category:
            f.moduleKey === 'product_info' ||
            f.moduleKey === 'question_answer' ||
            f.moduleKey === 'usability' ||
            f.moduleKey === 'suggestion'
              ? f.moduleKey
              : 'technical',
          description: f.description || f.title,
          reporterUid: f.reporterUserId ?? '',
          reporterName: 'کاربر سازمانی',
          createdAtIso: f.createdAt,
          displayDate: f.createdAt.slice(0, 10),
          status:
            f.status === 'in_progress'
              ? 'in_review'
              : f.status === 'resolved'
                ? 'resolved'
                : f.status === 'closed'
                  ? 'wont_fix'
                  : 'open',
          adminResponse: f.adminResponse ?? undefined,
          isDemoRecord: false,
        })),
      }));
    }

    if (uatRes.status === 'fulfilled' && Array.isArray(uatRes.value.data) && uatRes.value.data.length > 0) {
      setQaState((prev) => ({
        ...prev,
        uatScenarios: uatRes.value.data.map((u) => ({
          id: u.id,
          role: 'employee',
          testerLabel: u.scenarioCode,
          objective: u.title,
          preconditions: '',
          steps: [],
          expectedResult: '',
          actualResult: u.notes ?? '',
          status:
            u.status === 'passed'
              ? 'pass'
              : u.status === 'failed'
                ? 'fail'
                : u.status === 'blocked'
                  ? 'blocked'
                  : 'not_tested',
          isDemoRecord: false,
        })),
      }));
    }

    if (pilotCfgRes.status === 'fulfilled' && pilotCfgRes.value.data) {
      const cfg = pilotCfgRes.value.data;
      setPilotState((prev) => ({
        ...prev,
        config: {
          ...prev.config,
          id: cfg.id,
          name: cfg.name,
          status: cfg.status as PilotExecutionState['config']['status'],
          isDemoData: false,
        },
        readinessChecks:
          cfg.readinessChecks.length > 0
            ? cfg.readinessChecks.map((c) => ({
                id: c.checkKey,
                titleFa: c.title,
                descriptionFa: '',
                required: true,
                status: c.passed ? 'verified' : 'pending',
                verificationSource: 'auto',
                owner: 'سیستم',
                verifiedAtIso: c.checkedAt,
                evidenceNote: '',
              }))
            : prev.readinessChecks,
      }));
    }

    if (
      pilotParticipantsRes.status === 'fulfilled' &&
      Array.isArray(pilotParticipantsRes.value.data)
    ) {
      setPilotState((prev) => ({
        ...prev,
        participants: pilotParticipantsRes.value.data.map((p) => ({
          id: p.userId,
          displayName: p.user?.displayName ?? 'کارمند',
          departmentLabel: p.cohort,
          studyGroup: 'pilot',
          registrationStatus: 'registered',
          invitationStatus: 'accepted',
          enrollmentDateIso: p.enrolledAt.slice(0, 10),
          participationStatus: 'active',
          completionStatus: 'in_progress',
          loginCount: 0,
          activeLearningDays: 0,
          productsStudiedCount: 0,
          gamesCompletedCount: 0,
          questionsAnsweredCount: 0,
          accuracyPercent: 0,
          scheduledReviewsCompleted: 0,
          learningPathsCompleted: 0,
          competitionParticipationCount: 0,
          feedbackSubmittedCount: 0,
          isSynthetic: false,
        })),
      }));
    }

    if (errors.length > 0) {
      setProdSyncError(
        `دریافت بخشی از داده‌ها از سرور ناموفق بود (${errors.join('، ')}). داده نمایشی جایگزین نشد.`
      );
    }
  }, [effectiveAppMode, enterpriseAuth.user]);

  useEffect(() => {
    if (effectiveAppMode !== 'production') {
      setProdSyncError(null);
      if (wasProductionRef.current) {
        wasProductionRef.current = false;
        setContentStore(bargonjRepository.loadContentStore(BARGONJ_DEMO_DATASET));
      }
      return;
    }

    wasProductionRef.current = true;
    setContentStore(createEmptyContentStore());
    setBaseDataset(createEmptyDataset());
    setPilotState(createInitialPilotState('production'));
    void hydrateFromBackendApi();
  }, [effectiveAppMode, hydrateFromBackendApi]);

  // Close open employee drawers/modals with Escape key
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveGame(null);
        setActiveCampaign(null);
        setIsDailyModalOpen(false);
        setIsFeedbackOpen(false);
        setIsPilotModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Navigation handlers
  const handleNavigate = useCallback((section: NavSectionId) => {
    setRoute((prev) => ({
      section,
      productId: null,
      adminTab: section === 'admin' ? prev.adminTab : 'overview',
      learningTab: section === 'learning' ? prev.learningTab : 'overview',
      achievementsTab: section === 'achievements' ? prev.achievementsTab : 'overview',
      competitionsTab: section === 'competitions' ? prev.competitionsTab : 'competitions',
    }));
    const targetHash = `#${section}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = section;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenLearningTab = useCallback((tab: LearningTabId, pathId?: string) => {
    setLearningFocusPathId(pathId ?? null);
    setRoute({
      section: 'learning',
      productId: null,
      adminTab: 'overview',
      learningTab: tab,
      achievementsTab: 'overview',
      competitionsTab: 'competitions',
    });
    const targetHash = tab === 'overview' ? '#learning' : `#learning/${tab}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectAchievementsTab = useCallback((tab: AchievementsTabId) => {
    setRoute({
      section: 'achievements',
      productId: null,
      adminTab: 'overview',
      learningTab: 'overview',
      achievementsTab: tab,
      competitionsTab: 'competitions',
    });
    const targetHash = tab === 'overview' ? '#achievements' : `#achievements/${tab}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }, []);

  const handleSelectCompetitionsTab = useCallback((tab: CompetitionsSubTab) => {
    setRoute({
      section: 'competitions',
      productId: null,
      adminTab: 'overview',
      learningTab: 'overview',
      achievementsTab: 'overview',
      competitionsTab: tab,
    });
    const targetHash = tab === 'competitions' ? '#competitions' : `#competitions/${tab}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectAdminTab = useCallback((tab: AdminTabId) => {
    setRoute({
      section: 'admin',
      productId: null,
      adminTab: tab,
      learningTab: 'overview',
      achievementsTab: 'overview',
      competitionsTab: 'competitions',
    });
    const targetHash = tab === 'overview' ? '#admin' : `#admin/${tab}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleExploreCategory = useCallback(
    (categoryId: ProductCategoryId) => {
      setSelectedCategory(categoryId);
      setSelectedStatus('all');
      setProductQuery('');
      setIsNewOnly(false);
      setSortMode('default');
      handleNavigate('products');
    },
    [handleNavigate]
  );

  const handleOpenProduct = useCallback(
    (product: Product) => {
      if (!route.productId) {
        setProductReturnSection(route.section === 'admin' ? 'products' : route.section);
      }

      setRoute({
        section: 'products',
        productId: product.id,
        adminTab: 'overview',
        learningTab: 'overview',
        achievementsTab: 'overview',
        competitionsTab: 'competitions',
      });
      const targetHash = `#products/${product.id}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }

      setProgress((prev) => {
        const nextRecent = [
          product.id,
          ...prev.recentlyViewedProductIds.filter((id) => id !== product.id),
        ].slice(0, 6);
        return {
          ...prev,
          recentlyViewedProductIds: nextRecent,
        };
      });

      if (effectiveAppMode === 'production' && enterpriseAuth.user) {
        void socialAnalyticsClient.recordProductView(product.id).catch(() => undefined);
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [effectiveAppMode, enterpriseAuth.user, route.productId, route.section]
  );

  const handleBackFromProductDetail = useCallback(() => {
    handleNavigate(productReturnSection);
  }, [handleNavigate, productReturnSection]);

  // Employee progress & Phase 6 centralized gamification handlers
  const handleToggleProductReviewed = useCallback(
    (product: Product) => {
      const today = getLocalIsoDate();
      const prev = progressRef.current;

      if (effectiveAppMode === 'production') {
        if (prev.reviewedProductIds.includes(product.id)) {
          showToast('مطالعه این محصول قبلاً روی سرور ثبت شده است.', 'warning');
          return;
        }
        void (async () => {
          try {
            await socialAnalyticsClient.recordProductStudy(product.id);
            const cur = progressRef.current;
            const nextState: UserProgressState = {
              ...cur,
              reviewedProductIds: cur.reviewedProductIds.includes(product.id)
                ? cur.reviewedProductIds
                : [...cur.reviewedProductIds, product.id],
              learningProfile: {
                ...cur.learningProfile,
                productStudyDates: {
                  ...cur.learningProfile.productStudyDates,
                  [product.id]: today,
                },
                recentActivities: [
                  {
                    id: `act-study-${product.id}-${Date.now()}`,
                    type: 'study' as const,
                    title: `مطالعه کارت محصول: ${product.name}`,
                    description: 'مطالعه محصول در سرور ثبت شد.',
                    isoDate: today,
                    timestamp: 'امروز',
                    productId: product.id,
                    categoryId: product.category,
                  },
                  ...cur.learningProfile.recentActivities,
                ].slice(0, 20),
              },
            };
            progressRef.current = nextState;
            setProgress(nextState);
            const wRes = await gameApiClient.getWallet().catch(() => null);
            if (wRes?.data) {
              setServerWalletSnapshot({
                coinBalance: wRes.data.coinBalance,
                totalXp: wRes.data.totalXp,
                level: wRes.data.level,
                currentStreak: wRes.data.currentStreak,
              });
            }
            showToast('مطالعه محصول با موفقیت در سرور ثبت شد.');
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'ثبت مطالعه محصول در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }

      const publishedNow = getPublishedProducts(contentStore.products);
      const publishedIdsNow = new Set(publishedNow.map((p) => p.id));
      const eligibleNow = getGameEligibleQuestions(contentStore.questions, publishedIdsNow);
      const userId = baseDataset.profile.id;

      const exists = prev.reviewedProductIds.includes(product.id);
      if (exists) {
        const nextStudyDates = { ...prev.learningProfile.productStudyDates };
        delete nextStudyDates[product.id];
        const nextState: UserProgressState = {
          ...prev,
          reviewedProductIds: prev.reviewedProductIds.filter((id) => id !== product.id),
          learningProfile: {
            ...prev.learningProfile,
            productStudyDates: nextStudyDates,
          },
        };
        progressRef.current = nextState;
        setProgress(nextState);
        return;
      }

      const nextReviewedIds = [...prev.reviewedProductIds, product.id];
      const nextLearningProfile = {
        ...prev.learningProfile,
        productStudyDates: {
          ...prev.learningProfile.productStudyDates,
          [product.id]: today,
        },
        recentActivities: [
          {
            id: `act-study-${product.id}-${Date.now()}`,
            type: 'study' as const,
            title: `مطالعه کارت محصول: ${product.name}`,
            description: 'مطالعه محصول ثبت شد و در ارزیابی سطح تسلط و مأموریت‌ها لحاظ گردید.',
            isoDate: today,
            timestamp: 'امروز',
            productId: product.id,
            categoryId: product.category,
          },
          ...prev.learningProfile.recentActivities,
        ].slice(0, 20),
      };

      const intermediate: UserProgressState = {
        ...prev,
        reviewedProductIds: nextReviewedIds,
        learningProfile: nextLearningProfile,
      };
      const knowledgeNow = computeProductKnowledgeProfiles({
        products: publishedNow,
        reviewedProductIds: nextReviewedIds,
        gameHistory: intermediate.gameHistory,
        learningProfile: nextLearningProfile,
      });
      const pathsNow = activeLearningPaths.filter((p) => p.contentStatus === 'Published').map((path) =>
        computeLearningPathProgress({
          path,
          products: publishedNow,
          questions: eligibleNow,
          productKnowledge: knowledgeNow,
          gameHistory: intermediate.gameHistory,
        })
      );
      const evalOut = evaluateAndApplyGamification({
        userId,
        progress: intermediate,
        config: contentStore.gamificationConfig,
        products: publishedNow,
        productKnowledge: knowledgeNow,
        pathProgressList: pathsNow,
        trigger: { kind: 'study_product', product },
        todayIso: today,
      });

      const nextState: UserProgressState = {
        ...intermediate,
        earnedBonusCoins: intermediate.earnedBonusCoins + evalOut.coinsAwarded,
        earnedBonusXp: intermediate.earnedBonusXp + evalOut.xpAwarded,
        gamification: evalOut.nextGamification,
        competitions: {
          ...intermediate.competitions,
          leagueWeeklyBonusScore: intermediate.competitions.leagueWeeklyBonusScore + 25,
          league: {
            ...intermediate.competitions.league,
            members: intermediate.competitions.league.members.map((m) =>
              m.isCurrentUser ? { ...m, weeklyScore: m.weeklyScore + 25 } : m
            ),
          },
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);

      setContentStore((prevStore) => ({
        ...prevStore,
        competitionStore: applyVerifiedActivityToStore({
          store: prevStore.competitionStore,
          userId,
          userName: baseDataset.profile.fullName,
          userAvatar: baseDataset.profile.avatarUrl,
          userDepartment: baseDataset.profile.departmentLabel,
          activeTeamId: nextState.competitions.activeTeamId,
          addedScore: 25,
          correctCount: 1,
          answeredCount: 1,
          categoryIds: [product.category],
        }),
      }));

      if (evalOut.newlyUnlockedBadges.length > 0) {
        setNewlyUnlockedBadges(evalOut.newlyUnlockedBadges);
      }
      if (evalOut.xpAwarded > 0 || evalOut.coinsAwarded > 0) {
        showToast(
          `مطالعه محصول ثبت شد (+${formatNumber(evalOut.xpAwarded, prev.numeralLocale)} XP${
            evalOut.coinsAwarded > 0
              ? ` · +${formatNumber(evalOut.coinsAwarded, prev.numeralLocale)} سولی‌کوین`
              : ''
          }).`
        );
      }
    },
    [
      activeLearningPaths,
      baseDataset.profile.id,
      contentStore.gamificationConfig,
      contentStore.products,
      contentStore.questions,
      effectiveAppMode,
      showToast,
    ]
  );

  const handleCompleteGame = useCallback(
    (result: GameSessionResult) => {
      const today = getLocalIsoDate();
      const localResult: GameSessionResult = { ...result, isoDate: today };
      const prev = progressRef.current;

      if (effectiveAppMode === 'production') {
        if (!prev.gameHistory.some((g) => g.id === localResult.id)) {
          const nextState: UserProgressState = {
            ...prev,
            gameHistory: [localResult, ...prev.gameHistory],
          };
          progressRef.current = nextState;
          setProgress(nextState);
        }
        void gameApiClient
          .getWallet()
          .then((wRes) => {
            if (wRes.data) {
              setServerWalletSnapshot({
                coinBalance: wRes.data.coinBalance,
                totalXp: wRes.data.totalXp,
                level: wRes.data.level,
                currentStreak: wRes.data.currentStreak,
              });
            }
          })
          .catch(() => undefined);
        showToast(
          `نتیجه ${localResult.modeLabelFa} در سرور ثبت شد (${formatNumber(localResult.accuracyPercent, prev.numeralLocale)}٪ دقت · +${formatNumber(
            localResult.rewardCoins,
            prev.numeralLocale
          )} سولی‌کوین · +${formatNumber(localResult.rewardXp, prev.numeralLocale)} XP).`
        );
        return;
      }

      const publishedNow = getPublishedProducts(contentStore.products);
      const publishedIdsNow = new Set(publishedNow.map((p) => p.id));
      const eligibleNow = getGameEligibleQuestions(contentStore.questions, publishedIdsNow);
      const userId = baseDataset.profile.id;

      if (prev.gameHistory.some((g) => g.id === localResult.id)) {
        return;
      }

      const { nextLearningProfile } = applyGameSessionToLearningProfile({
        progress: prev,
        result: localResult,
        products: publishedNow,
      });
      const intermediate: UserProgressState = {
        ...prev,
        gameHistory: [localResult, ...prev.gameHistory],
        learningProfile: nextLearningProfile,
      };
      const knowledgeNow = computeProductKnowledgeProfiles({
        products: publishedNow,
        reviewedProductIds: intermediate.reviewedProductIds,
        gameHistory: intermediate.gameHistory,
        learningProfile: nextLearningProfile,
      });
      const pathsNow = activeLearningPaths.filter((p) => p.contentStatus === 'Published').map((path) =>
        computeLearningPathProgress({
          path,
          products: publishedNow,
          questions: eligibleNow,
          productKnowledge: knowledgeNow,
          gameHistory: intermediate.gameHistory,
        })
      );
      const evalOut = evaluateAndApplyGamification({
        userId,
        progress: intermediate,
        config: contentStore.gamificationConfig,
        products: publishedNow,
        productKnowledge: knowledgeNow,
        pathProgressList: pathsNow,
        trigger: { kind: 'game_session', result: localResult },
        todayIso: today,
      });

      const gameAddedScore = localResult.correctCount * 20;
      const nextState: UserProgressState = {
        ...intermediate,
        earnedBonusCoins: intermediate.earnedBonusCoins + evalOut.coinsAwarded,
        earnedBonusXp: intermediate.earnedBonusXp + evalOut.xpAwarded,
        gamification: evalOut.nextGamification,
        competitions: {
          ...intermediate.competitions,
          leagueWeeklyBonusScore: intermediate.competitions.leagueWeeklyBonusScore + gameAddedScore,
          league: {
            ...intermediate.competitions.league,
            members: intermediate.competitions.league.members.map((m) =>
              m.isCurrentUser ? { ...m, weeklyScore: m.weeklyScore + gameAddedScore } : m
            ),
          },
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);

      setContentStore((prevStore) => ({
        ...prevStore,
        competitionStore: applyVerifiedActivityToStore({
          store: prevStore.competitionStore,
          userId,
          userName: baseDataset.profile.fullName,
          userAvatar: baseDataset.profile.avatarUrl,
          userDepartment: baseDataset.profile.departmentLabel,
          activeTeamId: nextState.competitions.activeTeamId,
          addedScore: gameAddedScore,
          correctCount: localResult.correctCount,
          answeredCount: localResult.totalQuestions,
          categoryIds: Array.from(new Set(localResult.answers.map((a) => a.categoryId))),
        }),
      }));

      if (evalOut.newlyUnlockedBadges.length > 0) {
        setNewlyUnlockedBadges(evalOut.newlyUnlockedBadges);
      }
      showToast(
        `نتیجه ${localResult.modeLabelFa} ذخیره شد (${formatNumber(localResult.accuracyPercent, prev.numeralLocale)}٪ دقت · +${formatNumber(
          evalOut.coinsAwarded,
          prev.numeralLocale
        )} سولی‌کوین · +${formatNumber(evalOut.xpAwarded, prev.numeralLocale)} XP${
          evalOut.completedMissionTitles.length > 0
            ? ` · ${formatNumber(evalOut.completedMissionTitles.length, prev.numeralLocale)} مأموریت تکمیل شد`
            : ''
        }).`
      );
    },
    [
      activeLearningPaths,
      baseDataset.profile.id,
      contentStore.gamificationConfig,
      contentStore.products,
      contentStore.questions,
      effectiveAppMode,
      showToast,
    ]
  );

  const handleCompleteDailyChallengeSession = useCallback(
    (result: GameSessionResult) => {
      const today = getLocalIsoDate();
      const localResult: GameSessionResult = { ...result, isoDate: today };
      const dailyKey = localResult.dailyChallengeKey ?? getTodayDailyChallengeKey();
      const prev = progressRef.current;

      if (prev.completedDailyChallengeIds.includes(dailyKey)) {
        return;
      }

      if (effectiveAppMode === 'production') {
        const nextState: UserProgressState = {
          ...prev,
          completedDailyChallengeIds: [...prev.completedDailyChallengeIds, dailyKey],
          gameHistory: prev.gameHistory.some((g) => g.id === localResult.id)
            ? prev.gameHistory
            : [localResult, ...prev.gameHistory],
        };
        progressRef.current = nextState;
        setProgress(nextState);
        void gameApiClient
          .getWallet()
          .then((wRes) => {
            if (wRes.data) {
              setServerWalletSnapshot({
                coinBalance: wRes.data.coinBalance,
                totalXp: wRes.data.totalXp,
                level: wRes.data.level,
                currentStreak: wRes.data.currentStreak,
              });
            }
          })
          .catch(() => undefined);
        showToast(
          localResult.correctCount > 0
            ? `پاسخ صحیح چالش روزانه در سرور ثبت شد (+${formatNumber(
                localResult.rewardCoins,
                prev.numeralLocale
              )} سولی‌کوین · +${formatNumber(localResult.rewardXp, prev.numeralLocale)} XP).`
            : 'چالش روزانه امروز در سرور ثبت شد.'
        );
        return;
      }

      const publishedNow = getPublishedProducts(contentStore.products);
      const publishedIdsNow = new Set(publishedNow.map((p) => p.id));
      const eligibleNow = getGameEligibleQuestions(contentStore.questions, publishedIdsNow);
      const userId = baseDataset.profile.id;

      const { nextLearningProfile } = applyGameSessionToLearningProfile({
        progress: prev,
        result: localResult,
        products: publishedNow,
      });
      const intermediate: UserProgressState = {
        ...prev,
        completedDailyChallengeIds: [...prev.completedDailyChallengeIds, dailyKey],
        gameHistory: [localResult, ...prev.gameHistory],
        learningProfile: nextLearningProfile,
      };
      const knowledgeNow = computeProductKnowledgeProfiles({
        products: publishedNow,
        reviewedProductIds: intermediate.reviewedProductIds,
        gameHistory: intermediate.gameHistory,
        learningProfile: nextLearningProfile,
      });
      const pathsNow = activeLearningPaths.filter((p) => p.contentStatus === 'Published').map((path) =>
        computeLearningPathProgress({
          path,
          products: publishedNow,
          questions: eligibleNow,
          productKnowledge: knowledgeNow,
          gameHistory: intermediate.gameHistory,
        })
      );
      const evalOut = evaluateAndApplyGamification({
        userId,
        progress: intermediate,
        config: contentStore.gamificationConfig,
        products: publishedNow,
        productKnowledge: knowledgeNow,
        pathProgressList: pathsNow,
        trigger: { kind: 'daily_challenge', result: localResult, dailyKey },
        todayIso: today,
      });

      const dailyAddedScore = localResult.correctCount > 0 ? 40 : 10;
      const nextState: UserProgressState = {
        ...intermediate,
        earnedBonusCoins: intermediate.earnedBonusCoins + evalOut.coinsAwarded,
        earnedBonusXp: intermediate.earnedBonusXp + evalOut.xpAwarded,
        gamification: evalOut.nextGamification,
        competitions: {
          ...intermediate.competitions,
          leagueWeeklyBonusScore: intermediate.competitions.leagueWeeklyBonusScore + dailyAddedScore,
          league: {
            ...intermediate.competitions.league,
            members: intermediate.competitions.league.members.map((m) =>
              m.isCurrentUser ? { ...m, weeklyScore: m.weeklyScore + dailyAddedScore } : m
            ),
          },
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);

      setContentStore((prevStore) => ({
        ...prevStore,
        competitionStore: applyVerifiedActivityToStore({
          store: prevStore.competitionStore,
          userId,
          userName: baseDataset.profile.fullName,
          userAvatar: baseDataset.profile.avatarUrl,
          userDepartment: baseDataset.profile.departmentLabel,
          activeTeamId: nextState.competitions.activeTeamId,
          addedScore: dailyAddedScore,
          correctCount: localResult.correctCount,
          answeredCount: localResult.totalQuestions,
          categoryIds: Array.from(new Set(localResult.answers.map((a) => a.categoryId))),
        }),
      }));

      if (evalOut.newlyUnlockedBadges.length > 0) {
        setNewlyUnlockedBadges(evalOut.newlyUnlockedBadges);
      }
      showToast(
        localResult.correctCount > 0
          ? `پاسخ صحیح چالش روزانه ثبت شد (+${formatNumber(
              evalOut.coinsAwarded,
              prev.numeralLocale
            )} سولی‌کوین · +${formatNumber(evalOut.xpAwarded, prev.numeralLocale)} XP).`
          : 'چالش روزانه امروز ثبت شد و در صف مرور هوشمند قرار گرفت.'
      );
    },
    [
      activeLearningPaths,
      baseDataset.profile.id,
      contentStore.gamificationConfig,
      contentStore.products,
      contentStore.questions,
      effectiveAppMode,
      showToast,
    ]
  );

  const handleRedeemReward = useCallback(
    (reward: RewardCatalogItem) => {
      if (effectiveAppMode === 'production') {
        void (async () => {
          try {
            await gameApiClient.redeemReward(reward.id);
            const walletRes = await gameApiClient.getWallet().catch(() => null);
            if (walletRes) {
              setServerWalletSnapshot({
                coinBalance: walletRes.data.coinBalance,
                totalXp: walletRes.data.totalXp,
                level: walletRes.data.level,
                currentStreak: walletRes.data.currentStreak,
              });
            }
            showToast(`درخواست دریافت جایزه «${reward.nameFa}» پس از تأیید سرور ثبت شد.`);
          } catch (err) {
            showToast(
              err instanceof ApiClientError
                ? err.message
                : 'ثبت درخواست جایزه در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }
      const prev = progressRef.current;
      const res = redeemCatalogReward({
        userId: baseDataset.profile.id,
        state: prev.gamification,
        reward,
        isoDate: getLocalIsoDate(),
      });
      if (res.success) {
        const nextState: UserProgressState = {
          ...prev,
          gamification: res.nextState,
        };
        progressRef.current = nextState;
        setProgress(nextState);
        showToast(`پاداش نمایشی «${reward.nameFa}» دریافت و در دفترکل ثبت شد.`);
      } else if (res.error) {
        showToast(res.error, 'error');
      }
    },
    [baseDataset.profile.id, showToast]
  );

  const handleEquipFrame = useCallback(
    (rewardId: string | null) => {
      setProgress((prev) => {
        const nextState: UserProgressState = {
          ...prev,
          gamification: {
            ...prev.gamification,
            equippedProfileFrameRewardId: rewardId,
          },
        };
        progressRef.current = nextState;
        return nextState;
      });
      showToast(rewardId ? 'قاب پروفایل نمایشی فعال شد.' : 'قاب پروفایل نمایشی برداشته شد.');
    },
    [showToast]
  );

  const handleUpdateGamificationConfig = useCallback(
    (nextConfig: GamificationConfig, logNote: string) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        showToast(
          'در حالت عملیاتی، قوانین امتیازدهی فقط به‌صورت نسخه‌بندی‌شده روی سرور ثبت می‌شوند.',
          'warning'
        );
        return;
      }
      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد اجازه تغییر تنظیمات گیمیفیکیشن را دارد.', 'error');
        return;
      }
      setContentStore((prev) => ({
        ...prev,
        gamificationConfig: nextConfig,
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'gamification',
            entityId: 'gamification-config',
            entityTitle: 'قوانین گیمیفیکیشن و پاداش',
            action: 'updated',
            note: logNote,
          }),
          ...prev.activityLog,
        ],
      }));
    },
    [contentStore.activeRole, showToast]
  );

  const handleManualCoinAdjustment = useCallback(
    (params: { direction: TransactionDirection; amount: number; reason: string }) => {
      if (FRONTEND_ENV.dataSource === 'api') {
        const signedAmount =
          params.direction === 'debit' ? -Math.abs(params.amount) : Math.abs(params.amount);
        void (async () => {
          try {
            await bargonjApiClient.post(
              '/gamification/wallet/adjustments',
              {
                targetUserId: baseDataset.profile.id,
                amount: signedAmount,
                reason: params.reason,
              },
              { idempotencyKey: createIdempotencyKey('wallet-adj') }
            );
            showToast('تراکنش اصلاحی با موفقیت در دفترکل سرور ثبت شد.');
          } catch (err) {
            showToast(
              err instanceof ApiClientError
                ? err.message
                : 'ثبت تراکنش اصلاحی در سرور ناموفق بود.',
              'error'
            );
          }
        })();
        return;
      }
      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد مجاز به ثبت اصلاحیه سولی‌کوین است.', 'error');
        return;
      }
      const refId = `admin-adj:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`;
      const prev = progressRef.current;
      const res = appendLedgerTransaction(prev.gamification, {
        userId: baseDataset.profile.id,
        type: 'adjustment',
        direction: params.direction,
        amount: params.amount,
        description: `اصلاحیه دستی مدیریت: ${params.reason}`,
        relatedActivity: 'پنل مدیریت گیمیفیکیشن',
        referenceId: refId,
        isoDate: getLocalIsoDate(),
        isDemoRecord: true,
      });
      if (res.added) {
        const nextState: UserProgressState = {
          ...prev,
          gamification: res.nextState,
        };
        progressRef.current = nextState;
        setProgress(nextState);
        setContentStore((prevStore) => ({
          ...prevStore,
          activityLog: [
            createActivityEntry({
              role: prevStore.activeRole,
              entityType: 'gamification',
              entityId: refId,
              entityTitle: `${params.direction === 'credit' ? '+' : '−'}${params.amount} سولی‌کوین`,
              action: 'adjusted',
              note: params.reason,
            }),
            ...prevStore.activityLog,
          ],
        }));
        showToast('تراکنش اصلاحیه در دفترکل سولی‌کوین و گزارش فعالیت‌ها ثبت شد.');
      }
    },
    [baseDataset.profile.id, contentStore.activeRole, showToast]
  );

  const handleMarkNotificationRead = useCallback((notificationId: string) => {
    if (effectiveAppMode === 'production') {
      void socialAnalyticsClient
        .markNotificationRead(notificationId)
        .then(() => {
          setProgress((prev) =>
            prev.learningProfile.readNotificationIds.includes(notificationId)
              ? prev
              : {
                  ...prev,
                  learningProfile: {
                    ...prev.learningProfile,
                    readNotificationIds: [...prev.learningProfile.readNotificationIds, notificationId],
                  },
                }
          );
        })
        .catch(() => {
          showToast('ثبت وضعیت خوانده‌شدن اعلان در سرور ناموفق بود.', 'error');
        });
      return;
    }
    setProgress((prev) => {
      if (prev.learningProfile.readNotificationIds.includes(notificationId)) return prev;
      return {
        ...prev,
        learningProfile: {
          ...prev.learningProfile,
          readNotificationIds: [...prev.learningProfile.readNotificationIds, notificationId],
        },
      };
    });
  }, [effectiveAppMode, showToast]);

  const handleToggleGameReminder = useCallback((gameId: string) => {
    setProgress((prev) => {
      const exists = prev.savedGameReminderIds.includes(gameId);
      return {
        ...prev,
        savedGameReminderIds: exists
          ? prev.savedGameReminderIds.filter((id) => id !== gameId)
          : [...prev.savedGameReminderIds, gameId],
      };
    });
  }, []);

  const handleToggleCampaignInterest = useCallback((campaignId: string) => {
    setProgress((prev) => {
      const exists = prev.interestedCampaignIds.includes(campaignId);
      return {
        ...prev,
        interestedCampaignIds: exists
          ? prev.interestedCampaignIds.filter((id) => id !== campaignId)
          : [...prev.interestedCampaignIds, campaignId],
      };
    });
  }, []);

  const handleToggleNumeralLocale = useCallback((locale: NumeralLocale) => {
    setProgress((prev) => ({ ...prev, numeralLocale: locale }));
  }, []);

  const handleResetDemoProgress = useCallback(() => {
    const fresh = bargonjRepository.resetUserProgress();
    setProgress(fresh);
    showToast('پیشرفت نمایشی به حالت اولیه بازنشانی شد.');
  }, [showToast]);

  const handleResetProductFilters = useCallback(() => {
    setProductQuery('');
    setSelectedCategory('all');
    setSelectedStatus('all');
    setIsNewOnly(false);
    setSortMode('default');
  }, []);

  // ---------- Phase 3 Admin / CMS Handlers (extracted to standalone hook) ----------
  const {
    handleChangeRole,
    handleSaveProduct,
    handleProductStatus,
    handleSaveQuestion,
    handleQuestionStatus,
    handleDuplicateQuestion,
    handleSaveLearning,
    handleLearningStatus,
    handleUpdateCategory,
    handleToggleSourceRequirement,
    handleResetCmsData,
  } = useCmsDomainActions({
    baseDataset,
    contentStore,
    setContentStore,
    showToast,
  });

  // ---------- Phase 7 Competitions, Duels, Leagues, Teams & Campaigns Handlers ----------

  const handleJoinCompetition = useCallback(
    (comp: CompetitionRecord) => {
      if (effectiveAppMode === 'production') {
        void socialAnalyticsClient
          .joinCompetition(comp.id)
          .then(() => {
            setProgress((prev) =>
              prev.competitions.joinedCompetitionIds.includes(comp.id)
                ? prev
                : {
                    ...prev,
                    competitions: {
                      ...prev.competitions,
                      joinedCompetitionIds: [...prev.competitions.joinedCompetitionIds, comp.id],
                    },
                  }
            );
            showToast(`عضویت شما در «${comp.titleFa}» در سرور ثبت شد.`);
          })
          .catch((err) => {
            showToast(
              err instanceof ApiClientError ? err.message : 'ثبت عضویت در رقابت ناموفق بود.',
              'error'
            );
          });
        return;
      }
      const userId = baseDataset.profile.id;
      const prev = progressRef.current;
      if (prev.competitions.joinedCompetitionIds.includes(comp.id)) {
        showToast('شما پیش‌تر در این رقابت عضو شده‌اید.', 'warning');
        return;
      }
      const nextState: UserProgressState = {
        ...prev,
        competitions: {
          ...prev.competitions,
          joinedCompetitionIds: [...prev.competitions.joinedCompetitionIds, comp.id],
          notifications: [
            createCompetitionNotification({
              type: 'competition_soon',
              title: `عضویت در «${comp.titleFa}» ثبت شد`,
              message: `امتیاز فعالیت‌های معتبر شما در بازه ${comp.timeframeLabel} در جدول این رقابت محاسبه می‌شود.`,
              targetTab: 'competitions',
              targetId: comp.id,
            }),
            ...prev.competitions.notifications,
          ],
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      setContentStore((prevStore) => ({
        ...prevStore,
        competitionStore: {
          ...prevStore.competitionStore,
          competitions: prevStore.competitionStore.competitions.map((c) =>
            c.id === comp.id && !c.joinedUserIds.includes(userId)
              ? {
                  ...c,
                  joinedUserIds: [...c.joinedUserIds, userId],
                  participants: c.participants.some((p) => p.userId === userId)
                    ? c.participants
                    : [
                        ...c.participants,
                        {
                          userId,
                          name: baseDataset.profile.fullName,
                          avatarUrl: baseDataset.profile.avatarUrl,
                          departmentLabel: baseDataset.profile.departmentLabel,
                          teamId: nextState.competitions.activeTeamId ?? undefined,
                          score: 0,
                          correctCount: 0,
                          answeredCount: 0,
                          accuracyPercent: 0,
                          completedActivities: 0,
                          isSimulated: false,
                        },
                      ],
                }
              : c
          ),
        },
      }));
      showToast(`عضویت شما در «${comp.titleFa}» با موفقیت ثبت شد.`);
    },
    [baseDataset.profile, showToast]
  );

  const handleClaimCompetitionReward = useCallback(
    (comp: CompetitionRecord) => {
      if (comp.status !== 'completed') {
        showToast('پاداش رقابت فقط پس از اتمام آن قابل دریافت است.', 'warning');
        return;
      }
      const prev = progressRef.current;
      const res = grantCompetitionRewardOnce({
        userId: baseDataset.profile.id,
        gamification: prev.gamification,
        competitionsState: prev.competitions,
        rewardKey: `comp-reward:${comp.id}`,
        coins: comp.reward.soliCoins,
        xp: comp.reward.xp,
        description: `پاداش پایان رقابت: ${comp.titleFa}`,
        relatedActivity: 'مرکز رقابت‌های بارگُنج',
        certificate: comp.reward.certificateTitle
          ? { titleFa: comp.reward.certificateTitle, sourceTitleFa: comp.titleFa }
          : undefined,
      });
      if (!res.granted) {
        showToast('پاداش این رقابت پیش‌تر دریافت و ثبت شده است.', 'warning');
        return;
      }
      const nextState: UserProgressState = {
        ...prev,
        earnedBonusCoins: prev.earnedBonusCoins + comp.reward.soliCoins,
        earnedBonusXp: prev.earnedBonusXp + comp.reward.xp,
        gamification: res.nextGamification,
        competitions: {
          ...res.nextCompetitionsState,
          notifications: [
            createCompetitionNotification({
              type: 'competition_reward',
              title: `پاداش «${comp.titleFa}» واریز شد`,
              message: `+${formatNumber(comp.reward.soliCoins, prev.numeralLocale)} سولی‌کوین و +${formatNumber(comp.reward.xp, prev.numeralLocale)} XP در دفترکل ثبت شد.`,
              targetTab: 'competitions',
              targetId: comp.id,
            }),
            ...res.nextCompetitionsState.notifications,
          ],
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      showToast(`پاداش رقابت «${comp.titleFa}» در کیف پول سولی‌کوین ثبت شد.`);
    },
    [baseDataset.profile.id, showToast]
  );

  const handleCreateDuel = useCallback(
    (params: {
      opponent: DemoColleagueProfile;
      categoryId: ProductCategoryId | 'all';
      productId: string | 'all';
      questionCount: 3 | 5 | 7;
    }) => {
      if (effectiveAppMode === 'production') {
        void socialAnalyticsClient
          .createDuel({
            opponentId: params.opponent.id,
            questionCount: params.questionCount,
          })
          .then(() => {
            showToast('درخواست دوئل واقعی در سرور ثبت شد و برای همکار ارسال گردید.');
            void hydrateFromBackendApi();
          })
          .catch((err) => {
            showToast(
              err instanceof ApiClientError ? err.message : 'ایجاد دوئل در سرور ناموفق بود.',
              'error'
            );
          });
        return;
      }
      const publishedIdsNow = new Set(getPublishedProducts(contentStore.products).map((p) => p.id));
      const eligible = getGameEligibleQuestions(contentStore.questions, publishedIdsNow);
      const selected = selectDuelQuestions({
        allQuestions: eligible,
        categoryId: params.categoryId,
        productId: params.productId,
        requestedCount: params.questionCount,
      });
      if (selected.length === 0) {
        showToast('سؤال منتشرشده‌ای برای این فیلتر یافت نشد.', 'error');
        return;
      }
      const newDuel = createDuelRecord({
        challenger: {
          id: baseDataset.profile.id,
          name: baseDataset.profile.fullName,
          roleTitle: baseDataset.profile.roleTitle,
          avatarUrl: baseDataset.profile.avatarUrl,
          departmentLabel: baseDataset.profile.departmentLabel,
          isSimulated: false,
        },
        opponent: {
          id: params.opponent.id,
          name: params.opponent.fullName,
          roleTitle: params.opponent.roleTitle,
          avatarUrl: params.opponent.avatarUrl,
          departmentLabel: params.opponent.departmentLabel,
          isSimulated: true,
        },
        categoryId: params.categoryId,
        productId: params.productId,
        questionIds: selected.map((q) => q.id),
      });
      const prev = progressRef.current;
      const nextState: UserProgressState = {
        ...prev,
        competitions: {
          ...prev.competitions,
          duels: [newDuel, ...prev.competitions.duels],
          notifications: [
            createCompetitionNotification({
              type: 'duel_accepted',
              title: `دوئل با ${params.opponent.fullName} آماده است`,
              message: `${formatNumber(selected.length, prev.numeralLocale)} سؤال تأییدشده با زمان یکسان برای هر دو طرف آماده شد.`,
              targetTab: 'duels',
              targetId: newDuel.id,
            }),
            ...prev.competitions.notifications,
          ],
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      setActiveDuel(newDuel);
    },
    [baseDataset.profile, contentStore.products, contentStore.questions, showToast]
  );

  const handleAcceptDuel = useCallback(
    (duel: DuelRecord) => {
      const prev = progressRef.current;
      const accepted: DuelRecord = { ...duel, status: 'accepted' };
      const nextState: UserProgressState = {
        ...prev,
        competitions: {
          ...prev.competitions,
          duels: prev.competitions.duels.map((d) => (d.id === duel.id ? accepted : d)),
          notifications: [
            createCompetitionNotification({
              type: 'duel_accepted',
              title: 'دعوت دوئل پذیرفته شد',
              message: `رقابت با ${duel.challenger.name} با سؤالات یکسان آغاز شد.`,
              targetTab: 'duels',
              targetId: duel.id,
            }),
            ...prev.competitions.notifications,
          ],
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      setActiveDuel(accepted);
    },
    []
  );

  const handleRejectDuel = useCallback(
    (duelId: string) => {
      const prev = progressRef.current;
      const nextState: UserProgressState = {
        ...prev,
        competitions: {
          ...prev.competitions,
          duels: prev.competitions.duels.map((d) =>
            d.id === duelId ? { ...d, status: 'rejected' } : d
          ),
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      showToast('دعوت دوئل رد شد.', 'warning');
    },
    [showToast]
  );

  const handleCompleteDuel = useCallback(
    (duel: DuelRecord, userAnswers: DuelAnswerSummary[]) => {
      const prev = progressRef.current;
      const userId = baseDataset.profile.id;
      const opponentId = duel.challenger.id === userId ? duel.opponent.id : duel.challenger.id;
      const opponentColleague = contentStore.competitionStore.colleagues.find(
        (c) => c.id === opponentId
      );
      const finalized = finalizeDuelOutcome({
        duel,
        currentUserId: userId,
        userAnswers,
        opponentAccuracyHint: opponentColleague?.accuracyPercent ?? 70,
      });

      const isWin = finalized.winnerId === userId;
      const isDraw = finalized.winnerId === 'draw';
      const rewardCoins = isWin ? duel.rewardCoins : isDraw ? Math.round(duel.rewardCoins * 0.5) : 10;
      const rewardXp = isWin ? duel.rewardXp : isDraw ? Math.round(duel.rewardXp * 0.6) : 20;
      const leagueBonus = isWin ? 90 : isDraw ? 45 : 15;

      const rewardRes = grantCompetitionRewardOnce({
        userId,
        gamification: prev.gamification,
        competitionsState: {
          ...prev.competitions,
          duels: prev.competitions.duels.map((d) => (d.id === duel.id ? finalized : d)),
          duelWins: prev.competitions.duelWins + (isWin ? 1 : 0),
          duelDraws: prev.competitions.duelDraws + (isDraw ? 1 : 0),
          duelLosses: prev.competitions.duelLosses + (!isWin && !isDraw ? 1 : 0),
          leagueWeeklyBonusScore: prev.competitions.leagueWeeklyBonusScore + leagueBonus,
          league: {
            ...prev.competitions.league,
            members: prev.competitions.league.members.map((m) =>
              m.isCurrentUser ? { ...m, weeklyScore: m.weeklyScore + leagueBonus } : m
            ),
          },
        },
        rewardKey: `duel-reward:${duel.id}`,
        coins: rewardCoins,
        xp: rewardXp,
        description: isWin
          ? `پیروزی در دوئل یک‌به‌یک (${finalized.challengerScore} به ${finalized.opponentScore})`
          : isDraw
            ? `تساوی در دوئل یک‌به‌یک (${finalized.challengerScore} برابر)`
            : 'پاداش مشارکت در دوئل یک‌به‌یک',
        relatedActivity: 'دوئل‌های بارگُنج',
      });

      const nextState: UserProgressState = {
        ...prev,
        earnedBonusCoins: prev.earnedBonusCoins + (rewardRes.granted ? rewardCoins : 0),
        earnedBonusXp: prev.earnedBonusXp + (rewardRes.granted ? rewardXp : 0),
        gamification: rewardRes.nextGamification,
        competitions: {
          ...rewardRes.nextCompetitionsState,
          notifications: [
            createCompetitionNotification({
              type: 'competition_result',
              title: isWin ? 'پیروزی در دوئل!' : isDraw ? 'نتیجه دوئل: مساوی' : 'دوئل پایان یافت',
              message: `${finalized.resultNote ?? ''} (+${formatNumber(rewardCoins, prev.numeralLocale)} سولی‌کوین)`,
              targetTab: 'duels',
              targetId: duel.id,
            }),
            ...rewardRes.nextCompetitionsState.notifications,
          ],
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      setActiveDuel(finalized);

      setContentStore((prevStore) => ({
        ...prevStore,
        competitionStore: applyVerifiedActivityToStore({
          store: prevStore.competitionStore,
          userId,
          userName: baseDataset.profile.fullName,
          userAvatar: baseDataset.profile.avatarUrl,
          userDepartment: baseDataset.profile.departmentLabel,
          activeTeamId: nextState.competitions.activeTeamId,
          addedScore: leagueBonus,
          correctCount: finalized.challengerCorrect,
          answeredCount: userAnswers.length,
          categoryIds:
            duel.categoryId === 'all'
              ? []
              : [duel.categoryId],
        }),
      }));

      showToast(
        isWin
          ? `تبریک! برنده دوئل شدید (+${formatNumber(rewardCoins, prev.numeralLocale)} سولی‌کوین).`
          : isDraw
            ? 'دوئل با نتیجه مساوی پایان یافت.'
            : 'نتیجه دوئل ثبت شد.'
      );
      return finalized;
    },
    [baseDataset.profile, contentStore.competitionStore.colleagues, showToast]
  );

  const handleFinishLeagueSeason = useCallback(() => {
    const prev = progressRef.current;
    const { nextLeague, result } = resolveLeagueOutcome({
      league: prev.competitions.league,
      leagueConfig: contentStore.competitionStore.leagueConfig,
      currentUserId: baseDataset.profile.id,
    });
    const nextTierMeta = getLeagueTierMeta(
      contentStore.competitionStore.leagueConfig,
      result.nextTier
    );
    const rewardRes = grantCompetitionRewardOnce({
      userId: baseDataset.profile.id,
      gamification: prev.gamification,
      competitionsState: {
        ...prev.competitions,
        league: nextLeague,
      },
      rewardKey: `league-season:${result.seasonNumber}`,
      coins: result.rewardCoins,
      xp: result.rewardXp,
      description: `پایان فصل ${formatNumber(result.seasonNumber, prev.numeralLocale)} لیگ هفتگی (${nextTierMeta.nameFa})`,
      relatedActivity: 'لیگ هفتگی بارگُنج',
    });

    const outcomeLabel =
      result.outcome === 'promoted'
        ? `صعود به لیگ ${nextTierMeta.nameFa}!`
        : result.outcome === 'demoted'
          ? `انتقال به لیگ ${nextTierMeta.nameFa}`
          : `حفظ جایگاه در لیگ ${nextTierMeta.nameFa}`;

    const nextState: UserProgressState = {
      ...prev,
      earnedBonusCoins: prev.earnedBonusCoins + (rewardRes.granted ? result.rewardCoins : 0),
      earnedBonusXp: prev.earnedBonusXp + (rewardRes.granted ? result.rewardXp : 0),
      gamification: rewardRes.nextGamification,
      competitions: {
        ...rewardRes.nextCompetitionsState,
        notifications: [
          createCompetitionNotification({
            type: 'league_change',
            title: `پایان فصل ${formatNumber(result.seasonNumber, prev.numeralLocale)}: ${outcomeLabel}`,
            message: `رتبه نهایی ${formatNumber(result.finalRank, prev.numeralLocale)} از ${formatNumber(result.totalInDivision, prev.numeralLocale)}.`,
            targetTab: 'leagues',
          }),
          ...rewardRes.nextCompetitionsState.notifications,
        ],
      },
    };
    progressRef.current = nextState;
    setProgress(nextState);
    showToast(`نتیجه فصل ${formatNumber(result.seasonNumber, prev.numeralLocale)}: ${outcomeLabel}`);
  }, [baseDataset.profile.id, contentStore.competitionStore.leagueConfig, showToast]);

  const handleCreateTeam = useCallback(
    (params: { nameFa: string; description: string; departmentLabel?: string }) => {
      const team = createNewTeam({
        nameFa: params.nameFa,
        description: params.description,
        departmentLabel: params.departmentLabel,
        creator: {
          userId: baseDataset.profile.id,
          name: baseDataset.profile.fullName,
          roleTitle: baseDataset.profile.roleTitle,
          avatarUrl: baseDataset.profile.avatarUrl,
          departmentLabel: params.departmentLabel,
        },
      });
      setContentStore((prevStore) => ({
        ...prevStore,
        competitionStore: {
          ...prevStore.competitionStore,
          teams: [team, ...prevStore.competitionStore.teams],
        },
      }));
      const prev = progressRef.current;
      const nextState: UserProgressState = {
        ...prev,
        competitions: {
          ...prev.competitions,
          activeTeamId: team.id,
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      showToast(`تیم «${team.nameFa}» ساخته شد و کد دعوت ${team.inviteCode} صادر گردید.`);
    },
    [baseDataset.profile, showToast]
  );

  const handleJoinTeam = useCallback(
    (teamId: string) => {
      if (effectiveAppMode === 'production') {
        void socialAnalyticsClient
          .joinTeam(teamId)
          .then(() => {
            setProgress((prev) => ({
              ...prev,
              competitions: { ...prev.competitions, activeTeamId: teamId },
            }));
            showToast('عضویت شما در تیم در سرور ثبت شد.');
          })
          .catch((err) => {
            showToast(
              err instanceof ApiClientError ? err.message : 'عضویت در تیم در سرور ناموفق بود.',
              'error'
            );
          });
        return;
      }
      const userId = baseDataset.profile.id;
      setContentStore((prevStore) => ({
        ...prevStore,
        competitionStore: {
          ...prevStore.competitionStore,
          teams: prevStore.competitionStore.teams.map((t) =>
            t.id === teamId
              ? addMemberToTeam(t, {
                  userId,
                  name: baseDataset.profile.fullName,
                  roleTitle: baseDataset.profile.roleTitle,
                  avatarUrl: baseDataset.profile.avatarUrl,
                  departmentLabel: baseDataset.profile.departmentLabel,
                })
              : t
          ),
        },
      }));
      const prev = progressRef.current;
      const nextState: UserProgressState = {
        ...prev,
        competitions: {
          ...prev.competitions,
          activeTeamId: teamId,
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      showToast('عضویت شما در تیم با موفقیت ثبت شد.');
    },
    [baseDataset.profile, effectiveAppMode, showToast]
  );

  const handleJoinCampaign = useCallback(
    (campaign: CampaignRecord) => {
      const userId = baseDataset.profile.id;
      const prev = progressRef.current;
      if (prev.competitions.joinedCampaignIds.includes(campaign.id)) return;
      const nextState: UserProgressState = {
        ...prev,
        competitions: {
          ...prev.competitions,
          joinedCampaignIds: [...prev.competitions.joinedCampaignIds, campaign.id],
          notifications: [
            createCompetitionNotification({
              type: 'campaign_started',
              title: `پیوستن به کمپین «${campaign.titleFa}»`,
              message: 'پیشرفت شما فقط بر اساس فعالیت‌های واقعی تکمیل‌شده ثبت می‌شود.',
              targetTab: 'campaigns',
              targetId: campaign.id,
            }),
            ...prev.competitions.notifications,
          ],
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      setContentStore((prevStore) => ({
        ...prevStore,
        competitionStore: {
          ...prevStore.competitionStore,
          campaigns: prevStore.competitionStore.campaigns.map((c) =>
            c.id === campaign.id && !c.joinedUserIds.includes(userId)
              ? { ...c, joinedUserIds: [...c.joinedUserIds, userId] }
              : c
          ),
        },
      }));
      showToast(`عضویت شما در کمپین «${campaign.titleFa}» ثبت شد.`);
    },
    [baseDataset.profile.id, showToast]
  );

  const handleClaimCampaignReward = useCallback(
    (campaign: CampaignRecord) => {
      const prev = progressRef.current;
      const res = grantCompetitionRewardOnce({
        userId: baseDataset.profile.id,
        gamification: prev.gamification,
        competitionsState: prev.competitions,
        rewardKey: `campaign-reward:${campaign.id}`,
        coins: campaign.reward.soliCoins,
        xp: campaign.reward.xp,
        description: `پاداش تکمیل کمپین: ${campaign.titleFa}`,
        relatedActivity: 'کمپین‌های سازمانی بارگُنج',
        certificate: campaign.reward.certificateTitle
          ? { titleFa: campaign.reward.certificateTitle, sourceTitleFa: campaign.titleFa }
          : undefined,
      });
      if (!res.granted) {
        showToast('پاداش این کمپین پیش‌تر دریافت شده است.', 'warning');
        return;
      }
      const nextState: UserProgressState = {
        ...prev,
        earnedBonusCoins: prev.earnedBonusCoins + campaign.reward.soliCoins,
        earnedBonusXp: prev.earnedBonusXp + campaign.reward.xp,
        gamification: res.nextGamification,
        competitions: {
          ...res.nextCompetitionsState,
          notifications: [
            createCompetitionNotification({
              type: 'competition_reward',
              title: `پاداش و گواهی «${campaign.titleFa}» صادر شد`,
              message: `+${formatNumber(campaign.reward.soliCoins, prev.numeralLocale)} سولی‌کوین و +${formatNumber(campaign.reward.xp, prev.numeralLocale)} XP ثبت شد.`,
              targetTab: 'campaigns',
              targetId: campaign.id,
            }),
            ...res.nextCompetitionsState.notifications,
          ],
        },
      };
      progressRef.current = nextState;
      setProgress(nextState);
      showToast(`پاداش و گواهی نمایشی «${campaign.titleFa}» در حساب شما ثبت شد.`);
    },
    [baseDataset.profile.id, showToast]
  );

  const handleMarkCompNotificationRead = useCallback((id: string) => {
    setProgress((prev) => ({
      ...prev,
      competitions: {
        ...prev.competitions,
        notifications: prev.competitions.notifications.map((n) =>
          n.id === id ? { ...n, isRead: true } : n
        ),
      },
    }));
  }, []);

  const handleMarkAllCompNotificationsRead = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      competitions: {
        ...prev.competitions,
        notifications: prev.competitions.notifications.map((n) => ({ ...n, isRead: true })),
      },
    }));
  }, []);

  // Admin Competition Handlers
  const handleSaveCompetition = useCallback(
    (comp: Omit<CompetitionRecord, 'id' | 'joinedUserIds' | 'joinedTeamIds' | 'participants'>, existingId?: string) => {
      if (!canEditContent(contentStore.activeRole)) {
        showToast('نقش فعلی اجازه ثبت رقابت را ندارد.', 'error');
        return;
      }
      const newId = existingId ?? generateSlugId('comp');
      setContentStore((prev) => ({
        ...prev,
        competitionStore: {
          ...prev.competitionStore,
          competitions: existingId
            ? prev.competitionStore.competitions.map((c) => (c.id === existingId ? { ...c, ...comp } : c))
            : [
                {
                  ...comp,
                  id: newId,
                  joinedUserIds: [],
                  joinedTeamIds: [],
                  participants: [],
                },
                ...prev.competitionStore.competitions,
              ],
        },
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'competition',
            entityId: newId,
            entityTitle: comp.titleFa,
            action: existingId ? 'updated' : 'created',
            note: 'رقابت جدید در پنل مدیریت رقابت‌ها ثبت شد.',
          }),
          ...prev.activityLog,
        ],
      }));
      showToast(`رقابت «${comp.titleFa}» ذخیره شد.`);
    },
    [contentStore.activeRole, showToast]
  );

  const handleUpdateCompetitionStatus = useCallback(
    (compId: string, nextStatus: CompetitionStatus) => {
      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد اجازه تغییر وضعیت رقابت را دارد.', 'error');
        return;
      }
      const target = contentStore.competitionStore.competitions.find((c) => c.id === compId);
      setContentStore((prev) => ({
        ...prev,
        competitionStore: {
          ...prev.competitionStore,
          competitions: prev.competitionStore.competitions.map((c) =>
            c.id === compId ? { ...c, status: nextStatus } : c
          ),
        },
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'competition',
            entityId: compId,
            entityTitle: target?.titleFa ?? compId,
            action: nextStatus === 'active' ? 'published' : 'updated',
            note: `وضعیت رقابت به «${nextStatus}» تغییر یافت.`,
          }),
          ...prev.activityLog,
        ],
      }));
      showToast('وضعیت رقابت به‌روزرسانی شد.');
    },
    [contentStore.activeRole, contentStore.competitionStore.competitions, showToast]
  );

  const handleSaveCampaign = useCallback(
    (
      campaign: Omit<CampaignRecord, 'id' | 'joinedUserIds' | 'baseParticipantsCount' | 'baseCompletedActivitiesCount' | 'baseAverageAccuracy' | 'baseTopPerformers'>,
      existingId?: string
    ) => {
      if (!canEditContent(contentStore.activeRole)) {
        showToast('نقش فعلی اجازه ثبت کمپین را ندارد.', 'error');
        return;
      }
      const newId = existingId ?? generateSlugId('camp');
      setContentStore((prev) => ({
        ...prev,
        competitionStore: {
          ...prev.competitionStore,
          campaigns: existingId
            ? prev.competitionStore.campaigns.map((c) => (c.id === existingId ? { ...c, ...campaign } : c))
            : [
                {
                  ...campaign,
                  id: newId,
                  joinedUserIds: [],
                  baseParticipantsCount: 1,
                  baseCompletedActivitiesCount: 0,
                  baseAverageAccuracy: 0,
                  baseTopPerformers: [],
                },
                ...prev.competitionStore.campaigns,
              ],
        },
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'competition',
            entityId: newId,
            entityTitle: campaign.titleFa,
            action: existingId ? 'updated' : 'created',
            note: 'کمپین سازمانی در پنل مدیریت رقابت‌ها ثبت شد.',
          }),
          ...prev.activityLog,
        ],
      }));
      showToast(`کمپین «${campaign.titleFa}» ذخیره شد.`);
    },
    [contentStore.activeRole, showToast]
  );

  const handleUpdateCampaignStatus = useCallback(
    (campaignId: string, nextStatus: CampaignStatus) => {
      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد اجازه تغییر وضعیت کمپین را دارد.', 'error');
        return;
      }
      const target = contentStore.competitionStore.campaigns.find((c) => c.id === campaignId);
      setContentStore((prev) => ({
        ...prev,
        competitionStore: {
          ...prev.competitionStore,
          campaigns: prev.competitionStore.campaigns.map((c) =>
            c.id === campaignId ? { ...c, status: nextStatus } : c
          ),
        },
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'competition',
            entityId: campaignId,
            entityTitle: target?.titleFa ?? campaignId,
            action: nextStatus === 'active' ? 'published' : 'updated',
            note: `وضعیت کمپین به «${nextStatus}» تغییر یافت.`,
          }),
          ...prev.activityLog,
        ],
      }));
      showToast('وضعیت کمپین به‌روزرسانی شد.');
    },
    [contentStore.activeRole, contentStore.competitionStore.campaigns, showToast]
  );

  const handleRemoveTeam = useCallback(
    (teamId: string) => {
      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد اجازه حذف تیم را دارد.', 'error');
        return;
      }
      const target = contentStore.competitionStore.teams.find((t) => t.id === teamId);
      setContentStore((prev) => ({
        ...prev,
        competitionStore: {
          ...prev.competitionStore,
          teams: prev.competitionStore.teams.filter((t) => t.id !== teamId),
        },
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'competition',
            entityId: teamId,
            entityTitle: target?.nameFa ?? teamId,
            action: 'archived',
            note: 'تیم از فهرست فعال حذف شد.',
          }),
          ...prev.activityLog,
        ],
      }));
      setProgress((prev) =>
        prev.competitions.activeTeamId === teamId
          ? { ...prev, competitions: { ...prev.competitions, activeTeamId: null } }
          : prev
      );
      showToast('تیم با موفقیت حذف شد.');
    },
    [contentStore.activeRole, contentStore.competitionStore.teams, showToast]
  );

  const handleUpdateRankingConfig = useCallback(
    (next: LeaderboardRankingConfig) => {
      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد اجازه تغییر قوانین رتبه‌بندی را دارد.', 'error');
        return;
      }
      setContentStore((prev) => ({
        ...prev,
        competitionStore: { ...prev.competitionStore, rankingConfig: next },
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'competition',
            entityId: 'ranking-rules',
            entityTitle: 'وزن‌دهی جدول امتیازات',
            action: 'updated',
            note: 'قوانین وزن‌دهی رتبه‌بندی چندبُعدی به‌روزرسانی شد.',
          }),
          ...prev.activityLog,
        ],
      }));
      showToast('قوانین رتبه‌بندی ذخیره شد.');
    },
    [contentStore.activeRole, showToast]
  );

  const handleUpdateLeagueConfig = useCallback(
    (next: LeagueConfig) => {
      if (!canManageSettings(contentStore.activeRole)) {
        showToast('فقط مدیر ارشد اجازه تغییر تنظیمات لیگ را دارد.', 'error');
        return;
      }
      setContentStore((prev) => ({
        ...prev,
        competitionStore: { ...prev.competitionStore, leagueConfig: next },
        activityLog: [
          createActivityEntry({
            role: prev.activeRole,
            entityType: 'competition',
            entityId: 'league-rules',
            entityTitle: 'قوانین صعود و سقوط لیگ هفتگی',
            action: 'updated',
            note: `تعداد صعود: ${next.promotionCount} · تعداد سقوط: ${next.demotionCount}`,
          }),
          ...prev.activityLog,
        ],
      }));
      showToast('تنظیمات لیگ هفتگی ذخیره شد.');
    },
    [contentStore.activeRole, showToast]
  );

  // ---------- Employee-visible Derived Datasets (Strict Published Filtering) ----------

  const publishedProducts = useMemo(
    () => getPublishedProducts(contentStore.products),
    [contentStore.products]
  );

  const publishedProductIdSet = useMemo(
    () => new Set(publishedProducts.map((p) => p.id)),
    [publishedProducts]
  );

  const eligibleQuestions = useMemo(
    () => getGameEligibleQuestions(contentStore.questions, publishedProductIdSet),
    [contentStore.questions, publishedProductIdSet]
  );

  const employeeDataset: BargonjDataset = useMemo(
    () => ({
      ...baseDataset,
      categories: contentStore.categories,
      products: publishedProducts,
    }),
    [baseDataset, contentStore.categories, publishedProducts]
  );

  const publishedIdSet = useMemo(
    () => new Set(publishedProducts.map((p) => p.id)),
    [publishedProducts]
  );

  const reviewedPublishedIds = useMemo(
    () => progress.reviewedProductIds.filter((id) => publishedIdSet.has(id)),
    [progress.reviewedProductIds, publishedIdSet]
  );

  // Phase 6 wallet balance strictly derived from auditable transaction ledger
  const walletSummary = useMemo(
    () => computeWalletSummary(progress.gamification.transactions),
    [progress.gamification.transactions]
  );
  const soliCoins = walletSummary.currentBalance;
  const totalXp = useMemo(
    () => computeTotalXpFromLedger(employeeDataset.profile.baseXp, progress.gamification),
    [employeeDataset.profile.baseXp, progress.gamification]
  );
  const gamifiedLevelProgress = useMemo(
    () => calculateGamifiedLevelProgress(totalXp, contentStore.gamificationConfig.levels),
    [totalXp, contentStore.gamificationConfig.levels]
  );
  const levelProgress: LevelProgress = useMemo(
    () => ({
      level: gamifiedLevelProgress.level,
      levelTitle: gamifiedLevelProgress.levelTitle,
      currentLevelXp: gamifiedLevelProgress.currentLevelXp,
      xpForNextLevel: gamifiedLevelProgress.xpForNextLevel,
      remainingXp: gamifiedLevelProgress.remainingXp,
      percent: gamifiedLevelProgress.percent,
    }),
    [gamifiedLevelProgress]
  );
  const streakInfo = useMemo(
    () => computeLearningStreak(progress.gamification.streak.activeLocalDates),
    [progress.gamification.streak.activeLocalDates]
  );
  const equippedFrameClass = useMemo(() => {
    const id = progress.gamification.equippedProfileFrameRewardId;
    if (!id) return undefined;
    return contentStore.gamificationConfig.rewardCatalog.find((r) => r.id === id)?.frameAccentClass;
  }, [contentStore.gamificationConfig.rewardCatalog, progress.gamification.equippedProfileFrameRewardId]);

  const categoryMastery = useMemo(
    () =>
      computeCategoryMastery(
        employeeDataset.categories,
        publishedProducts,
        reviewedPublishedIds
      ),
    [employeeDataset.categories, publishedProducts, reviewedPublishedIds]
  );

  const overallMasteryPercent = useMemo(() => {
    if (publishedProducts.length === 0) return 0;
    return Math.round((reviewedPublishedIds.length / publishedProducts.length) * 100);
  }, [publishedProducts.length, reviewedPublishedIds.length]);

  const recentProducts = useMemo(() => {
    const resolved = progress.recentlyViewedProductIds
      .map((id) => publishedProducts.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    return (resolved.length > 0 ? resolved : publishedProducts).slice(0, 3);
  }, [publishedProducts, progress.recentlyViewedProductIds]);

  const topLeaderboard = useMemo(
    () => buildRankedLeaderboard(employeeDataset, progress, 'all').slice(0, 5),
    [employeeDataset, progress]
  );

  const primaryActiveCampaign =
    employeeDataset.campaigns.find((c) => c.status === 'active') ?? employeeDataset.campaigns[0];

  const todayDailyKey = getTodayDailyChallengeKey();
  const dailyChallengeQuestion = useMemo(
    () => pickDailyChallengeQuestion(eligibleQuestions),
    [eligibleQuestions]
  );

  const isDailyCompleted = progress.completedDailyChallengeIds.includes(todayDailyKey);

  const gameStats = useMemo(
    () =>
      computeGameLearningStats(
        progress.gameHistory,
        contentStore.products,
        contentStore.categories,
        contentStore.questions
      ),
    [progress.gameHistory, contentStore.products, contentStore.categories, contentStore.questions]
  );

  // ---------- Phase 5 Personalized Learning Derived Views ----------
  const productKnowledge = useMemo(
    () =>
      computeProductKnowledgeProfiles({
        products: publishedProducts,
        reviewedProductIds: reviewedPublishedIds,
        gameHistory: progress.gameHistory,
        learningProfile: progress.learningProfile,
      }),
    [publishedProducts, reviewedPublishedIds, progress.gameHistory, progress.learningProfile]
  );

  const reviewQueue = useMemo(
    () =>
      buildSmartReviewQueue({
        questions: eligibleQuestions,
        products: publishedProducts,
        productKnowledge,
        learningProfile: progress.learningProfile,
        numeralLocale: progress.numeralLocale,
      }),
    [eligibleQuestions, publishedProducts, productKnowledge, progress.learningProfile, progress.numeralLocale]
  );

  const categoryKnowledgeMap = useMemo(
    () =>
      computeCategoryKnowledgeMap({
        categories: employeeDataset.categories,
        products: publishedProducts,
        productKnowledge,
      }),
    [employeeDataset.categories, publishedProducts, productKnowledge]
  );

  const publishedLearningMaterials = useMemo(
    () => contentStore.learningMaterials.filter((m) => m.contentStatus === 'Published'),
    [contentStore.learningMaterials]
  );

  const pathProgressList = useMemo(
    () =>
      activeLearningPaths.filter((p) => p.contentStatus === 'Published').map((path) =>
        computeLearningPathProgress({
          path,
          products: publishedProducts,
          questions: eligibleQuestions,
          productKnowledge,
          gameHistory: progress.gameHistory,
        })
      ),
    [activeLearningPaths, publishedProducts, eligibleQuestions, productKnowledge, progress.gameHistory]
  );

  const learningRecommendations = useMemo(
    () =>
      generatePersonalizedRecommendations({
        products: publishedProducts,
        productKnowledge,
        reviewQueue,
        categoryMap: categoryKnowledgeMap,
        pathProgressList,
        numeralLocale: progress.numeralLocale,
      }),
    [publishedProducts, productKnowledge, reviewQueue, categoryKnowledgeMap, pathProgressList, progress.numeralLocale]
  );

  const learningNotifications = useMemo(
    () =>
      generateLearningNotifications({
        products: publishedProducts,
        reviewQueue,
        pathProgressList,
        categoryMap: categoryKnowledgeMap,
        learningProfile: progress.learningProfile,
        numeralLocale: progress.numeralLocale,
      }),
    [publishedProducts, reviewQueue, pathProgressList, categoryKnowledgeMap, progress.learningProfile, progress.numeralLocale]
  );

  const learningSummary = useMemo(
    () =>
      computeOverallLearningSummary({
        products: publishedProducts,
        productKnowledge,
        reviewQueue,
        gameHistory: progress.gameHistory,
        learningProfile: progress.learningProfile,
      }),
    [publishedProducts, productKnowledge, reviewQueue, progress.gameHistory, progress.learningProfile]
  );

  const unreadNotificationsCount = useMemo(
    () =>
      learningNotifications.filter((n) => !n.isRead).length +
      progress.competitions.notifications.filter((n) => !n.isRead).length,
    [learningNotifications, progress.competitions.notifications]
  );

  const currentLeagueTierLabel = useMemo(
    () =>
      getLeagueTierMeta(
        contentStore.competitionStore.leagueConfig,
        progress.competitions.league.currentTier
      ).nameFa,
    [contentStore.competitionStore.leagueConfig, progress.competitions.league.currentTier]
  );

  const handleMarkAllNotificationsRead = useCallback(() => {
    const allIds = learningNotifications.map((n) => n.id);
    setProgress((prev) => ({
      ...prev,
      learningProfile: {
        ...prev.learningProfile,
        readNotificationIds: Array.from(
          new Set([...prev.learningProfile.readNotificationIds, ...allIds])
        ),
      },
    }));
  }, [learningNotifications]);

  // Only published products are reachable in employee Product Detail Page
  const detailProduct = route.productId
    ? publishedProducts.find((p) => p.id === route.productId) ?? null
    : null;

  const detailCmsLearningMaterials = useMemo(
    () =>
      detailProduct
        ? getPublishedLearningMaterials(contentStore.learningMaterials, detailProduct.id)
        : [],
    [contentStore.learningMaterials, detailProduct]
  );

  const pendingReviewCount = useMemo(
    () => computeAdminKpis(contentStore).totalPendingQueue,
    [contentStore]
  );

  const backNavItem = getNavItem(productReturnSection);
  const backLabel =
    productReturnSection === 'products'
      ? 'بازگشت به کتابخانه محصولات'
      : `بازگشت به ${backNavItem.label}`;

  // Phase 6 badges & missions derived strictly from actual performance
  const badgeProgressList = useMemo(
    () =>
      computeBadgeProgressList(
        contentStore.gamificationConfig.badges,
        progress.gamification.unlockedBadges,
        {
          products: publishedProducts,
          productKnowledge,
          reviewedProductIds: reviewedPublishedIds,
          gameHistory: progress.gameHistory,
          pathProgressList,
          streakDays: streakInfo.currentStreak,
          bestCorrectAnswerStreak: progress.gamification.bestCorrectAnswerStreak,
        }
      ),
    [
      contentStore.gamificationConfig.badges,
      pathProgressList,
      productKnowledge,
      progress.gameHistory,
      progress.gamification.bestCorrectAnswerStreak,
      progress.gamification.unlockedBadges,
      publishedProducts,
      reviewedPublishedIds,
      streakInfo.currentStreak,
    ]
  );

  const unlockedBadgesCount = useMemo(
    () => badgeProgressList.filter((b) => b.unlocked).length,
    [badgeProgressList]
  );

  const missionProgressList = useMemo(
    () =>
      computeMissionProgressList({
        missions: contentStore.gamificationConfig.missions,
        progress,
        productKnowledge,
      }),
    [contentStore.gamificationConfig.missions, productKnowledge, progress]
  );

  const dailyRewardConfigured =
    getRewardRule(contentStore.gamificationConfig, 'daily_challenge')?.soliCoins ??
    DEFAULT_SCORING_CONFIG.dailyChallengeRewardCoins;

  // ---------- Phase 9 & 10 QA & Controlled Pilot Handlers (extracted to standalone hook) ----------
  const {
    handleSubmitFeedback,
    handleUpdateFeedbackReport,
    handleUpdateUatScenario,
    handleUpdatePilotConfig,
    handleUpdatePilotCheck,
    handleSaveExtendedPilotConfig,
    handleActivatePilot,
    handleAddParticipant,
    handleUpdateParticipant,
    handleSubmitPilotAssessment,
    handleSubmitPilotSurvey,
    handleUpdateIssueMeta,
    handleAddActualCost,
    handleSaveRolloutDecision,
  } = useQaPilotDomainActions({
    appMode: effectiveAppMode,
    authUserUid: enterpriseAuth.user?.id ?? null,
    qaState,
    setQaState,
    pilotState,
    setPilotState,
    showToast,
  });

  return (
    <AppShell
      activeSection={route.section}
      onNavigate={handleNavigate}
      userName={
        enterpriseAuth.isApiAuthMode && enterpriseAuth.user?.displayName
          ? enterpriseAuth.user.displayName
          : employeeDataset.profile.fullName
      }
      userAvatarUrl={
        enterpriseAuth.isApiAuthMode && enterpriseAuth.user?.avatarUrl
          ? enterpriseAuth.user.avatarUrl
          : employeeDataset.profile.avatarUrl
      }
      userLevel={levelProgress.level}
      soliCoins={soliCoins}
      numeralLocale={progress.numeralLocale}
      activeRole={
        effectiveAppMode === 'production' ? effectiveUiRole : contentStore.activeRole
      }
      onChangeRole={handleChangeRole}
      pendingReviewCount={pendingReviewCount}
      dueReviewCount={learningSummary.dueReviewQuestionsCount}
      unreadNotificationsCount={unreadNotificationsCount}
      userAvatarFrameClass={equippedFrameClass}
      appDataMode={effectiveAppMode}
      isAuthenticated={enterpriseAuth.status === 'authenticated'}
      onOpenAuthModal={openEnterpriseLogin}
      onLogout={
        enterpriseAuth.isApiAuthMode
          ? () => void enterpriseAuth.logout()
          : undefined
      }
      onOpenFeedback={() => setIsFeedbackOpen(true)}
      onOpenPilotAssessment={() => setIsPilotModalOpen(true)}
      onOpenIntro={() => setIsIntroOpen(true)}
    >
      {effectiveAppMode === 'production' && (prodSyncError || enterpriseAuth.serverError) ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-crimson-200 bg-crimson-50 p-3.5 text-xs font-medium text-crimson-700">
          <span>{enterpriseAuth.serverError || prodSyncError}</span>
          <div className="flex items-center gap-2">
            {!enterpriseAuth.user ? (
              <button
                type="button"
                onClick={openEnterpriseLogin}
                className="rounded-lg bg-crimson-600 px-3 py-1.5 font-bold text-white hover:bg-crimson-700"
              >
                ورود به حساب
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {route.section === 'home' ? (
        <HomePage
          dataset={employeeDataset}
          levelProgress={levelProgress}
          soliCoins={soliCoins}
          overallMasteryPercent={overallMasteryPercent}
          reviewedCount={reviewedPublishedIds.length}
          categoryMastery={categoryMastery}
          recentProducts={recentProducts}
          reviewedIds={reviewedPublishedIds}
          isDailyCompleted={isDailyCompleted}
          dailyQuestion={dailyChallengeQuestion}
          dailyRewardCoins={dailyRewardConfigured}
          gameStats={gameStats}
          personalizedRecommendations={learningRecommendations}
          dueReviewCount={learningSummary.dueReviewQuestionsCount}
          topLeaderboard={topLeaderboard}
          activeCampaign={primaryActiveCampaign}
          numeralLocale={progress.numeralLocale}
          onNavigate={handleNavigate}
          onOpenLearningTab={handleOpenLearningTab}
          onOpenDailyChallenge={() => setIsDailyModalOpen(true)}
          onOpenProduct={handleOpenProduct}
          onExploreCategory={handleExploreCategory}
          onOpenCampaign={setActiveCampaign}
          streakDays={streakInfo.currentStreak}
          userAvatarFrameClass={equippedFrameClass}
          unlockedBadgesCount={unlockedBadgesCount}
          totalBadgesCount={badgeProgressList.length}
          progress={progress}
          missionProgressList={missionProgressList}
        />
      ) : null}

      <Suspense fallback={<PageSkeleton />}>
      {route.section === 'learning' ? (
        <LearningPage
          key={`${route.learningTab}-${learningFocusPathId ?? 'none'}`}
          products={publishedProducts}
          categories={employeeDataset.categories}
          eligibleQuestions={eligibleQuestions}
          learningMaterials={publishedLearningMaterials}
          progress={progress}
          streakDays={streakInfo.currentStreak}
          summary={learningSummary}
          productKnowledge={productKnowledge}
          reviewQueue={reviewQueue}
          recommendations={learningRecommendations}
          pathProgressList={pathProgressList}
          categoryMap={categoryKnowledgeMap}
          notifications={learningNotifications}
          gameStats={gameStats}
          initialTab={route.learningTab}
          initialExpandedPathId={learningFocusPathId}
          missionProgressList={missionProgressList}
          numeralLocale={progress.numeralLocale}
          onCompleteGame={handleCompleteGame}
          onOpenProduct={handleOpenProduct}
          onExploreCategory={handleExploreCategory}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        />
      ) : null}

      {route.section === 'achievements' ? (
        <AchievementsPage
          key={route.achievementsTab}
          config={contentStore.gamificationConfig}
          gamification={progress.gamification}
          levelProgress={gamifiedLevelProgress}
          badgeProgressList={badgeProgressList}
          missionProgressList={missionProgressList}
          initialTab={route.achievementsTab}
          numeralLocale={progress.numeralLocale}
          onSelectTab={handleSelectAchievementsTab}
          onRedeemReward={handleRedeemReward}
          onEquipFrame={handleEquipFrame}
        />
      ) : null}

      {route.section === 'products' && !route.productId ? (
        <ProductsPage
          categories={employeeDataset.categories}
          products={publishedProducts}
          reviewedIds={reviewedPublishedIds}
          query={productQuery}
          selectedCategory={selectedCategory}
          selectedStatus={selectedStatus}
          isNewOnly={isNewOnly}
          sortMode={sortMode}
          numeralLocale={progress.numeralLocale}
          onQueryChange={setProductQuery}
          onCategoryChange={setSelectedCategory}
          onStatusChange={setSelectedStatus}
          onNewOnlyChange={setIsNewOnly}
          onSortModeChange={setSortMode}
          onResetFilters={handleResetProductFilters}
          onOpenProduct={handleOpenProduct}
        />
      ) : null}

      {route.section === 'products' && route.productId ? (
        <ProductDetailPage
          product={detailProduct}
          allProducts={publishedProducts}
          categories={employeeDataset.categories}
          reviewedIds={reviewedPublishedIds}
          cmsLearningMaterials={detailCmsLearningMaterials}
          numeralLocale={progress.numeralLocale}
          backLabel={backLabel}
          onBack={handleBackFromProductDetail}
          onSelectCategory={handleExploreCategory}
          onOpenProduct={handleOpenProduct}
          onToggleReviewed={handleToggleProductReviewed}
          onNavigateSection={handleNavigate}
          onOpenDailyChallenge={() => setIsDailyModalOpen(true)}
          knowledgeRecord={detailProduct ? productKnowledge[detailProduct.id] : undefined}
          publishedQuestionsCount={
            detailProduct
              ? eligibleQuestions.filter((q) => q.relatedProductId === detailProduct.id).length
              : 0
          }
          onPracticeProduct={() => handleOpenLearningTab('review')}
        />
      ) : null}

      {route.section === 'games' ? (
        <GamesPage
          eligibleQuestions={eligibleQuestions}
          categories={employeeDataset.categories}
          products={publishedProducts}
          gameHistory={progress.gameHistory}
          activeRole={contentStore.activeRole}
          numeralLocale={progress.numeralLocale}
          onCompleteGame={handleCompleteGame}
          onOpenProduct={handleOpenProduct}
          onOpenAdminQuestions={() => handleSelectAdminTab('questions')}
          dueReviewCount={learningSummary.dueReviewQuestionsCount}
          onOpenSmartReview={() => handleOpenLearningTab('review')}
        />
      ) : null}

      {route.section === 'competitions' ? (
        <CompetitionsPage
          dataset={employeeDataset}
          progress={progress}
          competitionStore={contentStore.competitionStore}
          products={publishedProducts}
          categories={employeeDataset.categories}
          questions={eligibleQuestions}
          currentUserLevel={levelProgress.level}
          activeTab={route.competitionsTab}
          numeralLocale={progress.numeralLocale}
          activeDuel={activeDuel}
          onSelectTab={handleSelectCompetitionsTab}
          onOpenDuelArena={setActiveDuel}
          onCloseDuelArena={() => setActiveDuel(null)}
          onJoinCompetition={handleJoinCompetition}
          onClaimCompetitionReward={handleClaimCompetitionReward}
          onCreateDuel={handleCreateDuel}
          onAcceptDuel={handleAcceptDuel}
          onRejectDuel={handleRejectDuel}
          onCompleteDuel={handleCompleteDuel}
          onFinishLeagueSeason={handleFinishLeagueSeason}
          onCreateTeam={handleCreateTeam}
          onJoinTeam={handleJoinTeam}
          onJoinCampaign={handleJoinCampaign}
          onClaimCampaignReward={handleClaimCampaignReward}
          onMarkNotificationRead={handleMarkCompNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllCompNotificationsRead}
        />
      ) : null}

      {route.section === 'profile' ? (
        <ProfilePage
          dataset={employeeDataset}
          progress={progress}
          levelProgress={levelProgress}
          soliCoins={soliCoins}
          categoryMastery={categoryMastery}
          gameStats={gameStats}
          learningSummary={learningSummary}
          onOpenLearning={() => handleOpenLearningTab('overview')}
          activeRole={
            effectiveAppMode === 'production' ? effectiveUiRole : contentStore.activeRole
          }
          onChangeRole={handleChangeRole}
          appDataMode={effectiveAppMode}
          onToggleNumeralLocale={handleToggleNumeralLocale}
          onOpenProduct={handleOpenProduct}
          onResetDemoProgress={handleResetDemoProgress}
          userAvatarFrameClass={equippedFrameClass}
          unlockedBadgesCount={unlockedBadgesCount}
          totalBadgesCount={badgeProgressList.length}
          onOpenAchievements={() => handleSelectAchievementsTab('overview')}
          leagueTierLabel={currentLeagueTierLabel}
          onOpenCompetitions={() => handleSelectCompetitionsTab('competitions')}
        />
      ) : null}

      {route.section === 'admin' ? (
        <RouteGuard
          isAuthenticated={
            effectiveAppMode === 'demo' || enterpriseAuth.status === 'authenticated'
          }
          userRole={
            enterpriseAuth.isApiAuthMode
              ? enterpriseAuth.user?.role ?? null
              : normalizeToEnterpriseRole(
                  effectiveAppMode === 'production' ? effectiveUiRole : contentStore.activeRole
                )
          }
          serverError={enterpriseAuth.isApiAuthMode ? enterpriseAuth.serverError : null}
          requiredPermission="admin:panel"
          onRequestLogin={openEnterpriseLogin}
          onRetryConnection={() => void enterpriseAuth.refreshSession()}
        >
        <AdminPage
          store={
            effectiveAppMode === 'production'
              ? { ...contentStore, activeRole: effectiveUiRole }
              : contentStore
          }
          activeTab={route.adminTab}
          numeralLocale={progress.numeralLocale}
          onSelectTab={handleSelectAdminTab}
          onChangeRole={handleChangeRole}
          onSaveProduct={handleSaveProduct}
          onProductStatus={handleProductStatus}
          onSaveQuestion={handleSaveQuestion}
          onQuestionStatus={handleQuestionStatus}
          onDuplicateQuestion={handleDuplicateQuestion}
          onSaveLearning={handleSaveLearning}
          onLearningStatus={handleLearningStatus}
          onUpdateCategory={handleUpdateCategory}
          onToggleSourceRequirement={handleToggleSourceRequirement}
          onResetCmsData={handleResetCmsData}
          currentCoinBalance={soliCoins}
          onUpdateGamificationConfig={handleUpdateGamificationConfig}
          onManualCoinAdjustment={handleManualCoinAdjustment}
          onSaveCompetition={handleSaveCompetition}
          onUpdateCompetitionStatus={handleUpdateCompetitionStatus}
          onSaveCampaign={handleSaveCampaign}
          onUpdateCampaignStatus={handleUpdateCampaignStatus}
          onRemoveTeam={handleRemoveTeam}
          onUpdateRankingConfig={handleUpdateRankingConfig}
          onUpdateLeagueConfig={handleUpdateLeagueConfig}
          qaState={qaState}
          appDataMode={effectiveAppMode}
          publishedProductsCount={publishedProducts.length}
          eligibleQuestionsCount={eligibleQuestions.length}
          completedLearningCount={progress.learningProfile.recentActivities.length}
          averageAccuracyPercent={learningSummary.overallAccuracyPercent}
          masteredProductsCount={learningSummary.masteredCount}
          onUpdateUatScenario={handleUpdateUatScenario}
          onUpdatePilotConfig={handleUpdatePilotConfig}
          onUpdateFeedbackReport={handleUpdateFeedbackReport}
          pilotState={pilotState}
          learningPaths={activeLearningPaths}
          onUpdatePilotCheck={handleUpdatePilotCheck}
          onSaveExtendedPilotConfig={handleSaveExtendedPilotConfig}
          onActivatePilot={handleActivatePilot}
          onAddParticipant={handleAddParticipant}
          onUpdateParticipant={handleUpdateParticipant}
          onUpdateIssueMeta={handleUpdateIssueMeta}
          onAddActualCost={handleAddActualCost}
          onSaveRolloutDecision={handleSaveRolloutDecision}
          onOpenEmployeeAssessment={() => setIsPilotModalOpen(true)}
        />
        </RouteGuard>
      ) : null}
      </Suspense>

      {/* Global Interactive Drawers & Modals */}
      {isDailyModalOpen ? (
        <DailyChallengeGameModal
          isOpen={isDailyModalOpen}
          dailyKey={todayDailyKey}
          question={dailyChallengeQuestion}
          product={
            dailyChallengeQuestion
              ? publishedProducts.find((p) => p.id === dailyChallengeQuestion.relatedProductId)
              : undefined
          }
          isAlreadyCompleted={isDailyCompleted}
          numeralLocale={progress.numeralLocale}
          onClose={() => setIsDailyModalOpen(false)}
          onCompleteSession={handleCompleteDailyChallengeSession}
          onOpenRelatedProduct={(productId) => {
            const found = publishedProducts.find((p) => p.id === productId);
            if (found) {
              handleOpenProduct(found);
            }
          }}
        />
      ) : null}

      <GamePreviewDrawer
        game={activeGame}
        isReminderSaved={
          activeGame ? progress.savedGameReminderIds.includes(activeGame.id) : false
        }
        numeralLocale={progress.numeralLocale}
        onClose={() => setActiveGame(null)}
        onToggleReminder={handleToggleGameReminder}
      />

      <CampaignDetailDrawer
        campaign={activeCampaign}
        isInterested={
          activeCampaign ? progress.interestedCampaignIds.includes(activeCampaign.id) : false
        }
        numeralLocale={progress.numeralLocale}
        onClose={() => setActiveCampaign(null)}
        onToggleInterest={handleToggleCampaignInterest}
        onExploreCategory={handleExploreCategory}
      />

      <AchievementUnlockBanner
        badges={newlyUnlockedBadges}
        numeralLocale={progress.numeralLocale}
        onViewAll={() => {
          setNewlyUnlockedBadges([]);
          handleSelectAchievementsTab('badges');
        }}
        onDismiss={() => setNewlyUnlockedBadges([])}
      />

      <FeedbackModal
        isOpen={isFeedbackOpen}
        products={publishedProducts}
        questions={eligibleQuestions}
        reporterUid={enterpriseAuth.user?.id || baseDataset.profile.id}
        reporterName={
          enterpriseAuth.user?.displayName || employeeDataset.profile.fullName
        }
        isDemoMode={effectiveAppMode === 'demo'}
        onClose={() => setIsFeedbackOpen(false)}
        onSubmitReport={handleSubmitFeedback}
      />

      <PilotEmployeeModal
        isOpen={isPilotModalOpen}
        initialMode="assessment"
        pilotId={pilotState.config.id}
        participantId={enterpriseAuth.user?.id || baseDataset.profile.id}
        participantName={
          enterpriseAuth.user?.displayName || employeeDataset.profile.fullName
        }
        departmentLabel={employeeDataset.profile.departmentLabel}
        selectedProductIds={pilotState.config.selectedProductIds}
        eligibleQuestions={eligibleQuestions}
        existingAttempts={pilotState.assessmentAttempts}
        isDemoMode={effectiveAppMode === 'demo'}
        numeralLocale={progress.numeralLocale}
        onClose={() => setIsPilotModalOpen(false)}
        onSubmitAssessment={handleSubmitPilotAssessment}
        onSubmitSurvey={handleSubmitPilotSurvey}
      />

      <EnterpriseAuthModal
        open={activeAuthModalOpen}
        onClose={closeEnterpriseLogin}
        onAuthenticated={() => void hydrateFromBackendApi()}
      />

      <OnboardingModal
        open={
          effectiveAppMode === 'production' &&
          enterpriseAuth.status === 'authenticated' &&
          Boolean(enterpriseAuth.user) &&
          enterpriseAuth.user?.onboardingCompletedAt === null
        }
        displayName={enterpriseAuth.user?.displayName ?? 'همکار گرامی'}
        onCompleted={() => showToast('آشنایی اولیه با بارگُنج ثبت شد. خوش آمدید!')}
      />

      {isIntroOpen ? (
        <Suspense fallback={null}>
          <CommercialLandingView
            onClose={() => setIsIntroOpen(false)}
            onOpenLogin={() => {
              setIsIntroOpen(false);
              openEnterpriseLogin();
            }}
          />
        </Suspense>
      ) : null}

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </AppShell>
  );
}
