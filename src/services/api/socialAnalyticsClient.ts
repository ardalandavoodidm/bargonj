/**
 * Phase 5 Enterprise API Client:
 * - Real employee knowledge profile & spaced-repetition review queue
 * - Server-authoritative competitions, duels, teams, leagues & campaigns
 * - Notification inbox, read tracking, and quiet-hours preferences
 * - RBAC-scoped analytics dashboard, weak topics, paginated employee reports & CSV/XLSX export
 */

import { FRONTEND_ENV } from '../../config/environment';
import { API_V1_ROUTES } from '../../contracts/api';
import { bargonjApiClient } from './apiClient';

export interface AnalyticsDashboardDto {
  kpiDefinitions: Record<string, string>;
  totals: {
    totalActiveEmployees: number;
    participatingEmployees: number;
    totalQuizSessions: number;
    coinsEarned: number;
    coinsSpent: number;
    activeCompetitions: number;
    activeDuels: number;
  };
  kpis: {
    participationRatePercent: number;
    masteryRatePercent: number;
    quizPassRatePercent: number;
    averageAccuracyPercent: number;
    weakTopicsCount: number;
    netCoinCirculation: number;
  };
  departments: Array<{ department: string; employees: number }>;
}

export interface AnalyticsEmployeeRowDto {
  userId: string;
  employeeCode: string;
  displayName: string;
  department: string;
  branchId: string;
  level: number;
  totalXp: number;
  coinBalance: number;
  currentStreak: number;
  accuracyPercent: number;
  masteredProductsCount: number;
  completedPathsCount: number;
  lastActiveDate: string;
}

