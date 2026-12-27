import { useState } from 'react';
import { ChevronLeft, ShieldCheck } from 'lucide-react';
import { ADMIN_TAB_GROUPS, ADMIN_TABS, getRoleMeta } from '../config/navigation';
import type {
  AdminTabId,
  CampaignRecord,
  CampaignStatus,
  CompetitionRecord,
  CompetitionStatus,
  ContentStatus,
  ContentStoreState,
  GamificationConfig,
  LeaderboardRankingConfig,
  LeagueConfig,
  LearningMaterial,
  LearningPath,
  NumeralLocale,
  Product,
  ProductCategoryId,
  Question,
  TransactionDirection,
  UserRole,
} from '../types/domain';
import type {
  ActualCostEntry,
  ExtendedPilotConfig,
  IssueTriageMeta,
  PilotExecutionState,
  PilotParticipant,
  PilotReadinessCheck,
  PilotRolloutDecision,
} from '../types/pilot';
import type { FeedbackStatus, PilotConfig, QaStoreState, UatScenario } from '../types/qa';
import { canAccessAdmin, computeAdminKpis } from '../utils/adminLogic';
import { formatNumber } from '../utils/formatters';
import {
  AdminLearningDrawer,
  type LearningFormValues,
} from '../components/admin/AdminLearningDrawer';
import {
  AdminProductDrawer,
  type ProductFormValues,
} from '../components/admin/AdminProductDrawer';
import {
  AdminQuestionDrawer,
  type QuestionFormValues,
} from '../components/admin/AdminQuestionDrawer';
import { QuestionPreviewDrawer } from '../components/admin/QuestionPreviewDrawer';
import { RoleSwitcher } from '../components/admin/RoleSwitcher';
import { AdminActivitySection } from '../components/admin/sections/AdminActivitySection';
import { AdminCategoriesSection } from '../components/admin/sections/AdminCategoriesSection';
import { AdminAnalyticsSection } from '../components/admin/sections/AdminAnalyticsSection';
import { AdminCmsImportExportSection } from '../components/admin/sections/AdminCmsImportExportSection';
import { AdminGamificationOpsSection } from '../components/admin/sections/AdminGamificationOpsSection';
import { AdminCompetitionsSection } from '../components/admin/sections/AdminCompetitionsSection';
import { AdminEmployeesSection } from '../components/admin/sections/AdminEmployeesSection';

import { AdminGamificationSection } from '../components/admin/sections/AdminGamificationSection';
import { AdminLearningSection } from '../components/admin/sections/AdminLearningSection';
import { AdminMediaSection } from '../components/admin/sections/AdminMediaSection';
import { AdminOrganizationSection } from '../components/admin/sections/AdminOrganizationSection';
import { AdminOverviewSection } from '../components/admin/sections/AdminOverviewSection';
import { AdminPlatformConsoleSection } from '../components/admin/sections/AdminPlatformConsoleSection';
import { AdminProductsSection } from '../components/admin/sections/AdminProductsSection';
import { AdminQaPilotSection } from '../components/admin/sections/AdminQaPilotSection';
import { AdminQuestionsSection } from '../components/admin/sections/AdminQuestionsSection';
import { AdminReviewSection } from '../components/admin/sections/AdminReviewSection';
import { PermissionDeniedState } from '../components/ui/StatePrimitives';

