export const BARGONJ_QUEUES = {
  NOTIFICATIONS: 'bargonj-notifications',
  LEADERBOARDS: 'bargonj-leaderboards',
  ANALYTICS: 'bargonj-analytics',
  MIGRATION: 'bargonj-migration',
  AUDIT: 'bargonj-audit',
} as const;

export type QueueName = (typeof BARGONJ_QUEUES)[keyof typeof BARGONJ_QUEUES];

export interface NotificationJobPayload {
  userId: string;
  title: string;
  message: string;
  category:
    | 'streak'
    | 'competition'
    | 'reward'
    | 'system'
    | 'learning'
    | 'quiz'
    | 'duel'
    | 'deadline'
    | 'badge';
  referenceId: string;
}

export interface LeaderboardRecalcJobPayload {
  scope: 'weekly' | 'monthly' | 'league' | 'competition';
  scopeId?: string;
}

export interface AnalyticsAggregationJobPayload {
  dateIso: string;
  department?: string;
  companyId?: string;
  task?: 'daily_rollup' | 'due_reviews' | 'expire_duels' | 'settle_leagues' | 'sync_campaigns';
}

export interface AuditExportJobPayload {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  requestId?: string;
}
