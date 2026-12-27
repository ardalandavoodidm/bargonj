import type { UserRole } from './domain';

export type FeedbackCategory =
  | 'technical'
  | 'product_info'
  | 'question_answer'
  | 'usability'
  | 'suggestion';

export type FeedbackStatus = 'open' | 'in_review' | 'assigned' | 'resolved' | 'wont_fix';

export interface FeedbackReport {
  id: string;
  category: FeedbackCategory;
  description: string;
  reporterUid: string;
  reporterName: string;
  createdAtIso: string;
  displayDate: string;
  relatedProductId?: string;
  relatedQuestionId?: string;
  status: FeedbackStatus;
  assignedTo?: string;
  adminResponse?: string;
  isDemoRecord: boolean;
}

export type UatStatus = 'not_tested' | 'pass' | 'fail' | 'blocked';

export interface UatScenario {
  id: string;
  role: UserRole;
  testerLabel: string;
  objective: string;
  preconditions: string;
  steps: string[];
  expectedResult: string;
  actualResult: string;
  status: UatStatus;
  defectRef?: string;
  isDemoRecord: boolean;
}

export type PilotStatus = 'planning' | 'active' | 'paused' | 'completed';

export interface PilotConfig {
  id: string;
  name: string;
  startDateIso: string;
  endDateIso: string;
  participatingUnits: string[];
  invitedEmployeesCount: number;
  objectives: string[];
  assignedScenarioIds: string[];
  feedbackCollectionEnabled: boolean;
  status: PilotStatus;
  isDemoData: boolean;
}

export interface DefectItem {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  area: string;
  title: string;
  status: 'fixed' | 'open' | 'requires_external_setup';
  resolutionNote: string;
}

export interface LearningAssessmentSampleRow {
  id: string;
  topicFa: string;
  productId: string;
  preScorePercent: number;
  activityLabel: string;
  postScorePercent: number;
  isSampleData: boolean;
}

export interface QaStoreState {
  feedbackReports: FeedbackReport[];
  uatScenarios: UatScenario[];
  pilotConfig: PilotConfig;
  learningSamples: LearningAssessmentSampleRow[];
}