interface AdminPageProps {
  store: ContentStoreState;
  activeTab: AdminTabId;
  numeralLocale: NumeralLocale;
  onSelectTab: (tab: AdminTabId) => void;
  onChangeRole: (role: UserRole) => void;
  onSaveProduct: (values: ProductFormValues, existingId?: string) => void;
  onProductStatus: (product: Product, nextStatus: ContentStatus, comment?: string) => void;
  onSaveQuestion: (values: QuestionFormValues, existingId?: string) => void;
  onQuestionStatus: (question: Question, nextStatus: ContentStatus, comment?: string) => void;
  onDuplicateQuestion: (question: Question) => void;
  onSaveLearning: (values: LearningFormValues, existingId?: string) => void;
  onLearningStatus: (material: LearningMaterial, nextStatus: ContentStatus, comment?: string) => void;
  onUpdateCategory: (categoryId: ProductCategoryId, titleFa: string, description: string) => void;
  onToggleSourceRequirement: (value: boolean) => void;
  onResetCmsData: () => void;
  currentCoinBalance?: number;
  onUpdateGamificationConfig?: (next: GamificationConfig, logNote: string) => void;
  onManualCoinAdjustment?: (params: {
    direction: TransactionDirection;
    amount: number;
    reason: string;
  }) => void;
  onSaveCompetition?: (
    comp: Omit<CompetitionRecord, 'id' | 'joinedUserIds' | 'joinedTeamIds' | 'participants'>,
    existingId?: string
  ) => void;
  onUpdateCompetitionStatus?: (compId: string, nextStatus: CompetitionStatus) => void;
  onSaveCampaign?: (
    campaign: Omit<CampaignRecord, 'id' | 'joinedUserIds' | 'baseParticipantsCount' | 'baseCompletedActivitiesCount' | 'baseAverageAccuracy' | 'baseTopPerformers'>,
    existingId?: string
  ) => void;
  onUpdateCampaignStatus?: (campaignId: string, nextStatus: CampaignStatus) => void;
  onRemoveTeam?: (teamId: string) => void;
  onUpdateRankingConfig?: (next: LeaderboardRankingConfig) => void;
  onUpdateLeagueConfig?: (next: LeagueConfig) => void;
  qaState?: QaStoreState;
  appDataMode?: 'demo' | 'production';
  publishedProductsCount?: number;
  eligibleQuestionsCount?: number;
  completedLearningCount?: number;
  averageAccuracyPercent?: number;
  masteredProductsCount?: number;
  onUpdateUatScenario?: (updated: UatScenario) => void;
  onUpdatePilotConfig?: (next: PilotConfig) => void;
  onUpdateFeedbackReport?: (params: {
    id: string;
    status: FeedbackStatus;
    assignedTo?: string;
    adminResponse?: string;
  }) => void;
  pilotState?: PilotExecutionState;
  learningPaths?: LearningPath[];
  onUpdatePilotCheck?: (updated: PilotReadinessCheck) => void;
  onSaveExtendedPilotConfig?: (next: ExtendedPilotConfig) => void;
  onActivatePilot?: () => void;
  onAddParticipant?: (p: PilotParticipant) => void;
  onUpdateParticipant?: (updated: PilotParticipant) => void;
  onUpdateIssueMeta?: (reportId: string, meta: IssueTriageMeta) => void;
  onAddActualCost?: (entry: ActualCostEntry) => void;
  onSaveRolloutDecision?: (decision: PilotRolloutDecision) => void;
  onOpenEmployeeAssessment?: () => void;
}

