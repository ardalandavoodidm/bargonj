/**
 * Shared Frontend <-> Backend REST API v1 Contracts.
 * Mirrored by the NestJS backend under /backend/src/common & feature modules.
 */

export const API_VERSION = 'v1' as const;

export const API_V1_ROUTES = {
  health: {
    base: '/health',
    live: '/health/live',
    ready: '/health/ready',
  },
  auth: {
    me: '/auth/me',
    login: '/auth/login',
    logout: '/auth/logout',
    logoutAll: '/auth/logout-all',
    refresh: '/auth/refresh',
    sessions: '/auth/sessions',
    sessionById: (id: string) => `/auth/sessions/${encodeURIComponent(id)}`,
    passwordForgot: '/auth/password/forgot',
    passwordReset: '/auth/password/reset',
    passwordChange: '/auth/password/change',
    inviteAccept: '/auth/invite/accept',
    registerRequest: '/auth/register-request',
    registrationPolicy: '/auth/registration-policy',
    onboardingComplete: '/auth/onboarding/complete',
    twoFaSetup: '/auth/2fa/setup',
    twoFaEnable: '/auth/2fa/enable',
    twoFaDisable: '/auth/2fa/disable',
    ssoProviders: '/auth/sso/providers',
  },
  users: {
    list: '/users',
    me: '/users/me',
    byId: (id: string) => `/users/${encodeURIComponent(id)}`,
    privateInfo: (id: string) => `/users/${encodeURIComponent(id)}/private`,
    updateRole: (id: string) => `/users/${encodeURIComponent(id)}/role`,
    updateStatus: (id: string) => `/users/${encodeURIComponent(id)}/status`,
    invites: '/users/invites',
    inviteById: (id: string) => `/users/invites/${encodeURIComponent(id)}`,
    registrationRequests: '/users/registration-requests',
    reviewRegistrationRequest: (id: string) =>
      `/users/registration-requests/${encodeURIComponent(id)}/review`,
    registrationSettings: '/users/settings/registration',
    bulkImport: '/users/bulk-import',
  },
  catalog: {
    categories: '/catalog/categories',
    categoryById: (id: string) => `/catalog/categories/${encodeURIComponent(id)}`,
    products: '/catalog/products',
    productById: (id: string) => `/catalog/products/${encodeURIComponent(id)}`,
    productStatus: (id: string) => `/catalog/products/${encodeURIComponent(id)}/status`,
  },
  questions: {
    list: '/questions',
    playable: '/questions/playable',
    byId: (id: string) => `/questions/${encodeURIComponent(id)}`,
    status: (id: string) => `/questions/${encodeURIComponent(id)}/status`,
    duplicate: (id: string) => `/questions/${encodeURIComponent(id)}/duplicate`,
  },
  learning: {
    materials: '/learning/materials',
    materialById: (id: string) => `/learning/materials/${encodeURIComponent(id)}`,
    materialStatus: (id: string) => `/learning/materials/${encodeURIComponent(id)}/status`,
    paths: '/learning/paths',
    progress: '/learning/progress',
    knowledgeProfile: '/learning/knowledge-profile',
    viewProduct: (productId: string) => `/learning/products/${encodeURIComponent(productId)}/view`,
    studyProduct: (productId: string) => `/learning/products/${encodeURIComponent(productId)}/study`,
    weeklySummary: '/learning/weekly-summary',
    reviewQueue: '/learning/review-queue',
    reviewOutcome: '/learning/review-queue/outcome',
    assignedPaths: '/learning/paths/assigned',
    pathAssignments: '/learning/paths/assignments',
    pathAttempt: (pathId: string) => `/learning/paths/${encodeURIComponent(pathId)}/attempt`,
  },
  games: {
    sessions: '/games/sessions',
    activeSessions: '/games/sessions/active',
    sessionById: (id: string) => `/games/sessions/${encodeURIComponent(id)}`,
    submitAnswer: (id: string) => `/games/sessions/${encodeURIComponent(id)}/answers`,
    completeSession: (id: string) => `/games/sessions/${encodeURIComponent(id)}/complete`,
    abandonSession: (id: string) => `/games/sessions/${encodeURIComponent(id)}/abandon`,
    dailyChallenge: '/games/daily-challenge',
    history: '/games/history',
  },
  gamification: {
    wallet: '/gamification/wallet',
    ledger: '/gamification/ledger',
    walletAdjust: '/gamification/wallet/adjustments',
    rewardsCatalog: '/gamification/rewards',
    redeemReward: (rewardId: string) => `/gamification/rewards/${encodeURIComponent(rewardId)}/redeem`,
    myRedemptions: '/gamification/redemptions/me',
    redemptions: '/gamification/redemptions',
    redemptionStatus: (id: string) => `/gamification/redemptions/${encodeURIComponent(id)}/status`,
    scoringRules: '/gamification/scoring-rules',
    reconcile: '/gamification/reconcile',
    reconcileReports: '/gamification/reconcile/reports',
  },
  competitions: {
    list: '/competitions',
    byId: (id: string) => `/competitions/${encodeURIComponent(id)}`,
    join: (id: string) => `/competitions/${encodeURIComponent(id)}/join`,
    settle: (id: string) => `/competitions/${encodeURIComponent(id)}/settle`,
    duels: '/competitions/duels',
    duelAccept: (id: string) => `/competitions/duels/${encodeURIComponent(id)}/accept`,
    duelDecline: (id: string) => `/competitions/duels/${encodeURIComponent(id)}/decline`,
    duelSubmit: (id: string) => `/competitions/duels/${encodeURIComponent(id)}/submit`,
    duelForfeit: (id: string) => `/competitions/duels/${encodeURIComponent(id)}/forfeit`,
    teams: '/competitions/teams',
    teamJoin: (id: string) => `/competitions/teams/${encodeURIComponent(id)}/join`,
    leagues: '/competitions/leagues',
    leagueSettle: (id: string) => `/competitions/leagues/${encodeURIComponent(id)}/settle`,
    campaigns: '/competitions/campaigns',
    leaderboards: '/competitions/leaderboards',
  },
  notifications: {
    list: '/notifications',
    markRead: (id: string) => `/notifications/${encodeURIComponent(id)}/read`,
    markAllRead: '/notifications/read-all',
    preferences: '/notifications/preferences',
  },
  analytics: {
    dashboard: '/analytics/dashboard',
    employees: '/analytics/employees',
    weakTopics: '/analytics/weak-topics',
    export: '/analytics/export',
  },
  scheduler: {
    run: '/scheduler/run',
  },
  qa: {
    feedback: '/qa/feedback',
    myFeedback: '/qa/feedback/me',
    feedbackStatus: (id: string) => `/qa/feedback/${encodeURIComponent(id)}/status`,
    uatScenarios: '/qa/uat',
    uatById: (id: string) => `/qa/uat/${encodeURIComponent(id)}`,
    pilotConfig: '/qa/pilot/config',
    pilotReadinessCheck: (checkKey: string) =>
      `/qa/pilot/readiness-checks/${encodeURIComponent(checkKey)}`,
    pilotActivate: '/qa/pilot/activate',
    pilotParticipants: '/qa/pilot/participants',
    pilotAssessments: '/qa/pilot/assessments',
    pilotSurveys: '/qa/pilot/surveys',
    pilotDecisions: '/qa/pilot/decisions',
  },
  audit: {
    logs: '/audit/logs',
    versions: (entityType: string, entityId: string) =>
      `/audit/versions/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
  },
  org: {
    tree: '/org/tree',
    companies: '/org/companies',
    brands: '/org/brands',
    regions: '/org/regions',
    branches: '/org/branches',
    departments: '/org/departments',
    units: '/org/units',
    positions: '/org/positions',
    transfers: '/org/transfers',
  },
  storage: {
    upload: '/storage/upload',
    assets: '/storage/assets',
    download: (id: string) => `/storage/assets/${encodeURIComponent(id)}/download`,
    signedUrl: (id: string) => `/storage/assets/${encodeURIComponent(id)}/signed-url`,
    cleanupOrphans: '/storage/orphans/cleanup',
  },
  settings: {
    list: '/settings',
    byKey: (key: string) => `/settings/${encodeURIComponent(key)}`,
  },
  cmsTransfer: {
    importProducts: '/cms-transfer/products/import',
    importQuestions: '/cms-transfer/questions/import',
    exportProducts: '/cms-transfer/products/export',
    exportQuestions: '/cms-transfer/questions/export',
    jobs: '/cms-transfer/jobs',
  },
  migration: {
    reports: '/migration/reports',
    dryRun: '/migration/firebase/dry-run',
  },
} as const;

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  /** Backwards-compatible aliases if any legacy caller reads them */
  limit?: number;
  total?: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

export interface ApiResponseMeta {
  timestamp: string;
  requestId: string;
  version?: typeof API_VERSION;
  apiVersion?: typeof API_VERSION;
  pagination?: PaginationMeta;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiResponseMeta;
}

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR'
  | 'INVALID_RESPONSE';

export interface ApiErrorDetail {
  field?: string;
  message: string;
  constraint?: string;
}

export interface ApiErrorPayload {
  code: ApiErrorCode;
  message: string;
  details?: ApiErrorDetail[];
  requestId: string;
  statusCode: number;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
  meta: ApiResponseMeta;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
  /** @deprecated use pageSize to match backend PaginationQueryDto */
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface HealthStatusPayload {
  status: 'ok' | 'degraded' | 'down';
  environment: 'development' | 'staging' | 'production';
  version: string;
  timestamp: string;
  services: {
    postgres: 'up' | 'down';
    redis: 'up' | 'down';
    queue: 'up' | 'down';
  };
}

export interface AuthSessionUser {
  id: string;
  legacyFirebaseUid?: string | null;
  displayName: string;
  role: 'employee' | 'content_manager' | 'admin';
  departmentLabel?: string | null;
  roleTitle?: string | null;
  avatarUrl?: string | null;
}

export interface MigrationReportPayload {
  id: string;
  sourceSystem: 'firebase_firestore';
  targetSystem: 'postgresql';
  dryRun: boolean;
  status: 'pending' | 'completed' | 'failed';
  executedByUserId: string;
  totalAttempted: number;
  totalWritten: number;
  totalSkipped: number;
  totalErrors: number;
  checksumSummary?: Record<string, string>;
  createdAt: string;
}
