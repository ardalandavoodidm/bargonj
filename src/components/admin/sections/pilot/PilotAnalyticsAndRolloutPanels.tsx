import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Coins, FileCheck2, ShieldAlert } from 'lucide-react';
import type {
  NumeralLocale,
  Product,
  ProductCategory,
} from '../../../../types/domain';
import type { FeedbackReport } from '../../../../types/qa';
import type {
  ActualCostEntry,
  IssuePriority,
  IssueTriageMeta,
  PilotExecutionState,
  PilotRolloutDecision,
  RolloutDecisionType,
} from '../../../../types/pilot';
import { formatNumber } from '../../../../utils/formatters';
import { FEEDBACK_CATEGORY_LABELS, FEEDBACK_STATUS_LABELS } from '../../../../utils/qaEngine';
import {
  ISSUE_PRIORITY_LABELS,
  OUTCOME_CLASSIFICATION_LABELS,
  ROLLOUT_DECISION_LABELS,
  SURVEY_DIMENSION_LABELS,
  computeLearningImpactMetrics,
  computeParticipantFunnel,
  computeWeeklyIssueSummary,
  estimateScaleCosts,
  evaluatePilotOutcome,
  sumActualBillingCosts,
  summarizeSurveyResponses,
  validateRolloutDecision,
} from '../../../../utils/pilotEngine';
import { ProgressBar } from '../../../ui/ProgressBar';

interface DashboardPanelProps {
  state: PilotExecutionState;
  products: Product[];
  categories: ProductCategory[];
  appDataMode: 'demo' | 'production';
  numeralLocale: NumeralLocale;
}

