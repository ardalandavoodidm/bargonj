/**
 * NestJS /api/v1/qa/* API Client.
 * Replaces legacy Firebase qaService & pilotService in Production/API mode.
 * Zero silent fallbacks: errors propagate explicitly to the caller.
 */

import { API_V1_ROUTES } from '../../contracts/api';
import { bargonjApiClient } from './apiClient';

export interface ServerFeedbackReportDto {
  id: string;
  reporterUserId: string | null;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  moduleKey: string;
  status: 'new' | 'triaged' | 'in_progress' | 'resolved' | 'closed';
  adminResponse?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServerUatScenarioDto {
  id: string;
  scenarioCode: string;
  title: string;
  status: 'pending' | 'passed' | 'failed' | 'blocked';
  notes: string | null;
  updatedAt: string;
}

export interface ServerReadinessCheckDto {
  id: string;
  configId: string;
  checkKey: string;
  title: string;
  passed: boolean;
  checkedAt: string;
}

export interface ServerReadinessGateDto {
  allowed: boolean;
  totalChecks: number;
  passedChecks: number;
  failedKeys: string[];
  reason?: string;
}

export interface ServerPilotConfigDto {
  id: string;
  name: string;
  status: string;
  settings: Record<string, unknown> & {
    hasPreAnswerKey?: boolean;
    hasPostAnswerKey?: boolean;
  };
  readinessChecks: ServerReadinessCheckDto[];
  readinessGate: ServerReadinessGateDto;
  _count?: { participants: number };
  updatedAt: string;
}

export interface ServerPilotParticipantDto {
  id: string;
  configId: string;
  userId: string;
  cohort: string;
  enrolledAt: string;
  user?: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    department: string | null;
  };
}

export interface ServerPilotDecisionDto {
  id: string;
  decision:
    | 'hold'
    | 'extend_pilot'
    | 'approve_public_launch'
    | 'approve_real_rewards'
    | 'rollback';
  rationale: string;
  decidedBy: string;
  decidedAt: string;
}

export const qaPilotClient = {
  listFeedback(query?: { page?: number; pageSize?: number }) {
    return bargonjApiClient.get<ServerFeedbackReportDto[]>(API_V1_ROUTES.qa.feedback, {
      query,
    });
  },

  listMyFeedback() {
    return bargonjApiClient.get<ServerFeedbackReportDto[]>(API_V1_ROUTES.qa.myFeedback);
  },

  createFeedback(dto: {
    title: string;
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    moduleKey?: string;
  }) {
    return bargonjApiClient.post<ServerFeedbackReportDto>(API_V1_ROUTES.qa.feedback, dto);
  },

  updateFeedbackStatus(
    id: string,
    status: 'new' | 'triaged' | 'in_progress' | 'resolved' | 'closed',
    adminResponse?: string,
  ) {
    return bargonjApiClient.patch<ServerFeedbackReportDto>(
      API_V1_ROUTES.qa.feedbackStatus(id),
      { status, ...(adminResponse !== undefined ? { adminResponse } : {}) },
    );
  },

  listUatScenarios() {
    return bargonjApiClient.get<ServerUatScenarioDto[]>(API_V1_ROUTES.qa.uatScenarios);
  },

  updateUatScenario(
    id: string,
    dto: { status: 'pending' | 'passed' | 'failed' | 'blocked'; notes?: string },
  ) {
    return bargonjApiClient.patch<ServerUatScenarioDto>(API_V1_ROUTES.qa.uatById(id), dto);
  },

  getPilotConfig() {
    return bargonjApiClient.get<ServerPilotConfigDto | null>(API_V1_ROUTES.qa.pilotConfig);
  },

  updatePilotConfig(dto: {
    name?: string;
    settings: Record<string, unknown>;
    changeReason?: string;
  }) {
    return bargonjApiClient.put<ServerPilotConfigDto>(API_V1_ROUTES.qa.pilotConfig, dto);
  },

  updateReadinessCheck(checkKey: string, dto: { title: string; passed: boolean }) {
    return bargonjApiClient.put<ServerReadinessCheckDto>(
      API_V1_ROUTES.qa.pilotReadinessCheck(checkKey),
      dto,
    );
  },

  activatePilot() {
    return bargonjApiClient.post<{
      config: ServerPilotConfigDto;
      readinessGate: ServerReadinessGateDto;
    }>(API_V1_ROUTES.qa.pilotActivate, {});
  },

  listParticipants() {
    return bargonjApiClient.get<ServerPilotParticipantDto[]>(API_V1_ROUTES.qa.pilotParticipants);
  },

  enrollParticipant(dto: { configId: string; userId: string; cohort: string }) {
    return bargonjApiClient.post<ServerPilotParticipantDto>(
      API_V1_ROUTES.qa.pilotParticipants,
      dto,
    );
  },

  submitAssessment(dto: { phase: 'pre' | 'post'; answers: Record<string, string> }) {
    return bargonjApiClient.post<{ id: string; userId: string; phase: string; score: number }>(
      API_V1_ROUTES.qa.pilotAssessments,
      dto,
    );
  },

  submitAnonymousSurvey(responses: Record<string, unknown>) {
    return bargonjApiClient.post<{
      id: string;
      anonymousId: string;
      submittedAt: string;
      piiFieldsRemoved: boolean;
    }>(API_V1_ROUTES.qa.pilotSurveys, { responses });
  },

  listDecisions() {
    return bargonjApiClient.get<ServerPilotDecisionDto[]>(API_V1_ROUTES.qa.pilotDecisions);
  },

  createDecision(dto: {
    decision: ServerPilotDecisionDto['decision'];
    rationale: string;
  }) {
    return bargonjApiClient.post<ServerPilotDecisionDto>(API_V1_ROUTES.qa.pilotDecisions, dto);
  },
};
