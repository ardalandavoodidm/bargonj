import type { ProductCategoryId } from './domain';
import type { PilotStatus } from './qa';

export type ReadinessCheckStatus = 'verified' | 'pending' | 'blocked' | 'not_applicable';

export type VerificationSource = 'auto' | 'manual';

export interface PilotReadinessCheck {
  id: string;
  titleFa: string;
  descriptionFa: string;
  required: boolean;
  /** If true, required only when real financial/redeemable rewards are enabled. */
  requiredWhenRealRewards?: boolean;
  status: ReadinessCheckStatus;
  verificationSource: VerificationSource;
  owner: string;
  verifiedAtIso?: string;
  evidenceNote: string;
}

export interface SuccessCriterionChangeEntry {
  id: string;
  changedAtIso: string;
  actorName: string;
  previousTarget: number;
  nextTarget: number;
  reason: string;
}

export interface PilotSuccessCriterion {
  id: string;
  labelFa: string;
  unit: '%' | 'pp' | 'count';
  targetValue: number;
  comparator: 'gte' | 'lte';
  isProposedTarget: boolean;
  history: SuccessCriterionChangeEntry[];
}

export interface ExtendedPilotConfig {
  id: string;
  name: string;
  objectives: string[];
  startDateIso: string;
  endDateIso: string;
  participatingUnits: string[];
  targetParticipantsCount: number;
  selectedProductIds: string[];
  selectedLearningPathIds: string[];
  selectedCompetitionIds: string[];
  realRewardsEnabled: boolean;
  assessmentStrategy: {
    useSeparatePostQuestions: boolean;
    enableComparisonGroup: boolean;
    retentionFollowUpDays: number;
    noteFa: string;
  };
  successCriteria: PilotSuccessCriterion[];
  status: PilotStatus;
  /** True only for demo planning configs; never auto-activates real users. */
  isDemoData: boolean;
  lastUpdatedIso: string;
}

export type ParticipantRegistrationStatus = 'not_registered' | 'registered';
export type ParticipantInvitationStatus = 'draft' | 'authorized_pending' | 'sent' | 'accepted' | 'declined';
export type ParticipantParticipationStatus = 'not_started' | 'active' | 'withdrawn';
export type ParticipantCompletionStatus = 'not_started' | 'in_progress' | 'completed';

export interface PilotParticipant {
  id: string;
  displayName: string;
  departmentLabel: string;
  studyGroup: 'pilot' | 'comparison';
  registrationStatus: ParticipantRegistrationStatus;
  invitationStatus: ParticipantInvitationStatus;
  enrollmentDateIso?: string;
  participationStatus: ParticipantParticipationStatus;
  completionStatus: ParticipantCompletionStatus;
  withdrawalReason?: string;
  // Activity metrics (never count passive browsing as completed learning)
  loginCount: number;
  activeLearningDays: number;
  lastActiveIso?: string;
  productsStudiedCount: number;
  gamesCompletedCount: number;
  questionsAnsweredCount: number;
  accuracyPercent: number;
  scheduledReviewsCompleted: number;
  learningPathsCompleted: number;
  competitionParticipationCount: number;
  feedbackSubmittedCount: number;
  isSynthetic: boolean;
}

export type AssessmentPhase = 'baseline' | 'post' | 'retention';

export interface PilotAssessmentAttempt {
  id: string;
  pilotId: string;
  participantId: string;
  participantLabel?: string;
  phase: AssessmentPhase;
  formId: string;
  submittedAtIso: string;
  questionIds: string[];
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  byCategory: Partial<Record<ProductCategoryId, { correct: number; total: number }>>;
  byProduct: Record<string, { correct: number; total: number }>;
  /** True once baseline is saved so retries cannot overwrite the initial score. */
  locked: boolean;
  isSynthetic: boolean;
}

export interface PilotSurveyRatings {
  easeOfUse: number;
  contentClarity: number;
  gameEnjoyment: number;
  recommendationRelevance: number;
  motivationToContinue: number;
  workplaceUsefulness: number;
  technicalReliability: number;
}

export interface PilotSurveyResponse {
  id: string;
  pilotId: string;
  submittedAtIso: string;
  isAnonymous: boolean;
  /** Omitted completely when isAnonymous is true. */
  participantId?: string;
  departmentLabel?: string;
  ratings: PilotSurveyRatings;
  comment?: string;
  technicalProblemReported: boolean;
  isSynthetic: boolean;
}

export type IssuePriority = 'critical' | 'high' | 'medium' | 'low';

export interface IssueTriageMeta {
  priority: IssuePriority;
  recurrenceTag?: string;
  correctiveAction?: string;
  resolvedAtIso?: string;
}

export interface ActualCostEntry {
  id: string;
  monthLabel: string;
  authCostUsd: number;
  firestoreCostUsd: number;
  storageCostUsd: number;
  functionsCostUsd: number;
  hostingCostUsd: number;
  sourceNote: string;
}

export interface CostEstimateRow {
  registeredEmployees: number;
  estimatedActiveMonthly: number;
  authUsd: number;
  firestoreUsd: number;
  storageUsd: number;
  functionsUsd: number;
  hostingUsd: number;
  totalEstimatedMonthlyUsd: number;
  costPerActiveParticipantUsd: number;
}

export type PilotOutcomeClassification =
  | 'successful'
  | 'successful_with_improvements'
  | 'inconclusive'
  | 'unsuccessful';

export type RolloutDecisionType =
  | 'extend_pilot'
  | 'improve_and_repeat'
  | 'expand_selected_units'
  | 'approve_broader_deployment'
  | 'stop_pending_corrections';

export interface PilotRolloutDecision {
  id: string;
  pilotId: string;
  decision: RolloutDecisionType;
  outcomeClassification: PilotOutcomeClassification;
  rationale: string;
  approvedByName: string;
  approvedByRole: 'admin';
  approvedAtIso: string;
  explicitlyConfirmed: boolean;
  lessonsLearned: string[];
  recommendedImprovements: string[];
  isDemoRecord: boolean;
}

export interface PilotExecutionState {
  config: ExtendedPilotConfig;
  readinessChecks: PilotReadinessCheck[];
  participants: PilotParticipant[];
  assessmentAttempts: PilotAssessmentAttempt[];
  surveyResponses: PilotSurveyResponse[];
  issueMetaByReportId: Record<string, IssueTriageMeta>;
  actualBillingEntries: ActualCostEntry[];
  rolloutDecision: PilotRolloutDecision | null;
}
