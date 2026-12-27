/**
 * Independent QA & Pilot Execution domain controller hook.
 * Production/API mode routes ALL operations strictly to NestJS /api/v1/qa/*.
 * Zero Firebase dependencies. Zero optimistic fake-success toasts on failed API calls.
 */
import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { ToastMessage } from '../../components/admin/ToastBanner';
import { qaPilotClient } from '../../services/api/qaPilotClient';
import { ApiClientError } from '../../services/api/apiClient';
import type {
  ActualCostEntry,
  ExtendedPilotConfig,
  IssueTriageMeta,
  PilotAssessmentAttempt,
  PilotExecutionState,
  PilotParticipant,
  PilotReadinessCheck,
  PilotRolloutDecision,
  PilotSurveyResponse,
} from '../../types/pilot';
import type {
  FeedbackReport,
  FeedbackStatus,
  PilotConfig,
  QaStoreState,
  UatScenario,
} from '../../types/qa';
import { evaluateReadinessGate, recordAssessmentSafely } from '../../utils/pilotEngine';

interface UseQaPilotDomainActionsParams {
  appMode: 'demo' | 'production';
  authUserUid: string | null;
  qaState: QaStoreState;
  setQaState: Dispatch<SetStateAction<QaStoreState>>;
  pilotState: PilotExecutionState;
  setPilotState: Dispatch<SetStateAction<PilotExecutionState>>;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

function toServerFeedbackStatus(
  status: FeedbackStatus
): 'new' | 'triaged' | 'in_progress' | 'resolved' | 'closed' {
  if (status === 'in_review' || status === 'assigned') return 'in_progress';
  if (status === 'resolved') return 'resolved';
  if (status === 'wont_fix') return 'closed';
  return 'new';
}

function toServerUatStatus(
  status: UatScenario['status']
): 'pending' | 'passed' | 'failed' | 'blocked' {
  if (status === 'pass') return 'passed';
  if (status === 'fail') return 'failed';
  if (status === 'blocked') return 'blocked';
  return 'pending';
}

function toServerDecision(
  decision: PilotRolloutDecision['decision'] | string
): 'hold' | 'extend_pilot' | 'approve_public_launch' | 'approve_real_rewards' | 'rollback' {
  if (decision === 'expand' || decision === 'approve_public_launch') return 'approve_public_launch';
  if (decision === 'approve_real_rewards') return 'approve_real_rewards';
  if (decision === 'extend' || decision === 'extend_pilot') return 'extend_pilot';
  if (decision === 'rollback') return 'rollback';
  return 'hold';
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useQaPilotDomainActions({
  appMode,
  authUserUid,
  qaState,
  setQaState,
  pilotState,
  setPilotState,
  showToast,
}: UseQaPilotDomainActionsParams) {
  const isProdApi = appMode === 'production';

  const requireAuth = useCallback((): boolean => {
    if (isProdApi && !authUserUid) {
      showToast('برای ثبت این عملیات در سرور، ابتدا وارد حساب کاربری شوید.', 'error');
      return false;
    }
    return true;
  }, [authUserUid, isProdApi, showToast]);

  const handleSubmitFeedback = useCallback(
    async (report: FeedbackReport) => {
      if (isProdApi) {
        if (!requireAuth()) return;
        try {
          const res = await qaPilotClient.createFeedback({
            title: report.description.slice(0, 80) || report.category,
            description: report.description,
            severity: report.category === 'technical' ? 'high' : 'medium',
            moduleKey: report.category,
          });
          setQaState((prev) => ({
            ...prev,
            feedbackReports: [{ ...report, id: res.data.id }, ...prev.feedbackReports],
          }));
          showToast('گزارش بازخورد شما در دیتابیس ثبت شد.', 'success');
        } catch (err) {
          showToast(errorMessage(err, 'ثبت بازخورد در سرور ناموفق بود.'), 'error');
        }
        return;
      }

      setQaState((prev) => ({
        ...prev,
        feedbackReports: [report, ...prev.feedbackReports],
      }));
      showToast('گزارش بازخورد (حالت نمایشی) ثبت شد.', 'success');
    },
    [isProdApi, requireAuth, setQaState, showToast]
  );

  const handleUpdateFeedbackReport = useCallback(
    async (params: {
      id: string;
      status: FeedbackStatus;
      assignedTo?: string;
      adminResponse?: string;
    }) => {
      if (isProdApi) {
        if (!requireAuth()) return;
        try {
          await qaPilotClient.updateFeedbackStatus(
            params.id,
            toServerFeedbackStatus(params.status),
            params.adminResponse
          );
          setQaState((prev) => ({
            ...prev,
            feedbackReports: prev.feedbackReports.map((item) =>
              item.id === params.id
                ? {
                    ...item,
                    status: params.status,
                    assignedTo: params.assignedTo,
                    adminResponse: params.adminResponse,
                  }
                : item
            ),
          }));
          showToast('وضعیت گزارش بازخورد در سرور به‌روزرسانی شد.', 'success');
        } catch (err) {
          showToast(errorMessage(err, 'به‌روزرسانی بازخورد ناموفق بود.'), 'error');
        }
        return;
      }

      setQaState((prev) => ({
        ...prev,
        feedbackReports: prev.feedbackReports.map((item) =>
          item.id === params.id
            ? {
                ...item,
                status: params.status,
                assignedTo: params.assignedTo,
                adminResponse: params.adminResponse,
              }
            : item
        ),
      }));
      showToast('وضعیت گزارش بازخورد به‌روزرسانی شد.', 'success');
    },
    [isProdApi, requireAuth, setQaState, showToast]
  );

  const handleUpdateUatScenario = useCallback(
    async (updated: UatScenario) => {
      if (isProdApi) {
        if (!requireAuth()) return;
        try {
          await qaPilotClient.updateUatScenario(updated.id, {
            status: toServerUatStatus(updated.status),
            notes: updated.actualResult || undefined,
          });
          setQaState((prev) => ({
            ...prev,
            uatScenarios: prev.uatScenarios.map((s) => (s.id === updated.id ? updated : s)),
          }));
          showToast('وضعیت سناریو UAT در سرور ذخیره شد.', 'success');
        } catch (err) {
          showToast(errorMessage(err, 'ذخیره سناریو UAT در سرور ناموفق بود.'), 'error');
        }
        return;
      }

      setQaState((prev) => ({
        ...prev,
        uatScenarios: prev.uatScenarios.map((s) => (s.id === updated.id ? updated : s)),
      }));
    },
    [isProdApi, requireAuth, setQaState, showToast]
  );

  const handleUpdatePilotConfig = useCallback(
    async (next: PilotConfig) => {
      if (isProdApi) {
        if (!requireAuth()) return;
        try {
          await qaPilotClient.updatePilotConfig({
            name: next.name,
            settings: {
              startDateIso: next.startDateIso,
              endDateIso: next.endDateIso,
              participatingUnits: next.participatingUnits,
              invitedEmployeesCount: next.invitedEmployeesCount,
              objectives: next.objectives,
              assignedScenarioIds: next.assignedScenarioIds,
              feedbackCollectionEnabled: next.feedbackCollectionEnabled,
            },
            changeReason: 'به‌روزرسانی پیکربندی پایلوت از پنل مدیریت',
          });
          setQaState((prev) => ({ ...prev, pilotConfig: next }));
          showToast('تنظیمات برنامه پایلوت در سرور ذخیره شد.', 'success');
        } catch (err) {
          showToast(errorMessage(err, 'ذخیره پیکربندی پایلوت ناموفق بود.'), 'error');
        }
        return;
      }

      setQaState((prev) => ({ ...prev, pilotConfig: next }));
      showToast('تنظیمات برنامه پایلوت ذخیره شد.', 'success');
    },
    [isProdApi, requireAuth, setQaState, showToast]
  );

  const handleUpdatePilotCheck = useCallback(
    async (updated: PilotReadinessCheck) => {
      if (isProdApi) {
        if (!requireAuth()) return;
        try {
          await qaPilotClient.updateReadinessCheck(updated.id, {
            title: updated.titleFa,
            passed: updated.status === 'verified',
          });
          setPilotState((prev) => ({
            ...prev,
            readinessChecks: prev.readinessChecks.map((c) => (c.id === updated.id ? updated : c)),
          }));
          showToast('وضعیت چک‌لیست آمادگی در سرور ذخیره شد.', 'success');
        } catch (err) {
          showToast(errorMessage(err, 'ثبت وضعیت چک‌لیست در سرور ناموفق بود.'), 'error');
        }
        return;
      }

      setPilotState((prev) => ({
        ...prev,
        readinessChecks: prev.readinessChecks.map((c) => (c.id === updated.id ? updated : c)),
      }));
      showToast('وضعیت چک‌لیست آمادگی پایلوت به‌روزرسانی شد.', 'success');
    },
    [isProdApi, requireAuth, setPilotState, showToast]
  );

  const handleSaveExtendedPilotConfig = useCallback(
    async (next: ExtendedPilotConfig) => {
      if (isProdApi) {
        if (!requireAuth()) return;
        try {
          await qaPilotClient.updatePilotConfig({
            name: next.name,
            settings: {
              startDateIso: next.startDateIso,
              endDateIso: next.endDateIso,
              participatingUnits: next.participatingUnits,
              targetParticipantsCount: next.targetParticipantsCount,
              objectives: next.objectives,
              realRewardsEnabled: next.realRewardsEnabled,
              assignedScenarioIds: qaState.pilotConfig.assignedScenarioIds,
              feedbackCollectionEnabled: qaState.pilotConfig.feedbackCollectionEnabled,
            },
            changeReason: 'به‌روزرسانی معیارهای موفقیت پایلوت',
          });
          setPilotState((prev) => ({
            ...prev,
            config: { ...next, lastUpdatedIso: new Date().toISOString().slice(0, 10) },
          }));
          showToast('پیکربندی و معیارهای موفقیت پایلوت در سرور ذخیره شد.', 'success');
        } catch (err) {
          showToast(errorMessage(err, 'ذخیره پیکربندی پایلوت در سرور ناموفق بود.'), 'error');
        }
        return;
      }

      setPilotState((prev) => ({
        ...prev,
        config: { ...next, lastUpdatedIso: new Date().toISOString().slice(0, 10) },
      }));
      showToast('پیکربندی و معیارهای موفقیت پایلوت ذخیره شد.', 'success');
    },
    [isProdApi, qaState.pilotConfig.assignedScenarioIds, qaState.pilotConfig.feedbackCollectionEnabled, requireAuth, setPilotState, showToast]
  );

  const handleActivatePilot = useCallback(async () => {
    if (isProdApi) {
      if (!requireAuth()) return;
      try {
        await qaPilotClient.activatePilot();
        setPilotState((prev) => ({
          ...prev,
          config: {
            ...prev.config,
            status: 'active',
            lastUpdatedIso: new Date().toISOString().slice(0, 10),
          },
        }));
        showToast('پایلوت پس از تأیید سرور و عبور از Readiness Gate فعال شد.', 'success');
      } catch (err) {
        showToast(errorMessage(err, 'فعال‌سازی پایلوت توسط سرور مسدود شد.'), 'error');
      }
      return;
    }

    const gate = evaluateReadinessGate(
      pilotState.readinessChecks,
      pilotState.config.realRewardsEnabled
    );
    if (!gate.canActivate) {
      showToast(
        `فعال‌سازی مسدود است: ${gate.blockingChecks.length} مورد از دروازه آمادگی هنوز تأیید نشده‌اند.`,
        'error'
      );
      return;
    }
    setPilotState((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        status: 'active',
        lastUpdatedIso: new Date().toISOString().slice(0, 10),
      },
    }));
    showToast('پایلوت پس از تأیید کامل دروازه آمادگی فعال شد.', 'success');
  }, [isProdApi, pilotState.config.realRewardsEnabled, pilotState.readinessChecks, requireAuth, setPilotState, showToast]);