export interface AnalyticsEmployeesResponseDto {
  items: AnalyticsEmployeeRowDto[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface WeakTopicRowDto {
  productId: string;
  nameFa: string;
  brand: string;
  weakLearnersCount: number;
  avgAccuracyPercent: number;
  totalAttempts: number;
}

export interface AnalyticsQueryParams {
  companyId?: string;
  branchId?: string;
  department?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface NotificationItemDto {
  id: string;
  userId: string;
  referenceId: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPreferencesDto {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  disabledCategories: string[];
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const socialAnalyticsClient = {
  // --- Analytics ---
  getDashboard(params: AnalyticsQueryParams = {}) {
    return bargonjApiClient.get<AnalyticsDashboardDto>(
      `${API_V1_ROUTES.analytics.dashboard}${buildQuery({ ...params })}`,
    );
  },

  getEmployees(params: AnalyticsQueryParams = {}) {
    return bargonjApiClient
      .get<AnalyticsEmployeeRowDto[] | AnalyticsEmployeesResponseDto>(
        `${API_V1_ROUTES.analytics.employees}${buildQuery({ ...params })}`,
      )
      .then((res) => {
        if (Array.isArray(res.data)) {
          const p = res.meta.pagination;
          return {
            ...res,
            data: {
              items: res.data,
              pagination: {
                page: p?.page ?? 1,
                pageSize: p?.pageSize ?? 20,
                total: p?.totalItems ?? p?.total ?? res.data.length,
                totalPages: p?.totalPages ?? 1,
              },
            },
          };
        }
        return { ...res, data: res.data };
      });
  },

  getWeakTopics(params: AnalyticsQueryParams = {}) {
    return bargonjApiClient.get<WeakTopicRowDto[]>(
      `${API_V1_ROUTES.analytics.weakTopics}${buildQuery({ ...params })}`,
    );
  },

  async downloadAnalyticsExport(
    format: 'csv' | 'xlsx',
    params: AnalyticsQueryParams = {},
  ): Promise<void> {
    const token = bargonjApiClient.getCurrentAccessToken();
    const qs = buildQuery({ ...params, format });
    const url = `${FRONTEND_ENV.apiBaseUrl}${API_V1_ROUTES.analytics.export}${qs}`;
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error(`خروجی گزارش ناموفق بود (کد ${res.status}).`);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `bargonj-analytics-${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  },

  // --- Notifications ---
  listNotifications(opts: { page?: number; pageSize?: number; unreadOnly?: boolean } = {}) {
    return bargonjApiClient.get<{
      items: NotificationItemDto[];
      unreadCount: number;
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
    }>(
      `${API_V1_ROUTES.notifications.list}${buildQuery({
        page: opts.page,
        pageSize: opts.pageSize,
        unreadOnly: opts.unreadOnly,
      })}`,
    );
  },

  markNotificationRead(id: string) {
    return bargonjApiClient.patch<NotificationItemDto>(API_V1_ROUTES.notifications.markRead(id), {});
  },

  markAllNotificationsRead() {
    return bargonjApiClient.post<{ markedCount: number }>(
      API_V1_ROUTES.notifications.markAllRead,
      {},
    );
  },

  getNotificationPreferences() {
    return bargonjApiClient.get<NotificationPreferencesDto>(
      API_V1_ROUTES.notifications.preferences,
    );
  },

  updateNotificationPreferences(dto: Partial<NotificationPreferencesDto>) {
    return bargonjApiClient.put<NotificationPreferencesDto>(
      API_V1_ROUTES.notifications.preferences,
      dto,
    );
  },

  // --- Scheduler (Super Admin) ---
  triggerMaintenanceCycle() {
    return bargonjApiClient.post<{
      executedAt: string;
      expiredDuelsCount: number;
      leaguesSettledCount: number;
      reviewRemindersSent: number;
      deactivatedCampaignsCount: number;
    }>(API_V1_ROUTES.scheduler.run, {});
  },

  // --- Learning Profile, Progress, Paths & Review Queue ---
  getLearningProgress() {
    return bargonjApiClient.get(API_V1_ROUTES.learning.progress);
  },

  getWeeklySummary() {
    return bargonjApiClient.get(API_V1_ROUTES.learning.weeklySummary);
  },

  getKnowledgeProfile() {
    return bargonjApiClient.get(API_V1_ROUTES.learning.knowledgeProfile);
  },

  listLearningPaths() {
    return bargonjApiClient.get(API_V1_ROUTES.learning.paths);
  },

  recordProductView(productId: string) {
    return bargonjApiClient.post(API_V1_ROUTES.learning.viewProduct(productId), {});
  },

  recordProductStudy(productId: string) {
    return bargonjApiClient.post(API_V1_ROUTES.learning.studyProduct(productId), {});
  },

  getReviewQueue() {
    return bargonjApiClient.get(API_V1_ROUTES.learning.reviewQueue);
  },

  submitReviewOutcome(questionId: string, quality: number) {
    return bargonjApiClient.post(API_V1_ROUTES.learning.reviewOutcome, { questionId, quality });
  },

  getAssignedPaths() {
    return bargonjApiClient.get(API_V1_ROUTES.learning.assignedPaths);
  },

  submitPathAttempt(pathId: string, scorePercent: number) {
    return bargonjApiClient.post(API_V1_ROUTES.learning.pathAttempt(pathId), { scorePercent });
  },

  // --- Real Competitions, Duels, Teams, Leagues, Campaigns & Leaderboards ---
  listCompetitions() {
    return bargonjApiClient.get(API_V1_ROUTES.competitions.list);
  },

  joinCompetition(id: string) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.join(id), {});
  },

  listDuels() {
    return bargonjApiClient.get(API_V1_ROUTES.competitions.duels);
  },

  createDuel(dto: { opponentId: string; mode?: string; questionCount?: number }) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.duels, dto);
  },

  acceptDuel(id: string) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.duelAccept(id), {});
  },

  declineDuel(id: string) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.duelDecline(id), {});
  },

  submitDuel(id: string, dto: { sessionId: string }) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.duelSubmit(id), dto);
  },

  forfeitDuel(id: string) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.duelForfeit(id), {});
  },

  listTeams() {
    return bargonjApiClient.get(API_V1_ROUTES.competitions.teams);
  },

  createTeam(dto: { name: string; description?: string }) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.teams, dto);
  },

  joinTeam(id: string) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.teamJoin(id), {});
  },

  listLeagues() {
    return bargonjApiClient.get(API_V1_ROUTES.competitions.leagues);
  },

  listCampaigns() {
    return bargonjApiClient.get(API_V1_ROUTES.competitions.campaigns);
  },

  getLeaderboards(companyId?: string) {
    return bargonjApiClient.get(
      `${API_V1_ROUTES.competitions.leaderboards}${buildQuery({ companyId })}`,
    );
  },

  settleCompetition(id: string) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.settle(id), {});
  },

  settleLeague(id: string) {
    return bargonjApiClient.post(API_V1_ROUTES.competitions.leagueSettle(id), {});
  },
};
