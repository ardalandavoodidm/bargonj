import { useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  Coins,
  FileCheck2,
  Settings2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  CompetitionRecord,
  LearningPath,
  NumeralLocale,
  Product,
  ProductCategory,
  UserRole,
} from '../../../types/domain';
import type { FeedbackReport } from '../../../types/qa';
import type {
  ActualCostEntry,
  ExtendedPilotConfig,
  IssueTriageMeta,
  PilotExecutionState,
  PilotParticipant,
  PilotReadinessCheck,
  PilotRolloutDecision,
} from '../../../types/pilot';
import {
  IssuesAndCostsPanel,
  PilotImpactDashboardPanel,
  ReportAndDecisionPanel,
} from './pilot/PilotAnalyticsAndRolloutPanels';
import {
  ParticipantsPanel,
  PilotConfigPanel,
  ReadinessGatePanel,
} from './pilot/PilotGateAndConfigPanels';

type PilotWorkspaceTab =
  | 'gate'
  | 'config'
  | 'participants'
  | 'dashboard'
  | 'issues_cost'
  | 'report';

interface AdminPilotExecutionSectionProps {
  pilotState: PilotExecutionState;
  feedbackReports: FeedbackReport[];
  products: Product[];
  categories: ProductCategory[];
  learningPaths: LearningPath[];
  competitions: CompetitionRecord[];
  activeRole: UserRole;
  actorName: string;
  appDataMode: 'demo' | 'production';
  numeralLocale: NumeralLocale;
  onUpdateCheck: (updated: PilotReadinessCheck) => void;
  onSaveConfig: (next: ExtendedPilotConfig) => void;
  onActivatePilot: () => void;
  onAddParticipant: (p: PilotParticipant) => void;
  onUpdateParticipant: (updated: PilotParticipant) => void;
  onUpdateIssueMeta: (reportId: string, meta: IssueTriageMeta) => void;
  onAddActualCost: (entry: ActualCostEntry) => void;
  onSaveRolloutDecision: (decision: PilotRolloutDecision) => void;
  onOpenEmployeeAssessment?: () => void;
}

export function AdminPilotExecutionSection({
  pilotState,
  feedbackReports,
  products,
  categories,
  learningPaths,
  competitions,
  activeRole,
  actorName,
  appDataMode,
  numeralLocale,
  onUpdateCheck,
  onSaveConfig,
  onActivatePilot,
  onAddParticipant,
  onUpdateParticipant,
  onUpdateIssueMeta,
  onAddActualCost,
  onSaveRolloutDecision,
  onOpenEmployeeAssessment,
}: AdminPilotExecutionSectionProps) {
  const [tab, setTab] = useState<PilotWorkspaceTab>('gate');
  const isAdmin = activeRole === 'admin';

  const tabs: Array<{ id: PilotWorkspaceTab; label: string; icon: typeof ShieldCheck }> = [
    { id: 'gate', label: 'دروازه آمادگی', icon: ShieldCheck },
    { id: 'config', label: 'پیکربندی و اهداف', icon: Settings2 },
    { id: 'participants', label: 'شرکت‌کنندگان', icon: Users },
    { id: 'dashboard', label: 'داشبورد اثربخشی', icon: BarChart3 },
    { id: 'issues_cost', label: 'مسائل و هزینه‌ها', icon: Coins },
    { id: 'report', label: 'گزارش و تصمیم نهایی', icon: FileCheck2 },
  ];

  return (
    <div className="space-y-4">
      {/* Safety Banner + Quick Assessment Trigger */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-warm-100 bg-amber-warm-50 p-3.5 text-xs text-amber-warm-700 sm:flex-row sm:items-center">
        <div>
          <strong>اجرای کنترل‌شده پایلوت:</strong> وضعیت پیش‌فرض در حالت{' '}
          <strong>برنامه‌ریزی</strong> باقی می‌ماند؛ هیچ دعوت‌نامه واقعی ارسال نمی‌شود و پاداش مالی فعال نیست.
        </div>
        {onOpenEmployeeAssessment ? (
          <button
            type="button"
            onClick={onOpenEmployeeAssessment}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl bg-surface px-3 font-bold text-ink-primary shadow-xs hover:bg-surface-subtle"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-crimson-600" aria-hidden="true" />
            <span>پیش‌نمایش آزمون و نظرسنجی</span>
          </button>
        ) : null}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-nowrap gap-1.5 overflow-x-auto rounded-2xl border border-border-hairline bg-surface p-2 lg:flex-wrap lg:overflow-visible">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-ink-primary text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF] hover:text-ink-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'gate' ? (
        <ReadinessGatePanel
          checks={pilotState.readinessChecks}
          config={pilotState.config}
          isAdmin={isAdmin}
          numeralLocale={numeralLocale}
          onUpdateCheck={onUpdateCheck}
          onAttemptActivate={onActivatePilot}
        />
      ) : null}

      {tab === 'config' ? (
        <PilotConfigPanel
          config={pilotState.config}
          products={products}
          learningPaths={learningPaths}
          competitions={competitions}
          isAdmin={isAdmin}
          actorName={actorName}
          numeralLocale={numeralLocale}
          onSaveConfig={onSaveConfig}
        />
      ) : null}

      {tab === 'participants' ? (
        <ParticipantsPanel
          participants={pilotState.participants}
          isAdmin={isAdmin}
          appDataMode={appDataMode}
          numeralLocale={numeralLocale}
          onAddParticipant={onAddParticipant}
          onUpdateParticipant={onUpdateParticipant}
        />
      ) : null}

      {tab === 'dashboard' ? (
        <PilotImpactDashboardPanel
          state={pilotState}
          products={products}
          categories={categories}
          appDataMode={appDataMode}
          numeralLocale={numeralLocale}
        />
      ) : null}

      {tab === 'issues_cost' ? (
        <IssuesAndCostsPanel
          reports={feedbackReports}
          metaByReportId={pilotState.issueMetaByReportId}
          actualEntries={pilotState.actualBillingEntries}
          isAdmin={isAdmin}
          numeralLocale={numeralLocale}
          onUpdateIssueMeta={onUpdateIssueMeta}
          onAddActualCost={onAddActualCost}
        />
      ) : null}

      {tab === 'report' ? (
        <ReportAndDecisionPanel
          state={pilotState}
          reports={feedbackReports}
          products={products}
          isAdmin={isAdmin}
          actorName={actorName}
          appDataMode={appDataMode}
          numeralLocale={numeralLocale}
          onSaveDecision={onSaveRolloutDecision}
        />
      ) : null}
    </div>
  );
}