  const handleAddParticipant = useCallback(
    async (participant: PilotParticipant) => {
      if (isProdApi) {
        if (participant.isSynthetic) {
          showToast('افزودن کاربر ساختگی در حالت عملیاتی مجاز نیست.', 'error');
          return;
        }
        if (!requireAuth()) return;
        try {
          const res = await qaPilotClient.enrollParticipant({
            configId: pilotState.config.id,
            userId: participant.id,
            cohort: participant.departmentLabel || 'pilot-default',
          });
          setPilotState((prev) => ({
            ...prev,
            participants: [{ ...participant, id: res.data.userId }, ...prev.participants],
          }));
          showToast(`شرکت‌کننده «${participant.displayName}» در دیتابیس ثبت شد.`, 'success');
        } catch (err) {
          showToast(errorMessage(err, 'ثبت شرکت‌کننده در سرور ناموفق بود.'), 'error');
        }
        return;
      }

      setPilotState((prev) => ({
        ...prev,
        participants: [participant, ...prev.participants],
      }));
      showToast(`شرکت‌کننده «${participant.displayName}» ثبت شد.`, 'success');
    },
    [isProdApi, pilotState.config.id, requireAuth, setPilotState, showToast]
  );

  const handleUpdateParticipant = useCallback(
    async (updated: PilotParticipant) => {
      if (isProdApi) {
        if (updated.isSynthetic) {
          showToast('ویرایش کاربر ساختگی در حالت عملیاتی مجاز نیست.', 'error');
          return;
        }
        if (!requireAuth()) return;
        try {
          await qaPilotClient.enrollParticipant({
            configId: pilotState.config.id,
            userId: updated.id,
            cohort: updated.departmentLabel || 'pilot-default',
          });
          setPilotState((prev) => ({
            ...prev,
            participants: prev.participants.map((p) => (p.id === updated.id ? updated : p)),
          }));
        } catch (err) {
          showToast(errorMessage(err, 'به‌روزرسانی شرکت‌کننده در سرور ناموفق بود.'), 'error');
        }
        return;
      }

      setPilotState((prev) => ({
        ...prev,
        participants: prev.participants.map((p) => (p.id === updated.id ? updated : p)),
      }));
    },
    [isProdApi, pilotState.config.id, requireAuth, setPilotState, showToast]
  );