export function AdminPage({
  store,
  activeTab,
  numeralLocale,
  onSelectTab,
  onChangeRole,
  onSaveProduct,
  onProductStatus,
  onSaveQuestion,
  onQuestionStatus,
  onDuplicateQuestion,
  onSaveLearning,
  onLearningStatus,
  onUpdateCategory,
  onToggleSourceRequirement,
  onResetCmsData,
  currentCoinBalance = 0,
  onUpdateGamificationConfig,
  onManualCoinAdjustment,
  onSaveCompetition,
  onUpdateCompetitionStatus,
  onSaveCampaign,
  onUpdateCampaignStatus,
  onRemoveTeam,
  onUpdateRankingConfig,
  onUpdateLeagueConfig,
  qaState,
  appDataMode = 'demo',
  publishedProductsCount = 0,
  eligibleQuestionsCount = 0,
  completedLearningCount = 0,
  averageAccuracyPercent = 0,
  masteredProductsCount = 0,
  onUpdateUatScenario,
  onUpdatePilotConfig,
  onUpdateFeedbackReport,
  pilotState,
  learningPaths = [],
  onUpdatePilotCheck,
  onSaveExtendedPilotConfig,
  onActivatePilot,
  onAddParticipant,
  onUpdateParticipant,
  onUpdateIssueMeta,
  onAddActualCost,
  onSaveRolloutDecision,
  onOpenEmployeeAssessment,
}: AdminPageProps) {
  const [productDrawer, setProductDrawer] = useState<{ open: boolean; item: Product | null }>({
    open: false,
    item: null,
  });
  const [questionDrawer, setQuestionDrawer] = useState<{ open: boolean; item: Question | null }>({
    open: false,
    item: null,
  });
  const [learningDrawer, setLearningDrawer] = useState<{
    open: boolean;
    item: LearningMaterial | null;
  }>({ open: false, item: null });
  const [previewState, setPreviewState] = useState<{
    question: Question | null;
    reviewMode: boolean;
  }>({ question: null, reviewMode: false });

  const kpis = computeAdminKpis(store);
  const roleMeta = getRoleMeta(store.activeRole);
  const isStrictProduction = appDataMode === 'production';

  // Strict RBAC guard for Employee role
  if (!canAccessAdmin(store.activeRole)) {
    return (
      <PermissionDeniedState
        title="دسترسی به پنل مدیریت محدود است"
        description={`شما با نقش «${roleMeta.shortLabelFa}» وارد شده‌اید و مجوز دسترسی به پنل مدیریت را ندارید.`}
        action={
          !isStrictProduction ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface-subtle p-4">
              <span className="text-xs font-bold text-ink-primary">
                تغییر نقش نمایشی برای آزمایش دسترسی (قابلیت دمو):
              </span>
              <RoleSwitcher activeRole={store.activeRole} onChangeRole={onChangeRole} />
            </div>
          ) : undefined
        }
      />
    );
  }

  const activeTabMeta = ADMIN_TABS.find((t) => t.id === activeTab) ?? ADMIN_TABS[0];
  const activeGroupId = activeTabMeta.group;
  const activeGroupMeta =
    ADMIN_TAB_GROUPS.find((g) => g.id === activeGroupId) ?? ADMIN_TAB_GROUPS[0];
  const activeGroupTabs = ADMIN_TABS.filter((tab) => tab.group === activeGroupId);

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Compact Enterprise 2-Tier Admin Header & Navigation */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <nav
                aria-label="مسیر پنل مدیریت"
                className="flex flex-wrap items-center gap-1 text-[11px] text-ink-muted"
              >
                <span>مدیریت</span>
                <ChevronLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{activeGroupMeta.label}</span>
                <ChevronLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="font-semibold text-ink-primary">{activeTabMeta.label}</span>
              </nav>
              <h2 className="mt-0.5 text-base font-extrabold text-ink-primary">
                {activeTabMeta.label}
              </h2>
              <p className="mt-0.5 text-xs leading-6 text-ink-muted">
                {activeTabMeta.description}
              </p>
            </div>
          </div>

          {!isStrictProduction ? (
            <RoleSwitcher activeRole={store.activeRole} onChangeRole={onChangeRole} />
          ) : null}
        </div>

        {/* Tier 1: Primary Group Tabs (4 concise groups) */}
        <div
          className="mt-4 border-t border-border-hairline pt-3.5"
          role="tablist"
          aria-label="گروه‌های پنل مدیریت"
        >
          <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {ADMIN_TAB_GROUPS.map((group) => {
              const isGroupActive = group.id === activeGroupId;
              const groupPending = group.id === 'content' ? kpis.totalPendingQueue : 0;
              const firstTabOfGroup = ADMIN_TABS.find((t) => t.group === group.id);
              return (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  aria-selected={isGroupActive}
                  onClick={() => {
                    if (firstTabOfGroup && !isGroupActive) {
                      onSelectTab(firstTabOfGroup.id);
                    }
                  }}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    isGroupActive
                      ? 'bg-ink-primary text-white'
                      : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF] hover:text-ink-primary'
                  }`}
                >
                  <span>{group.label}</span>
                  {groupPending > 0 ? (
                    <span
                      className={`tabular-nums rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        isGroupActive
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-warm-100 text-amber-warm-700'
                      }`}
                    >
                      {formatNumber(groupPending, numeralLocale)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tier 2: Sub-tabs for the active group ONLY */}
        {activeGroupTabs.length > 1 ? (
          <div
            className="mt-2.5 flex flex-nowrap gap-1.5 overflow-x-auto border-t border-border-hairline/70 pt-2.5 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="tablist"
            aria-label={`زیربخش‌های ${activeGroupMeta.label}`}
          >
            {activeGroupTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const showCount = tab.id === 'review' && kpis.totalPendingQueue > 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-crimson-50 text-crimson-700 ring-1 ring-crimson-200/80'
                      : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary'
                  }`}
                >
                  <span>{tab.label}</span>
                  {showCount ? (
                    <span className="tabular-nums rounded-md bg-amber-warm-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-warm-700">
                      {formatNumber(kpis.totalPendingQueue, numeralLocale)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Active Admin Section */}
      {activeTab === 'overview' ? (
        <AdminOverviewSection
          store={store}
          activeRole={store.activeRole}
          numeralLocale={numeralLocale}
          onSelectTab={onSelectTab}
          onOpenNewProduct={() => setProductDrawer({ open: true, item: null })}
          onOpenNewQuestion={() => setQuestionDrawer({ open: true, item: null })}
          onOpenNewLearning={() => setLearningDrawer({ open: true, item: null })}
          onToggleSourceRequirement={onToggleSourceRequirement}
        />
      ) : null}

      {activeTab === 'products' ? (
        <AdminProductsSection
          products={store.products}
          categories={store.categories}
          activeRole={store.activeRole}
          numeralLocale={numeralLocale}
          onAddProduct={() => setProductDrawer({ open: true, item: null })}
          onEditProduct={(item) => setProductDrawer({ open: true, item })}
          onStatusChange={onProductStatus}
          onRequestReject={() => onSelectTab('review')}
        />
      ) : null}

      {activeTab === 'questions' ? (
        <AdminQuestionsSection
          questions={store.questions}
          products={store.products}
          activeRole={store.activeRole}
          numeralLocale={numeralLocale}
          onAddQuestion={() => setQuestionDrawer({ open: true, item: null })}
          onEditQuestion={(item) => setQuestionDrawer({ open: true, item })}
          onPreviewQuestion={(q) => setPreviewState({ question: q, reviewMode: false })}
          onDuplicateQuestion={onDuplicateQuestion}
          onSubmitQuestion={(q) => onQuestionStatus(q, 'Pending Review')}
          onArchiveQuestion={(q) => onQuestionStatus(q, 'Archived')}
        />
      ) : null}

      {activeTab === 'learning' ? (
        <AdminLearningSection
          materials={store.learningMaterials}
          products={store.products}
          activeRole={store.activeRole}
          numeralLocale={numeralLocale}
          onAddMaterial={() => setLearningDrawer({ open: true, item: null })}
          onEditMaterial={(item) => setLearningDrawer({ open: true, item })}
          onStatusChange={onLearningStatus}
        />
      ) : null}

      {activeTab === 'review' ? (
        <AdminReviewSection
          products={store.products}
          questions={store.questions}
          learningMaterials={store.learningMaterials}
          activeRole={store.activeRole}
          onPreviewQuestion={(q, reviewMode) => setPreviewState({ question: q, reviewMode })}
          onProductStatus={onProductStatus}
          onQuestionStatus={onQuestionStatus}
          onLearningStatus={onLearningStatus}
        />
      ) : null}

      {activeTab === 'categories' ? (
        <AdminCategoriesSection
          categories={store.categories}
          products={store.products}
          questions={store.questions}
          activeRole={store.activeRole}
          numeralLocale={numeralLocale}
          onUpdateCategory={onUpdateCategory}
          onResetCmsData={onResetCmsData}
        />
      ) : null}

      {activeTab === 'gamification' && onUpdateGamificationConfig && onManualCoinAdjustment ? (
        <AdminGamificationSection
          config={store.gamificationConfig}
          currentBalance={currentCoinBalance}
          activeRole={store.activeRole}
          numeralLocale={numeralLocale}
          onUpdateConfig={onUpdateGamificationConfig}
          onManualAdjustment={onManualCoinAdjustment}
        />
      ) : null}

      {activeTab === 'competitions' &&
      onSaveCompetition &&
      onUpdateCompetitionStatus &&
      onSaveCampaign &&
      onUpdateCampaignStatus &&
      onRemoveTeam &&
      onUpdateRankingConfig &&
      onUpdateLeagueConfig ? (
        <AdminCompetitionsSection
          store={store.competitionStore}
          categories={store.categories}
          activeRole={store.activeRole}
          numeralLocale={numeralLocale}
          onSaveCompetition={onSaveCompetition}
          onUpdateCompetitionStatus={onUpdateCompetitionStatus}
          onSaveCampaign={onSaveCampaign}
          onUpdateCampaignStatus={onUpdateCampaignStatus}
          onRemoveTeam={onRemoveTeam}
          onUpdateRankingConfig={onUpdateRankingConfig}
          onUpdateLeagueConfig={onUpdateLeagueConfig}
        />
      ) : null}

      {activeTab === 'firebase' ? (
        <div className="space-y-6">
          <AdminPlatformConsoleSection
            appDataMode={appDataMode}
            numeralLocale={numeralLocale}
          />
          <AdminOrganizationSection />
          <AdminEmployeesSection />
          <AdminMediaSection />
          <AdminCmsImportExportSection />
          <AdminGamificationOpsSection />
          <AdminAnalyticsSection />
          <div className="rounded-2xl border border-border-hairline bg-surface p-5 text-sm text-ink-secondary">
            <h3 className="text-base font-bold text-ink-primary">
              استقرار مستقل (<span className="ltr-inline">PostgreSQL + NestJS</span>)
            </h3>
            <p className="mt-1.5 leading-relaxed">
              محیط Production به‌صورت کامل و مستقل روی PostgreSQL، Redis و API نسخه‌بندی‌شده NestJS اجرا می‌شود و هیچ وابستگی اجرایی به سرویس‌های ابری خارجی ندارد.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              برای مهاجرت یک‌باره داده‌های قدیمی، اسکریپت مستقل{' '}
              <code className="ltr-inline rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">
                backend/scripts/migrate-firebase-to-postgres.ts
              </code>{' '}
              را از خط فرمان سرور اجرا کنید.
            </p>
          </div>
        </div>
      ) : null}

      {activeTab === 'qa' &&
      qaState &&
      onUpdateUatScenario &&
      onUpdatePilotConfig &&
      onUpdateFeedbackReport ? (
        <AdminQaPilotSection
          qaState={qaState}
          activeRole={store.activeRole}
          numeralLocale={numeralLocale}
          appDataMode={appDataMode}
          publishedProductsCount={publishedProductsCount}
          eligibleQuestionsCount={eligibleQuestionsCount}
          completedLearningCount={completedLearningCount}
          averageAccuracyPercent={averageAccuracyPercent}
          masteredProductsCount={masteredProductsCount}
          onUpdateUatScenario={onUpdateUatScenario}
          onUpdatePilotConfig={onUpdatePilotConfig}
          onUpdateFeedbackReport={onUpdateFeedbackReport}
          pilotState={pilotState}
          products={store.products.filter((p) => p.contentStatus === 'Published')}
          categories={store.categories}
          learningPaths={learningPaths}
          competitions={store.competitionStore.competitions}
          actorName={roleMeta.actorName}
          onUpdatePilotCheck={onUpdatePilotCheck}
          onSaveExtendedPilotConfig={onSaveExtendedPilotConfig}
          onActivatePilot={onActivatePilot}
          onAddParticipant={onAddParticipant}
          onUpdateParticipant={onUpdateParticipant}
          onUpdateIssueMeta={onUpdateIssueMeta}
          onAddActualCost={onAddActualCost}
          onSaveRolloutDecision={onSaveRolloutDecision}
          onOpenEmployeeAssessment={onOpenEmployeeAssessment}
        />
      ) : null}

      {activeTab === 'activity' ? <AdminActivitySection entries={store.activityLog} /> : null}

      {/* Drawers */}
      {productDrawer.open ? (
        <AdminProductDrawer
          product={productDrawer.item}
          categories={store.categories}
          activeRole={store.activeRole}
          onClose={() => setProductDrawer({ open: false, item: null })}
          onSave={(values, existingId) => {
            onSaveProduct(values, existingId);
            setProductDrawer({ open: false, item: null });
          }}
        />
      ) : null}

      {questionDrawer.open ? (
        <AdminQuestionDrawer
          question={questionDrawer.item}
          products={store.products}
          categories={store.categories}
          requireSourceVerification={store.requireSourceVerification}
          onClose={() => setQuestionDrawer({ open: false, item: null })}
          onSave={(values, existingId) => {
            onSaveQuestion(values, existingId);
            setQuestionDrawer({ open: false, item: null });
          }}
        />
      ) : null}

      {learningDrawer.open ? (
        <AdminLearningDrawer
          material={learningDrawer.item}
          products={store.products}
          categories={store.categories}
          onClose={() => setLearningDrawer({ open: false, item: null })}
          onSave={(values, existingId) => {
            onSaveLearning(values, existingId);
            setLearningDrawer({ open: false, item: null });
          }}
        />
      ) : null}

      <QuestionPreviewDrawer
        question={previewState.question}
        product={store.products.find((p) => p.id === previewState.question?.relatedProductId)}
        activeRole={store.activeRole}
        reviewMode={previewState.reviewMode}
        onClose={() => setPreviewState({ question: null, reviewMode: false })}
        onApprove={(qId) => {
          const found = store.questions.find((q) => q.id === qId);
          if (found) onQuestionStatus(found, 'Approved');
        }}
        onReject={(qId, comment) => {
          const found = store.questions.find((q) => q.id === qId);
          if (found) onQuestionStatus(found, 'Draft', comment);
        }}
        onPublish={(qId) => {
          const found = store.questions.find((q) => q.id === qId);
          if (found) onQuestionStatus(found, 'Published');
        }}
      />
    </div>
  );
}
