import { useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  Gauge,
  MessageSquareWarning,
  Rocket,
  ShieldAlert,
} from 'lucide-react';
import { AUDIT_DEFECTS } from '../../../data/qaSeedData';
import type {
  CompetitionRecord,
  LearningPath,
  NumeralLocale,
  Product,
  ProductCategory,
  UserRole,
} from '../../../types/domain';
import type {
  ActualCostEntry,
  ExtendedPilotConfig,
  IssueTriageMeta,
  PilotExecutionState,
  PilotParticipant,
  PilotReadinessCheck,
  PilotRolloutDecision,
} from '../../../types/pilot';
import type {
  FeedbackReport,
  FeedbackStatus,
  PilotConfig,
  QaStoreState,
  UatScenario,
  UatStatus,
} from '../../../types/qa';
import { formatNumber } from '../../../utils/formatters';
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
  computeLearningGain,
  computeUatSummary,
  estimateFirestoreScale,
  summarizeLearningSamples,
} from '../../../utils/qaEngine';
import { ProgressBar } from '../../ui/ProgressBar';
import { AdminPilotExecutionSection } from './AdminPilotExecutionSection';

type QaSubTab = 'audit' | 'uat' | 'pilot' | 'feedback' | 'scale';

interface AdminQaPilotSectionProps {
  qaState: QaStoreState;
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  appDataMode: 'demo' | 'production';
  publishedProductsCount: number;
  eligibleQuestionsCount: number;
  completedLearningCount: number;
  averageAccuracyPercent: number;
  masteredProductsCount: number;
  onUpdateUatScenario: (updated: UatScenario) => void;
  onUpdatePilotConfig: (next: PilotConfig) => void;
  onUpdateFeedbackReport: (params: {
    id: string;
    status: FeedbackStatus;
    assignedTo?: string;
    adminResponse?: string;
  }) => void;
  pilotState?: PilotExecutionState;
  products?: Product[];
  categories?: ProductCategory[];
  learningPaths?: LearningPath[];
  competitions?: CompetitionRecord[];
  actorName?: string;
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

const READINESS_AREAS: Array<{
  area: string;
  status: 'Passed' | 'Passed with limitations' | 'Requires External Configuration' | 'Not Tested';
  note: string;
}> = [
  { area: 'جریان‌های اصلی کارمند و بازی‌ها (Demo)', status: 'Passed', note: '۶۰ تست واحد و خط‌مشی آفلاین موفق؛ بررسی مرورگر دسکتاپ، تبلت و موبایل.' },
  { area: 'حاکمیت محتوا و حذف محصولات بایگانی‌شده', status: 'Passed', note: 'DEF-001 اصلاح شد و تست رگرسیون اضافه گردید؛ ایزوله‌سازی Production (DEF-002) انجام شد.' },
  { area: 'قوانین امنیتی Firestore (Syntax/Policy)', status: 'Passed with limitations', note: 'ESLint و Deploy انجام شد؛ تست زنده Emulator محلی هنوز اجرا نشده است.' },
  { area: 'آپلود فایل و قوانین Firebase Storage', status: 'Requires External Configuration', note: 'فرم‌های محصول و محتوای آموزشی به Storage متصل شدند؛ استقرار storage.rules و آزمایش زنده باقی مانده.' },
  { area: 'امتیازدهی و پاداش کاملاً سمت سرور', status: 'Requires External Configuration', note: 'اسکفولد Cloud Functions آماده است؛ نیازمند پلن Blaze و deploy است.' },
  { area: 'تست بار همزمان ۵۰۰ تا ۲٬۵۰۰ کاربر', status: 'Not Tested', note: 'مدل تحلیلی ظرفیت ارائه شده است؛ تست بار زنده روی staging اجرا نشده.' },
];

export function AdminQaPilotSection({
  qaState,
  activeRole,
  numeralLocale,
  appDataMode,
  publishedProductsCount,
  eligibleQuestionsCount,
  completedLearningCount,
  averageAccuracyPercent,
  masteredProductsCount,
  onUpdateUatScenario,
  onUpdateFeedbackReport,
  pilotState,
  products = [],
  categories = [],
  learningPaths = [],
  competitions = [],
  actorName = 'مدیر ارشد',
  onUpdatePilotCheck,
  onSaveExtendedPilotConfig,
  onActivatePilot,
  onAddParticipant,
  onUpdateParticipant,
  onUpdateIssueMeta,
  onAddActualCost,
  onSaveRolloutDecision,
  onOpenEmployeeAssessment,
}: AdminQaPilotSectionProps) {
  const [subTab, setSubTab] = useState<QaSubTab>('audit');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');

  const isAdmin = activeRole === 'admin';
  const uatSummary = computeUatSummary(qaState.uatScenarios);
  const openIssuesCount = qaState.feedbackReports.filter(
    (r) => r.status !== 'resolved' && r.status !== 'wont_fix'
  ).length;
  void completedLearningCount;
  void averageAccuracyPercent;
  void masteredProductsCount;
  const scaleRows = estimateFirestoreScale([100, 500, 1000, 2500]);
  const learningTotals = summarizeLearningSamples(qaState.learningSamples);

  const filteredScenarios =
    roleFilter === 'all'
      ? qaState.uatScenarios
      : qaState.uatScenarios.filter((s) => s.role === roleFilter);

  const tabs: Array<{ id: QaSubTab; label: string; icon: typeof Activity }> = [
    { id: 'audit', label: 'حسابرسی و خطاها', icon: ShieldAlert },
    { id: 'uat', label: 'آزمایش پذیرش (UAT)', icon: ClipboardCheck },
    { id: 'pilot', label: 'مدیریت پایلوت', icon: Rocket },
    { id: 'feedback', label: 'بازخوردها', icon: MessageSquareWarning },
    { id: 'scale', label: 'مقیاس‌پذیری و یادگیری', icon: Gauge },
  ];

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-nowrap gap-1.5 overflow-x-auto rounded-2xl border border-border-hairline bg-surface p-2 shadow-[var(--shadow-card)] sm:flex-wrap sm:overflow-visible">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-crimson-600 text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF] hover:text-ink-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Audit & Defects */}
      {subTab === 'audit' ? (
        <div className="space-y-5">
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-ink-primary">
                  وضعیت آمادگی برای پایلوت سازمانی (فاز ۹)
                </h3>
                <p className="mt-1 text-xs text-ink-secondary">
                  جمع‌بندی مبتنی بر شواهد واقعی تست: <strong>آماده برای پایلوت محدود پس از تکمیل تنظیمات کنسول فایربیس</strong> (هنوز هیچ کارمند واقعی دعوت نشده است).
                </p>
              </div>
              <span className="rounded-xl bg-amber-warm-50 px-3 py-1.5 text-xs font-bold text-amber-warm-700">
                پایلوت محدود پس از تنظیمات خارجی
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl bg-surface-subtle p-3.5 text-center">
                <dt className="text-[11px] text-ink-muted">محصولات منتشرشده</dt>
                <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
                  {formatNumber(publishedProductsCount, numeralLocale)}
                </dd>
              </div>
              <div className="rounded-2xl bg-surface-subtle p-3.5 text-center">
                <dt className="text-[11px] text-ink-muted">سؤالات واجد شرایط بازی</dt>
                <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
                  {formatNumber(eligibleQuestionsCount, numeralLocale)}
                </dd>
              </div>
              <div className="rounded-2xl bg-success-50 p-3.5 text-center">
                <dt className="text-[11px] text-success-700">ایرادهای اصلاح‌شده</dt>
                <dd className="tabular-nums mt-1 text-xl font-extrabold text-success-700">
                  {formatNumber(AUDIT_DEFECTS.filter((d) => d.status === 'fixed').length, numeralLocale)}
                </dd>
              </div>
              <div className="rounded-2xl bg-amber-warm-50 p-3.5 text-center">
                <dt className="text-[11px] text-amber-warm-700">بازخوردهای باز</dt>
                <dd className="tabular-nums mt-1 text-xl font-extrabold text-amber-warm-700">
                  {formatNumber(openIssuesCount, numeralLocale)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-bold text-ink-primary">طبقه‌بندی حوزه‌های کلیدی</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[540px] text-right text-xs">
                <thead className="border-b border-border-hairline text-ink-muted">
                  <tr>
                    <th className="py-2 font-semibold">حوزه</th>
                    <th className="py-2 font-semibold">وضعیت</th>
                    <th className="py-2 font-semibold">توضیح مستند</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {READINESS_AREAS.map((row) => (
                    <tr key={row.area}>
                      <td className="py-2.5 font-semibold text-ink-primary">{row.area}</td>
                      <td className="py-2.5">
                        <span
                          className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                            row.status === 'Passed'
                              ? 'bg-success-50 text-success-700'
                              : row.status === 'Passed with limitations'
                                ? 'bg-amber-warm-50 text-amber-warm-700'
                                : 'bg-crimson-50 text-crimson-700'
                          }`}
                        >
                          <span dir="ltr" className="inline-block">{row.status}</span>
                        </span>
                      </td>
                      <td className="py-2.5 text-ink-secondary">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-bold text-ink-primary">فهرست اولویت‌بندی‌شده ایرادها (Defect Log)</h3>
            <div className="mt-3 space-y-2.5">
              {AUDIT_DEFECTS.map((defect) => (
                <div
                  key={defect.id}
                  className="rounded-2xl border border-border-hairline bg-surface-subtle/60 p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="ltr-inline font-mono font-bold text-ink-primary">{defect.id}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          defect.severity === 'high' || defect.severity === 'critical'
                            ? 'bg-crimson-100 text-crimson-700'
                            : defect.severity === 'medium'
                              ? 'bg-amber-warm-100 text-amber-warm-700'
                              : 'bg-surface text-ink-secondary'
                        }`}
                      >
                        {defect.severity === 'high'
                          ? 'بالا'
                          : defect.severity === 'medium'
                            ? 'متوسط'
                            : defect.severity === 'critical'
                              ? 'بحرانی'
                              : 'کم'}
                      </span>
                      <span className="font-bold text-ink-primary">{defect.title}</span>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        defect.status === 'fixed'
                          ? 'bg-success-50 text-success-700'
                          : 'bg-amber-warm-50 text-amber-warm-700'
                      }`}
                    >
                      {defect.status === 'fixed' ? 'اصلاح‌شده' : 'نیازمند تنظیم خارجی'}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-6 text-ink-secondary">{defect.resolutionNote}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* 2. UAT Dashboard */}
      {subTab === 'uat' ? (
        <div className="space-y-5">
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-ink-primary">داشبورد آزمایش پذیرش کاربر (UAT)</h3>
                <p className="text-xs text-ink-muted">
                  سناریوهای تست نمونه برای ۳ نقش سازمانی (برچسب‌گذاری‌شده به‌عنوان داده آزمایشی)
                </p>
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as UserRole | 'all')}
                className="min-h-[38px] rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold"
              >
                <option value="all">همه نقش‌ها</option>
                <option value="employee">کارمند</option>
                <option value="content_manager">مدیر محتوا</option>
                <option value="admin">مدیر ارشد</option>
              </select>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ['کل سناریوها', uatSummary.total, 'text-ink-primary'],
                ['موفق (Pass)', uatSummary.passed, 'text-success-700'],
                ['ناموفق (Fail)', uatSummary.failed, 'text-crimson-700'],
                ['مسدود (Blocked)', uatSummary.blocked, 'text-amber-warm-700'],
                ['اجرانشده', uatSummary.notTested, 'text-ink-muted'],
              ].map(([label, val, tone]) => (
                <div key={String(label)} className="rounded-2xl bg-surface-subtle p-3 text-center">
                  <dt className="text-[11px] text-ink-muted">{label}</dt>
                  <dd className={`tabular-nums mt-1 text-lg font-extrabold ${tone}`}>
                    {formatNumber(Number(val), numeralLocale)}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs text-ink-secondary">
                <span>درصد پیشرفت اجرای UAT</span>
                <span className="tabular-nums font-bold">
                  {formatNumber(uatSummary.completionPercent, numeralLocale)}٪
                </span>
              </div>
              <ProgressBar
                value={uatSummary.completionPercent}
                ariaLabel="پیشرفت اجرای سناریوهای UAT"
                barClassName="bg-success-600"
                heightClassName="h-2.5"
              />
            </div>

            <div className="mt-5 space-y-3">
              {filteredScenarios.map((sc) => (
                <article
                  key={sc.id}
                  className="rounded-2xl border border-border-hairline bg-surface-subtle/50 p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="ltr-inline font-mono font-bold text-crimson-700">{sc.id}</span>
                      <span className="font-bold text-ink-primary">{sc.objective}</span>
                    </div>
                    <select
                      aria-label={`وضعیت ${sc.id}`}
                      disabled={!isAdmin}
                      value={sc.status}
                      onChange={(e) =>
                        onUpdateUatScenario({ ...sc, status: e.target.value as UatStatus })
                      }
                      className="rounded-lg border border-border-hairline bg-surface px-2.5 py-1 text-[11px] font-bold disabled:opacity-60"
                    >
                      <option value="pass">موفق (Pass)</option>
                      <option value="fail">ناموفق (Fail)</option>
                      <option value="blocked">مسدود (Blocked)</option>
                      <option value="not_tested">اجرانشده</option>
                    </select>
                  </div>
                  <p className="mt-1.5 text-ink-secondary">
                    <strong>نتیجه مورد انتظار:</strong> {sc.expectedResult}
                  </p>
                  <p className="mt-1 text-ink-muted">
                    <strong>نتیجه واقعی:</strong> {sc.actualResult}
                    {sc.defectRef ? (
                      <span className="mr-2 font-mono font-bold text-crimson-700">({sc.defectRef})</span>
                    ) : null}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* 3. Phase 10 Controlled Pilot Execution Workspace */}
      {subTab === 'pilot' &&
      pilotState &&
      onUpdatePilotCheck &&
      onSaveExtendedPilotConfig &&
      onActivatePilot &&
      onAddParticipant &&
      onUpdateParticipant &&
      onUpdateIssueMeta &&
      onAddActualCost &&
      onSaveRolloutDecision ? (
        <AdminPilotExecutionSection
          pilotState={pilotState}
          feedbackReports={qaState.feedbackReports}
          products={products}
          categories={categories}
          learningPaths={learningPaths}
          competitions={competitions}
          activeRole={activeRole}
          actorName={actorName}
          appDataMode={appDataMode}
          numeralLocale={numeralLocale}
          onUpdateCheck={onUpdatePilotCheck}
          onSaveConfig={onSaveExtendedPilotConfig}
          onActivatePilot={onActivatePilot}
          onAddParticipant={onAddParticipant}
          onUpdateParticipant={onUpdateParticipant}
          onUpdateIssueMeta={onUpdateIssueMeta}
          onAddActualCost={onAddActualCost}
          onSaveRolloutDecision={onSaveRolloutDecision}
          onOpenEmployeeAssessment={onOpenEmployeeAssessment}
        />
      ) : null}

      {/* 4. Feedback Triage */}
      {subTab === 'feedback' ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h3 className="text-base font-bold text-ink-primary">مدیریت بازخوردها و گزارش خطاها</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            بررسی، تغییر وضعیت و ثبت پاسخ ادمین برای گزارش‌های ارسالی کارکنان
          </p>
          <div className="mt-4 space-y-3">
            {qaState.feedbackReports.length === 0 ? (
              <p className="rounded-2xl bg-surface-subtle p-4 text-xs text-ink-muted">
                هنوز بازخوردی ثبت نشده است.
              </p>
            ) : (
              qaState.feedbackReports.map((fb: FeedbackReport) => (
                <div
                  key={fb.id}
                  className="rounded-2xl border border-border-hairline bg-surface-subtle/60 p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="ltr-inline font-mono font-bold text-ink-primary">{fb.id}</span>
                      <span className="rounded-md bg-surface px-2 py-0.5 font-semibold text-ink-secondary">
                        {FEEDBACK_CATEGORY_LABELS[fb.category]}
                      </span>
                      <span className="text-ink-muted">
                        {fb.reporterName} · {fb.displayDate}
                      </span>
                    </div>
                    <select
                      aria-label={`وضعیت ${fb.id}`}
                      disabled={!isAdmin}
                      value={fb.status}
                      onChange={(e) =>
                        onUpdateFeedbackReport({
                          id: fb.id,
                          status: e.target.value as FeedbackStatus,
                          assignedTo: fb.assignedTo,
                          adminResponse: fb.adminResponse,
                        })
                      }
                      className="rounded-lg border border-border-hairline bg-surface px-2.5 py-1 text-[11px] font-bold disabled:opacity-60"
                    >
                      {(Object.entries(FEEDBACK_STATUS_LABELS) as Array<[FeedbackStatus, string]>).map(
                        ([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <p className="mt-2 leading-6 text-ink-primary">{fb.description}</p>
                  {fb.adminResponse ? (
                    <p className="mt-1.5 rounded-xl bg-surface p-2.5 text-ink-secondary">
                      <strong>پاسخ مدیریت:</strong> {fb.adminResponse}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>
      ) : null}

      {/* 5. Scalability Estimate & Learning Assessment */}
      {subTab === 'scale' ? (
        <div className="space-y-5">
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-bold text-ink-primary">
              مدل ظرفیت تحلیلی Firestore (برای ۲۴٬۰۰۰ کارمند ثبت‌نام‌شده)
            </h3>
            <p className="mt-1 text-xs leading-6 text-amber-warm-700">
              توجه صادقانه: این جدول <strong>برآورد تحلیلی ظرفیت</strong> است و نتیجه تست بار زنده (Load Test) نیست.
            </p>
            <p className="mt-2 text-[11px] text-ink-muted sm:hidden">
              ← برای مشاهده کامل ستون‌های جدول به چپ بکشید
            </p>
            <div className="mt-3 overflow-x-auto sm:mt-4">
              <table className="w-full min-w-[600px] text-right text-xs">
                <thead className="border-b border-border-hairline text-ink-muted">
                  <tr>
                    <th className="py-2 font-semibold">کاربر همزمان</th>
                    <th className="py-2 font-semibold">خواندن/دقیقه</th>
                    <th className="py-2 font-semibold">نوشتن/دقیقه</th>
                    <th className="py-2 font-semibold">ریسک گلوگاه</th>
                    <th className="py-2 font-semibold">توصیه فنی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {scaleRows.map((row) => (
                    <tr key={row.concurrentUsers}>
                      <td className="tabular-nums py-2.5 font-bold text-ink-primary">
                        {formatNumber(row.concurrentUsers, numeralLocale)}
                      </td>
                      <td className="tabular-nums py-2.5">{formatNumber(row.estimatedReadsPerMin, numeralLocale)}</td>
                      <td className="tabular-nums py-2.5">{formatNumber(row.estimatedWritesPerMin, numeralLocale)}</td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            row.bottleneckRisk === 'high'
                              ? 'bg-crimson-50 text-crimson-700'
                              : row.bottleneckRisk === 'moderate'
                                ? 'bg-amber-warm-50 text-amber-warm-700'
                                : 'bg-success-50 text-success-700'
                          }`}
                        >
                          {row.bottleneckRisk === 'high'
                            ? 'بالا'
                            : row.bottleneckRisk === 'moderate'
                              ? 'متوسط'
                              : 'کم'}
                        </span>
                      </td>
                      <td className="py-2.5 text-ink-secondary">{row.noteFa}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-bold text-ink-primary">
              ارزیابی نمونه اثربخشی یادگیری (پیش‌آزمون ← فعالیت ← پس‌آزمون)
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              داده نمونه محاسباتی (Sample Assessment) — ادعای اثربخشی واقعی سازمانی تنها پس از اجرای پایلوت با کاربران واقعی معتبر خواهد بود.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] text-right text-xs">
                <thead className="border-b border-border-hairline text-ink-muted">
                  <tr>
                    <th className="py-2 font-semibold">مبحث</th>
                    <th className="py-2 font-semibold">پیش‌آزمون</th>
                    <th className="py-2 font-semibold">فعالیت یادگیری</th>
                    <th className="py-2 font-semibold">پس‌آزمون</th>
                    <th className="py-2 font-semibold">رشد محاسبه‌شده</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {qaState.learningSamples.map((s) => {
                    const gain = computeLearningGain(s.preScorePercent, s.postScorePercent);
                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 font-semibold text-ink-primary">{s.topicFa}</td>
                        <td className="tabular-nums py-2.5">{formatNumber(gain.prePercent, numeralLocale)}٪</td>
                        <td className="py-2.5 text-ink-secondary">{s.activityLabel}</td>
                        <td className="tabular-nums py-2.5">{formatNumber(gain.postPercent, numeralLocale)}٪</td>
                        <td className="tabular-nums py-2.5 font-bold text-success-700">
                          <span dir="ltr" className="inline-block">
                            +{formatNumber(gain.absoluteDeltaPoints, numeralLocale)} pp
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 rounded-xl bg-surface-subtle p-3 text-xs text-ink-secondary tabular-nums">
              میانگین نمونه: پیش‌آزمون {formatNumber(learningTotals.averagePre, numeralLocale)}٪ ← پس‌آزمون{' '}
              {formatNumber(learningTotals.averagePost, numeralLocale)}٪ (تغییر:{' '}
              <strong className="text-success-700">
                <span dir="ltr" className="inline-block">
                  +{formatNumber(learningTotals.averageDeltaPoints, numeralLocale)} pp
                </span>
              </strong>
              )
            </p>
          </section>
        </div>
      ) : null}
    </div>
  );
}