  const handleSubmitPilotAssessment = useCallback(
    (
      attempt: PilotAssessmentAttempt,
      rawAnswers?: Record<string, string>
    ): { saved: boolean; error?: string } => {
      if (isProdApi) {
        if (!authUserUid) {
          return { saved: false, error: 'برای ثبت آزمون باید وارد حساب کاربری شوید.' };
        }
        if (!rawAnswers || Object.keys(rawAnswers).length === 0) {
          return {
            saved: false,
            error: 'در حالت عملیاتی امتیاز عددی از مرورگر پذیرفته نمی‌شود؛ پاسخ‌های واقعی سؤال‌ها باید ارسال شوند.',
          };
        }
        void qaPilotClient
          .submitAssessment({
            phase: attempt.phase === 'baseline' ? 'pre' : 'post',
            answers: rawAnswers,
          })
          .then((res) => {
            setPilotState((prev) => ({
              ...prev,
              assessmentAttempts: [
                { ...attempt, id: res.data.id, scorePercent: res.data.score },
                ...prev.assessmentAttempts,
              ],
            }));
            showToast('پاسخ آزمون روی سرور تصحیح و با موفقیت ثبت شد.', 'success');
          })
          .catch((err) => {
            showToast(errorMessage(err, 'ثبت آزمون در سرور ناموفق بود.'), 'error');
          });
        return { saved: true };
      }

      const outcome = recordAssessmentSafely(pilotState.assessmentAttempts, attempt);
      if (!outcome.saved) {
        return { saved: false, error: outcome.error };
      }
      setPilotState((prev) => ({
        ...prev,
        assessmentAttempts: outcome.attempts,
      }));
      showToast(
        attempt.phase === 'baseline' ? 'آزمون پایه (حالت نمایشی) ثبت و قفل شد.' : 'نتیجه آزمون ثبت شد.',
        'success'
      );
      return { saved: true };
    },
    [authUserUid, isProdApi, pilotState.assessmentAttempts, setPilotState, showToast]
  );