export function PilotImpactDashboardPanel({
  state,
  products,
  categories,
  appDataMode,
  numeralLocale,
}: DashboardPanelProps) {
  const [deptFilter, setDeptFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');

  const departments = useMemo(
    () => Array.from(new Set(state.participants.map((p) => p.departmentLabel))),
    [state.participants]
  );

  const filteredParticipants = useMemo(
    () =>
      state.participants.filter((p) => {
        if (deptFilter !== 'all' && p.departmentLabel !== deptFilter) return false;
        if (dateFrom && p.enrollmentDateIso && p.enrollmentDateIso < dateFrom) return false;
        return true;
      }),
    [dateFrom, deptFilter, state.participants]
  );

  const filteredParticipantIds = useMemo(
    () => new Set(filteredParticipants.map((p) => p.id)),
    [filteredParticipants]
  );

  const filteredAttempts = useMemo(
    () =>
      state.assessmentAttempts.filter((a) => {
        if (deptFilter !== 'all' && !filteredParticipantIds.has(a.participantId)) return false;
        if (dateFrom && a.submittedAtIso < dateFrom) return false;
        if (catFilter !== 'all' && !(catFilter in a.byCategory)) return false;
        return true;
      }),
    [catFilter, dateFrom, deptFilter, filteredParticipantIds, state.assessmentAttempts]
  );

  const funnel = useMemo(
    () => computeParticipantFunnel(filteredParticipants),
    [filteredParticipants]
  );
  const impact = useMemo(
    () => computeLearningImpactMetrics({ attempts: filteredAttempts, participants: filteredParticipants, products }),
    [filteredAttempts, filteredParticipants, products]
  );
  const survey = useMemo(
    () => summarizeSurveyResponses(state.surveyResponses, filteredParticipants.length),
    [filteredParticipants.length, state.surveyResponses]
  );

  const categoryLabelById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.titleFa])),
    [categories]
  );

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink-primary">داشبورد سازمانی عملکرد پایلوت</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              {appDataMode === 'demo'
                ? 'برچسب شفاف: داده‌های زیر مصنوعی و مربوط به شبیه‌سازی محیط دمو هستند (نه نتایج واقعی کارکنان).'
                : 'داده‌های واقعی ثبت‌شده در سیستم (مرور منفعلانه به‌عنوان یادگیری تکمیل‌شده محاسبه نمی‌شود).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="فیلتر واحد سازمانی"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="h-9 rounded-xl border border-border-hairline bg-surface-subtle pl-7 pr-3 text-xs"
            >
              <option value="all">همه واحدها</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              aria-label="فیلتر دسته‌بندی محصول"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="h-9 rounded-xl border border-border-hairline bg-surface-subtle pl-7 pr-3 text-xs"
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleFa}
                </option>
              ))}
            </select>
            <input
              type="date"
              dir="ltr"
              aria-label="فیلتر تاریخ شروع"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs"
            />
          </div>
        </div>

        {/* Funnel KPIs */}
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'ثبت‌شده', value: funnel.registered, suffix: '' },
            { label: 'فعال‌شده (واقعی)', value: funnel.activated, suffix: '' },
            { label: 'فعال هفتگی (WAU)', value: funnel.weeklyActive, suffix: '' },
            { label: 'نرخ فعال‌سازی', value: funnel.activationRatePercent, suffix: '٪' },
            { label: 'تکمیل‌کننده', value: funnel.completed, suffix: '' },
            { label: 'رضایت کل (از ۵)', value: survey.overallScore, suffix: '' },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl bg-surface-subtle p-3 text-center">
              <dt className="text-[11px] text-ink-muted">{kpi.label}</dt>
              <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
                {formatNumber(kpi.value, numeralLocale)}
                {kpi.suffix}
              </dd>
            </div>
          ))}
        </dl>

        {/* Pre / Post / Retention */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-border-hairline bg-canvas p-4">
            <h4 className="text-sm font-bold text-ink-primary">سنجش اثر یادگیری (پیش‌آزمون / پس‌آزمون / ماندگاری)</h4>
            <p className="mt-1 text-[11px] text-ink-muted">
              حجم نمونه جفت‌شده: {formatNumber(impact.pairedCount, numeralLocale)} نفر · نرخ مشارکت آزمون:{' '}
              {formatNumber(impact.participationRatePercent, numeralLocale)}٪
            </p>
            <div className="mt-3 space-y-2.5 text-xs">
              <div>
                <div className="mb-1 flex justify-between">
                  <span>پیش‌آزمون (n={formatNumber(impact.baselineCount, numeralLocale)})</span>
                  <span className="tabular-nums font-bold">{formatNumber(impact.averageBaseline, numeralLocale)}٪</span>
                </div>
                <ProgressBar
                  value={impact.averageBaseline}
                  ariaLabel="میانگین پیش‌آزمون"
                  barClassName="bg-ink-secondary"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between">
                  <span>پس‌آزمون (n={formatNumber(impact.postCount, numeralLocale)})</span>
                  <span className="tabular-nums font-bold text-success-700">
                    {formatNumber(impact.averagePost, numeralLocale)}٪
                  </span>
                </div>
                <ProgressBar
                  value={impact.averagePost}
                  ariaLabel="میانگین پس‌آزمون"
                  barClassName="bg-success-600"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between">
                  <span>آزمون ماندگاری (n={formatNumber(impact.retentionCount, numeralLocale)})</span>
                  <span className="tabular-nums font-bold text-amber-warm-700">
                    {formatNumber(impact.averageRetention, numeralLocale)}٪
                  </span>
                </div>
                <ProgressBar
                  value={impact.averageRetention}
                  ariaLabel="میانگین آزمون ماندگاری"
                  barClassName="bg-amber-warm-500"
                />
              </div>
            </div>
            <p className="mt-3 rounded-xl bg-surface p-2.5 text-[11px] leading-5 text-ink-secondary">
              میانگین بهبود:{' '}
              <strong dir="ltr" className="font-mono text-success-700">
                {impact.percentagePointGain >= 0 ? `+${impact.percentagePointGain}` : impact.percentagePointGain} pp
              </strong>{' '}
              · {impact.hasComparisonGroup ? 'گروه مقایسه در طرح وجود دارد.' : 'گروه مقایسه تعریف نشده است؛ ادعای علیت علمی مجاز نیست.'}
            </p>
          </div>

          {/* Satisfaction Survey Summary */}
          <div className="rounded-2xl border border-border-hairline bg-canvas p-4">
            <h4 className="text-sm font-bold text-ink-primary">خلاصه نظرسنجی تجربه کارکنان</h4>
            <p className="mt-1 text-[11px] text-ink-muted">
              تعداد پاسخ: {formatNumber(survey.count, numeralLocale)} ({formatNumber(survey.anonymousCount, numeralLocale)} ناشناس) · نرخ پاسخ:{' '}
              {formatNumber(survey.responseRatePercent, numeralLocale)}٪
            </p>
            <div className="mt-3 space-y-2 text-xs">
              {(Object.entries(SURVEY_DIMENSION_LABELS) as Array<[keyof typeof SURVEY_DIMENSION_LABELS, string]>).map(
                ([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-3">
                    <span className="text-ink-secondary">{label}</span>
                    <span className="tabular-nums font-bold text-ink-primary">
                      {formatNumber(survey.averages[key], numeralLocale)} از ۵
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Category & Product Accuracy Breakdown */}
        {impact.byCategory.length > 0 ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
              <p className="font-bold text-ink-primary">دقت به تفکیک دسته‌بندی</p>
              <div className="mt-2 space-y-1.5">
                {impact.byCategory.map((row) => (
                  <div key={row.categoryId} className="flex justify-between">
                    <span>{categoryLabelById.get(row.categoryId) ?? row.categoryId}</span>
                    <span className="tabular-nums font-bold">
                      {formatNumber(row.accuracyPercent, numeralLocale)}٪ (n={formatNumber(row.sampleCount, numeralLocale)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
              <p className="font-bold text-ink-primary">دقت به تفکیک محصول</p>
              <div className="mt-2 space-y-1.5">
                {impact.byProduct.map((row) => (
                  <div key={row.productId} className="flex justify-between gap-2">
                    <span className="truncate">{row.productName}</span>
                    <span className="tabular-nums shrink-0 font-bold">
                      {formatNumber(row.accuracyPercent, numeralLocale)}٪ (n={formatNumber(row.sampleCount, numeralLocale)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

interface IssuesAndCostsPanelProps {
  reports: FeedbackReport[];
  metaByReportId: Record<string, IssueTriageMeta>;
  actualEntries: ActualCostEntry[];
  isAdmin: boolean;
  numeralLocale: NumeralLocale;
  onUpdateIssueMeta: (reportId: string, meta: IssueTriageMeta) => void;
  onAddActualCost: (entry: ActualCostEntry) => void;
}

export function IssuesAndCostsPanel({
  reports,
  metaByReportId,
  actualEntries,
  isAdmin,
  numeralLocale,
  onUpdateIssueMeta,
  onAddActualCost,
}: IssuesAndCostsPanelProps) {
  const summary = useMemo(
    () => computeWeeklyIssueSummary(reports, metaByReportId),
    [metaByReportId, reports]
  );
  const actualTotals = useMemo(() => sumActualBillingCosts(actualEntries), [actualEntries]);
  const projections = useMemo(() => estimateScaleCosts([200, 1000, 5000, 24000]), []);

  const [monthLabel, setMonthLabel] = useState('');
  const [firestoreUsd, setFirestoreUsd] = useState('0');
  const [storageUsd, setStorageUsd] = useState('0');
  const [sourceNote, setSourceNote] = useState('');

  const handleAddCost = () => {
    if (!monthLabel.trim()) return;
    onAddActualCost({
      id: `COST-${Date.now().toString(36).toUpperCase()}`,
      monthLabel: monthLabel.trim(),
      authCostUsd: 0,
      firestoreCostUsd: Math.max(0, Number(firestoreUsd) || 0),
      storageCostUsd: Math.max(0, Number(storageUsd) || 0),
      functionsCostUsd: 0,
      hostingCostUsd: 0,
      sourceNote: sourceNote.trim() || 'ثبت دستی از صورتحساب Firebase Console',
    });
    setMonthLabel('');
    setFirestoreUsd('0');
    setStorageUsd('0');
    setSourceNote('');
  };

  return (
    <div className="space-y-4">
      {/* Weekly Issue Review */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-crimson-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">گزارش هفتگی مسائل و اقدامات اصلاحی</h3>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-center">
          <div className="rounded-2xl bg-surface-subtle p-3">
            <dt className="text-[11px] text-ink-muted">کل گزارش‌ها</dt>
            <dd className="tabular-nums mt-1 text-lg font-extrabold">{formatNumber(summary.total, numeralLocale)}</dd>
          </div>
          <div className="rounded-2xl bg-amber-warm-50 p-3">
            <dt className="text-[11px] text-amber-warm-700">مسائل باز</dt>
            <dd className="tabular-nums mt-1 text-lg font-extrabold text-amber-warm-700">
              {formatNumber(summary.openCount, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-crimson-50 p-3">
            <dt className="text-[11px] text-crimson-700">بحرانی باز</dt>
            <dd className="tabular-nums mt-1 text-lg font-extrabold text-crimson-700">
              {formatNumber(summary.criticalUnresolved, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-success-50 p-3">
            <dt className="text-[11px] text-success-700">میانگین زمان رفع (روز)</dt>
            <dd className="tabular-nums mt-1 text-lg font-extrabold text-success-700">
              {summary.avgResolutionDays !== null
                ? formatNumber(summary.avgResolutionDays, numeralLocale)
                : '—'}
            </dd>
          </div>
        </dl>

        {summary.recurringCategories.length > 0 ? (
          <p className="mt-3 rounded-xl bg-amber-warm-50 p-2.5 text-xs text-amber-warm-700">
            موضوعات پرتکرار:{' '}
            {summary.recurringCategories
              .map(
                (rc) =>
                  `${FEEDBACK_CATEGORY_LABELS[rc.category as keyof typeof FEEDBACK_CATEGORY_LABELS] ?? rc.category} (${formatNumber(rc.count, numeralLocale)})`
              )
              .join(' · ')}
          </p>
        ) : null}

        <div className="mt-3 space-y-2">
          {reports.slice(0, 6).map((r) => {
            const meta = metaByReportId[r.id] ?? { priority: 'medium' as IssuePriority };
            return (
              <div key={r.id} className="rounded-2xl border border-border-hairline bg-canvas p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span dir="ltr" className="font-mono font-bold text-ink-primary">{r.id}</span>
                    <span className="rounded-md bg-surface px-2 py-0.5 text-[10px] font-semibold">
                      {FEEDBACK_STATUS_LABELS[r.status]}
                    </span>
                  </div>
                  <select
                    aria-label={`اولویت ${r.id}`}
                    disabled={!isAdmin}
                    value={meta.priority}
                    onChange={(e) =>
                      onUpdateIssueMeta(r.id, { ...meta, priority: e.target.value as IssuePriority })
                    }
                    className="rounded-lg border border-border-hairline bg-surface px-2 py-1 text-[11px] font-bold"
                  >
                    {(Object.entries(ISSUE_PRIORITY_LABELS) as Array<[IssuePriority, string]>).map(
                      ([k, lbl]) => (
                        <option key={k} value={k}>
                          اولویت: {lbl}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <p className="mt-1.5 text-ink-secondary">{r.description}</p>
                {meta.correctiveAction ? (
                  <p className="mt-1 text-[11px] text-success-700">اقدام اصلاحی: {meta.correctiveAction}</p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Cost Monitoring */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Coins className="h-5 w-5 text-amber-warm-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">پایش هزینه‌ها (واقعی در برابر برآورد تحلیلی)</h3>
        </div>
        <p className="mt-1 text-xs leading-6 text-ink-secondary">
          هیچ هزینه واقعی جعل یا فرض نشده است؛ ردیف‌های واقعی فقط در صورت ثبت از صورتحساب Firebase Console نمایش داده می‌شوند.
        </p>

        <div className="mt-3 rounded-2xl border border-border-hairline bg-canvas p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-ink-primary">صورتحساب واقعی ثبت‌شده</span>
            <span dir="ltr" className="font-mono font-bold text-ink-primary">
              ${actualTotals.totalUsd.toFixed(2)} ({actualTotals.entryCount} record)
            </span>
          </div>
          {isAdmin ? (
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={monthLabel}
                onChange={(e) => setMonthLabel(e.target.value)}
                placeholder="ماه صورتحساب (مثلاً دی ۱۴۰۵)"
                className="min-h-[36px] rounded-xl border border-border-hairline bg-surface px-2.5 text-xs"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={firestoreUsd}
                onChange={(e) => setFirestoreUsd(e.target.value)}
                placeholder="Firestore ($)"
                className="min-h-[36px] rounded-xl border border-border-hairline bg-surface px-2.5 text-xs"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={storageUsd}
                onChange={(e) => setStorageUsd(e.target.value)}
                placeholder="Storage ($)"
                className="min-h-[36px] rounded-xl border border-border-hairline bg-surface px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddCost}
                className="min-h-[36px] rounded-xl bg-surface-subtle px-3 font-bold text-ink-primary hover:bg-[#ECE7DF]"
              >
                ثبت هزینه واقعی
              </button>
            </div>
          ) : null}
        </div>

        <p className="mt-4 text-[11px] font-bold text-amber-warm-700">
          برآورد تحلیلی ماهانه (ESTIMATE — نه صورتحساب واقعی، با فرض ۳۵٪ کاربر فعال ماهانه):
        </p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[620px] text-right text-xs">
            <thead className="border-b border-border-hairline text-ink-muted">
              <tr>
                <th className="py-2 font-semibold">کارمند ثبت‌نام‌شده</th>
                <th className="py-2 font-semibold">فعال ماهانه</th>
                <th className="py-2 font-semibold">Firestore</th>
                <th className="py-2 font-semibold">Storage</th>
                <th className="py-2 font-semibold">Functions / Hosting</th>
                <th className="py-2 font-semibold">جمع برآورد</th>
                <th className="py-2 font-semibold">سرانه کاربر فعال</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline tabular-nums">
              {projections.map((row) => (
                <tr key={row.registeredEmployees}>
                  <td className="py-2 font-bold text-ink-primary">
                    {formatNumber(row.registeredEmployees, numeralLocale)}
                  </td>
                  <td className="py-2">{formatNumber(row.estimatedActiveMonthly, numeralLocale)}</td>
                  <td dir="ltr" className="py-2 font-mono text-left">${row.firestoreUsd.toFixed(2)}</td>
                  <td dir="ltr" className="py-2 font-mono text-left">${row.storageUsd.toFixed(2)}</td>
                  <td dir="ltr" className="py-2 font-mono text-left">
                    ${(row.functionsUsd + row.hostingUsd).toFixed(2)}
                  </td>
                  <td dir="ltr" className="py-2 font-mono font-bold text-left">
                    ${row.totalEstimatedMonthlyUsd.toFixed(2)}
                  </td>
                  <td dir="ltr" className="py-2 font-mono text-left">
                    ${row.costPerActiveParticipantUsd.toFixed(3)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

interface ReportAndDecisionPanelProps {
  state: PilotExecutionState;
  reports: FeedbackReport[];
  products: Product[];
  isAdmin: boolean;
  actorName: string;
  appDataMode: 'demo' | 'production';
  numeralLocale: NumeralLocale;
  onSaveDecision: (decision: PilotRolloutDecision) => void;
}

export function ReportAndDecisionPanel({
  state,
  reports,
  products,
  isAdmin,
  actorName,
  appDataMode,
  numeralLocale,
  onSaveDecision,
}: ReportAndDecisionPanelProps) {
  const funnel = useMemo(() => computeParticipantFunnel(state.participants), [state.participants]);
  const impact = useMemo(
    () =>
      computeLearningImpactMetrics({
        attempts: state.assessmentAttempts,
        participants: state.participants,
        products,
      }),
    [products, state.assessmentAttempts, state.participants]
  );
  const issues = useMemo(
    () => computeWeeklyIssueSummary(reports, state.issueMetaByReportId),
    [reports, state.issueMetaByReportId]
  );
  const outcome = useMemo(
    () =>
      evaluatePilotOutcome({
        funnel,
        impact,
        criticalSecurityIssues: issues.criticalUnresolved,
        criteria: state.config.successCriteria,
      }),
    [funnel, impact, issues.criticalUnresolved, state.config.successCriteria]
  );

  const [decision, setDecision] = useState<RolloutDecisionType>(
    state.rolloutDecision?.decision ?? 'improve_and_repeat'
  );
  const [approver, setApprover] = useState(state.rolloutDecision?.approvedByName ?? actorName);
  const [rationale, setRationale] = useState(state.rolloutDecision?.rationale ?? '');
  const [lessonsText, setLessonsText] = useState(
    (state.rolloutDecision?.lessonsLearned ?? []).join('\n')
  );
  const [improvementsText, setImprovementsText] = useState(
    (state.rolloutDecision?.recommendedImprovements ?? []).join('\n')
  );
  const [confirmed, setConfirmed] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmitDecision = () => {
    setMsg(null);
    const candidate: PilotRolloutDecision = {
      id: `DEC-${Date.now().toString(36).toUpperCase()}`,
      pilotId: state.config.id,
      decision,
      outcomeClassification: outcome.classification,
      rationale: rationale.trim(),
      approvedByName: approver.trim(),
      approvedByRole: 'admin',
      approvedAtIso: new Date().toISOString().slice(0, 10),
      explicitlyConfirmed: confirmed,
      lessonsLearned: lessonsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      recommendedImprovements: improvementsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      isDemoRecord: appDataMode === 'demo',
    };
    const check = validateRolloutDecision(candidate);
    if (!check.valid) {
      setMsg({ tone: 'err', text: check.error || 'اطلاعات تصمیم نهایی کامل نیست.' });
      return;
    }
    onSaveDecision(candidate);
    setConfirmed(false);
    setMsg({
      tone: 'ok',
      text: 'تصمیم نهایی با تأیید مستند مدیر ثبت شد. هیچ گسترش خودکاری برای کاربران انجام نشد.',
    });
  };

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-crimson-600" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink-primary">گزارش تکمیل پایلوت (مبتنی بر معیارها)</h3>
          </div>
          <span
            className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
              outcome.classification === 'successful'
                ? 'bg-success-50 text-success-700'
                : outcome.classification === 'unsuccessful'
                  ? 'bg-crimson-50 text-crimson-700'
                  : 'bg-amber-warm-50 text-amber-warm-700'
            }`}
          >
            {OUTCOME_CLASSIFICATION_LABELS[outcome.classification]}
          </span>
        </div>

        <p className="mt-2 text-xs text-ink-muted">
          تحقق معیارهای ازپیش‌تعیین‌شده: {formatNumber(outcome.metCount, numeralLocale)} از{' '}
          {formatNumber(outcome.totalCount, numeralLocale)} معیار
          {appDataMode === 'demo' ? ' · بر اساس داده‌های نمایشی / مصنوعی' : ''}
        </p>

        <div className="mt-3 space-y-2">
          {outcome.checks.map((c) => (
            <div
              key={c.criterion.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-canvas p-3 text-xs"
            >
              <span className="font-semibold text-ink-primary">{c.criterion.labelFa}</span>
              <div className="flex items-center gap-2 tabular-nums">
                <span className="text-ink-muted">
                  هدف:{' '}
                  <span dir="ltr" className="inline-block font-mono font-semibold text-ink-secondary">
                    {c.criterion.comparator === 'gte' ? '≥' : '≤'}{' '}
                    {formatNumber(c.criterion.targetValue, numeralLocale)}
                    {c.criterion.unit === '%' ? '%' : c.criterion.unit === 'pp' ? ' pp' : ''}
                  </span>
                </span>
                <span className="font-bold text-ink-primary">
                  واقعی: {formatNumber(c.actualValue, numeralLocale)}
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    c.met ? 'bg-success-50 text-success-700' : 'bg-crimson-50 text-crimson-700'
                  }`}
                >
                  {c.met ? 'برآورده شد' : 'نیاز به بهبود'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-5 w-5 text-crimson-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">تصمیم نهایی استقرار (نیازمند تأیید مستند مدیر)</h3>
        </div>

        {state.rolloutDecision ? (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-success-100 bg-success-50 p-3.5 text-xs text-success-700">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">
                آخرین تصمیم ثبت‌شده: {ROLLOUT_DECISION_LABELS[state.rolloutDecision.decision]}
              </p>
              <p className="mt-0.5">
                تأییدکننده: {state.rolloutDecision.approvedByName} · تاریخ: {state.rolloutDecision.approvedAtIso}
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-primary">نوع تصمیم</label>
              <select
                disabled={!isAdmin}
                value={decision}
                onChange={(e) => setDecision(e.target.value as RolloutDecisionType)}
                className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold"
              >
                {(Object.entries(ROLLOUT_DECISION_LABELS) as Array<[RolloutDecisionType, string]>).map(
                  ([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-primary">نام مدیر تأییدکننده *</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={approver}
                onChange={(e) => setApprover(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-ink-primary">استدلال مستند تصمیم *</label>
            <textarea
              rows={3}
              disabled={!isAdmin}
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              placeholder="بر اساس نتایج واقعی، نرخ مشارکت، ریسک‌های فنی و هزینه‌ها دلیل این تصمیم را ثبت کنید..."
              className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-xs leading-6"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-primary">درس‌آموخته‌ها</label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={lessonsText}
                onChange={(e) => setLessonsText(e.target.value)}
                className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-2.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-primary">اصلاحات پیشنهادی</label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={improvementsText}
                onChange={(e) => setImprovementsText(e.target.value)}
                className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-2.5 text-xs"
              />
            </div>
          </div>

          {isAdmin ? (
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-primary">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="h-4 w-4 accent-crimson-600"
              />
              <span>این تصمیم را آگاهانه تأیید می‌کنم (گسترش خودکار کاربران انجام نخواهد شد).</span>
            </label>
          ) : null}

          {msg ? (
            <div
              className={`rounded-xl p-3 text-xs font-medium ${
                msg.tone === 'ok' ? 'bg-success-50 text-success-700' : 'bg-crimson-50 text-crimson-700'
              }`}
            >
              {msg.text}
            </div>
          ) : null}

          {isAdmin ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSubmitDecision}
                className="min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700"
              >
                ثبت رسمی تصمیم نهایی
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