  const handleSubmitPilotSurvey = useCallback(
    async (response: PilotSurveyResponse) => {
      if (isProdApi) {
        if (!requireAuth()) return;
        try {
          const {
            participantId: _ignored,
            ...anonymousResponses
          } = response as unknown as Record<string, unknown>;
          void _ignored;
          const res = await qaPilotClient.submitAnonymousSurvey(anonymousResponses);
          setPilotState((prev) => ({
            ...prev,
            surveyResponses: [{ ...response, id: res.data.anonymousId }, ...prev.surveyResponses],
          }));
          showToast('نظرسنجی ناشناس بدون اطلاعات هویتی در سرور ثبت شد.', 'success');
        } catch (err) {
          showToast(errorMessage(err, 'ارسال نظرسنجی به سرور ناموفق بود.'), 'error');
        }
        return;
      }

      setPilotState((prev) => ({
        ...prev,
        surveyResponses: [response, ...prev.surveyResponses],
      }));
      showToast(
        response.isAnonymous ? 'نظرسنجی ناشناس با موفقیت ثبت شد.' : 'نظرسنجی تجربه کاربر ثبت شد.',
        'success'
      );
    },
    [isProdApi, requireAuth, setPilotState, showToast]
  );

  const handleUpdateIssueMeta = useCallback(
    (reportId: string, meta: IssueTriageMeta) => {
      if (isProdApi) {
        showToast('متادیتای تریاژ محلی موقت است؛ وضعیت رسمی از طریق API گزارش‌ها ثبت می‌شود.', 'warning');
      }
      setPilotState((prev) => ({
        ...prev,
        issueMetaByReportId: { ...prev.issueMetaByReportId, [reportId]: meta },
      }));
    },
    [isProdApi, setPilotState, showToast]
  );

  const handleAddActualCost = useCallback(
    (entry: ActualCostEntry) => {
      if (isProdApi) {
        showToast('API ثبت صورت‌حساب مالی هنوز پیکربندی نشده است؛ این رکورد در دیتابیس ذخیره نشد.', 'warning');
        return;
      }
      setPilotState((prev) => ({
        ...prev,
        actualBillingEntries: [entry, ...prev.actualBillingEntries],
      }));
      showToast('صورت‌حساب نمایشی ثبت شد.', 'success');
    },
    [isProdApi, setPilotState, showToast]
  );

  const handleSaveRolloutDecision = useCallback(
    async (decision: PilotRolloutDecision) => {
      if (isProdApi) {
        if (!requireAuth()) return;
        try {
          await qaPilotClient.createDecision({
            decision: toServerDecision(decision.decision),
            rationale: decision.rationale || 'ثبت تصمیم نهایی از پنل مدیریت پایلوت',
          });
          setPilotState((prev) => ({
            ...prev,
            rolloutDecision: decision,
          }));
          showToast('تصمیم نهایی مدیر در سرور ثبت شد (بدون گسترش خودکار).', 'success');
        } catch (err) {
          showToast(errorMessage(err, 'ثبت تصمیم نهایی توسط سرور رد شد.'), 'error');
        }
        return;
      }

      setPilotState((prev) => ({
        ...prev,
        rolloutDecision: decision,
      }));
      showToast('تصمیم نهایی مدیر (حالت نمایشی) ثبت شد.', 'success');
    },
    [isProdApi, requireAuth, setPilotState, showToast]
  );

  return {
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
  };
}
