import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Plus,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  CompetitionRecord,
  LearningPath,
  NumeralLocale,
  Product,
} from '../../../../types/domain';
import type {
  ExtendedPilotConfig,
  ParticipantCompletionStatus,
  ParticipantInvitationStatus,
  ParticipantParticipationStatus,
  PilotParticipant,
  PilotReadinessCheck,
  ReadinessCheckStatus,
} from '../../../../types/pilot';
import { formatNumber } from '../../../../utils/formatters';
import {
  READINESS_STATUS_LABELS,
  evaluateReadinessGate,
  updateSuccessCriterionWithAudit,
  validatePilotConfig,
} from '../../../../utils/pilotEngine';

interface ReadinessGatePanelProps {
  checks: PilotReadinessCheck[];
  config: ExtendedPilotConfig;
  isAdmin: boolean;
  numeralLocale: NumeralLocale;
  onUpdateCheck: (updated: PilotReadinessCheck) => void;
  onAttemptActivate: () => void;
}

export function ReadinessGatePanel({
  checks,
  config,
  isAdmin,
  numeralLocale,
  onUpdateCheck,
  onAttemptActivate,
}: ReadinessGatePanelProps) {
  const gate = evaluateReadinessGate(checks, config.realRewardsEnabled);
  const [activationNotice, setActivationNotice] = useState<string | null>(null);

  const handleActivateClick = () => {
    if (!gate.canActivate) {
      setActivationNotice(
        `فعال‌سازی مسدود شد: ${formatNumber(gate.blockingChecks.length, numeralLocale)} مورد الزامی هنوز تأیید نشده است.`
      );
      return;
    }
    setActivationNotice(null);
    onAttemptActivate();
  };

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink-primary">
              دروازه آمادگی اجباری پایلوت (Readiness Gate)
            </h3>
            <p className="mt-1 text-xs leading-6 text-ink-secondary">
              تا زمانی که تمام بررسی‌های الزامی تأیید نشوند، تغییر وضعیت از «برنامه‌ریزی» به «فعال» مسدود است.
            </p>
          </div>
          <span
            className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
              gate.canActivate
                ? 'bg-success-50 text-success-700'
                : 'bg-amber-warm-50 text-amber-warm-700'
            }`}
          >
            {gate.canActivate ? 'آماده فعال‌سازی دستی' : 'فعال‌سازی مسدود'}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-surface-subtle p-3 text-center">
            <dt className="text-[11px] text-ink-muted">موارد الزامی تأییدشده</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
              {formatNumber(gate.verifiedMandatory, numeralLocale)} از{' '}
              {formatNumber(gate.totalMandatory, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-success-50 p-3 text-center">
            <dt className="text-[11px] text-success-700">تست خودکار (Auto)</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-success-700">
              {formatNumber(gate.autoVerifiedCount, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-amber-warm-50 p-3 text-center">
            <dt className="text-[11px] text-amber-warm-700">تأیید دستی (Manual)</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-amber-warm-700">
              {formatNumber(gate.manualVerifiedCount, numeralLocale)}
            </dd>
          </div>
          <div className="rounded-2xl bg-crimson-50 p-3 text-center">
            <dt className="text-[11px] text-crimson-700">موارد مسدودکننده</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-crimson-700">
              {formatNumber(gate.blockingChecks.length, numeralLocale)}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-hairline bg-canvas p-3.5 text-xs">
          <span className="flex items-center gap-2 text-ink-secondary">
            <Lock className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            وضعیت فعلی پایلوت:{' '}
            <strong className="text-ink-primary">
              {config.status === 'planning'
                ? 'برنامه‌ریزی (پیش‌فرض ایمن)'
                : config.status === 'active'
                  ? 'فعال'
                  : config.status === 'paused'
                    ? 'متوقف'
                    : 'تکمیل‌شده'}
            </strong>
          </span>
          {isAdmin && config.status === 'planning' ? (
            <button
              type="button"
              onClick={handleActivateClick}
              className={`min-h-[38px] rounded-xl px-4 text-xs font-bold ${
                gate.canActivate
                  ? 'bg-crimson-600 text-white hover:bg-crimson-700'
                  : 'bg-surface-subtle text-ink-muted hover:bg-[#ECE7DF]'
              }`}
            >
              تلاش برای فعال‌سازی پایلوت
            </button>
          ) : null}
        </div>

        {activationNotice ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-crimson-200 bg-crimson-50 p-3 text-xs font-medium text-crimson-700">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{activationNotice}</span>
          </div>
        ) : null}
      </section>

      <section className="space-y-2.5">
        {checks.map((chk) => (
          <div
            key={chk.id}
            className="rounded-2xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-ink-primary">{chk.titleFa}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      chk.verificationSource === 'auto'
                        ? 'bg-success-50 text-success-700'
                        : 'bg-surface-subtle text-ink-secondary'
                    }`}
                  >
                    {chk.verificationSource === 'auto' ? 'تست خودکار' : 'تأیید دستی'}
                  </span>
                  {chk.required ? (
                    <span className="rounded-md bg-crimson-50 px-2 py-0.5 text-[10px] font-bold text-crimson-700">
                      الزامی
                    </span>
                  ) : chk.requiredWhenRealRewards ? (
                    <span className="rounded-md bg-amber-warm-50 px-2 py-0.5 text-[10px] font-bold text-amber-warm-700">
                      الزامی فقط با پاداش واقعی
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs leading-6 text-ink-secondary">{chk.descriptionFa}</p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  مسئول: {chk.owner}
                  {chk.verifiedAtIso ? ` · تاریخ بررسی: ${chk.verifiedAtIso}` : ''}
                </p>
                <p className="mt-1.5 rounded-xl bg-canvas px-3 py-1.5 text-[11px] text-ink-secondary">
                  شواهد / یادداشت: {chk.evidenceNote || 'ثبت نشده'}
                </p>
              </div>

              <div className="flex shrink-0 flex-col gap-1.5 sm:items-end">
                <select
                  aria-label={`وضعیت ${chk.titleFa}`}
                  disabled={!isAdmin}
                  value={chk.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as ReadinessCheckStatus;
                    onUpdateCheck({
                      ...chk,
                      status: nextStatus,
                      // Any manual override by admin is explicitly marked as manual verification
                      verificationSource: 'manual',
                      verifiedAtIso:
                        nextStatus === 'verified' ? new Date().toISOString().slice(0, 10) : chk.verifiedAtIso,
                    });
                  }}
                  className="min-h-[38px] rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs font-bold text-ink-primary disabled:opacity-60"
                >
                  {(Object.entries(READINESS_STATUS_LABELS) as Array<[ReadinessCheckStatus, string]>).map(
                    ([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    )
                  )}
                </select>
                {chk.status === 'verified' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    تأییدشده
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

interface PilotConfigPanelProps {
  config: ExtendedPilotConfig;
  products: Product[];
  learningPaths: LearningPath[];
  competitions: CompetitionRecord[];
  isAdmin: boolean;
  actorName: string;
  numeralLocale: NumeralLocale;
  onSaveConfig: (next: ExtendedPilotConfig) => void;
}

export function PilotConfigPanel({
  config,
  products,
  learningPaths,
  competitions,
  isAdmin,
  actorName,
  numeralLocale,
  onSaveConfig,
}: PilotConfigPanelProps) {
  const [draft, setDraft] = useState<ExtendedPilotConfig>(config);
  const [objectivesText, setObjectivesText] = useState(config.objectives.join('\n'));
  const [unitsText, setUnitsText] = useState(config.participatingUnits.join('، '));
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [criteriaReason, setCriteriaReason] = useState('');

  const handleSave = () => {
    const next: ExtendedPilotConfig = {
      ...draft,
      objectives: objectivesText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      participatingUnits: unitsText
        .split(/[,،]/)
        .map((u) => u.trim())
        .filter(Boolean),
      lastUpdatedIso: new Date().toISOString().slice(0, 10),
    };
    const check = validatePilotConfig(next);
    if (!check.valid) {
      setFeedback({ tone: 'err', text: check.errors.join(' ') });
      return;
    }
    onSaveConfig(next);
    setFeedback({
      tone: 'ok',
      text:
        check.warnings.length > 0
          ? `پیکربندی ذخیره شد. یادآوری: ${check.warnings.join(' ')}`
          : 'پیکربندی پایلوت با موفقیت ذخیره شد.',
    });
  };

  const toggleInList = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const handleCriterionChange = (id: string, nextVal: number) => {
    const found = draft.successCriteria.find((c) => c.id === id);
    if (!found) return;
    const res = updateSuccessCriterionWithAudit({
      criterion: found,
      nextTargetValue: nextVal,
      reason: criteriaReason,
      actorName,
      isoDate: new Date().toISOString().slice(0, 10),
      pilotIsActiveOrCompleted: config.status === 'active' || config.status === 'completed',
    });
    if (res.error || !res.updated) {
      setFeedback({ tone: 'err', text: res.error || 'ویرایش معیار ممکن نبود.' });
      return;
    }
    setDraft((prev) => ({
      ...prev,
      successCriteria: prev.successCriteria.map((c) => (c.id === id ? res.updated! : c)),
    }));
    setCriteriaReason('');
    setFeedback({ tone: 'ok', text: 'معیار موفقیت همراه با سابقه تغییر به‌روزرسانی شد (برای ذخیره نهایی دکمه ذخیره را بزنید).' });
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-ink-primary">پیکربندی عملیاتی پایلوت (موج اول ۲۰ تا ۵۰ نفر)</h3>
          <span className="rounded-lg bg-amber-warm-50 px-2.5 py-1 text-[11px] font-bold text-amber-warm-700">
            پاداش‌های مالی واقعی قفل و غیرفعال است
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-ink-primary">نام پایلوت</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink-primary">تاریخ شروع</label>
            <input
              type="date"
              dir="ltr"
              disabled={!isAdmin}
              value={draft.startDateIso}
              onChange={(e) => setDraft({ ...draft, startDateIso: e.target.value })}
              className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink-primary">تاریخ پایان</label>
            <input
              type="date"
              dir="ltr"
              disabled={!isAdmin}
              value={draft.endDateIso}
              onChange={(e) => setDraft({ ...draft, endDateIso: e.target.value })}
              className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink-primary">
              تعداد هدف شرکت‌کنندگان (پیشنهاد: ۲۰ تا ۵۰ نفر)
            </label>
            <input
              type="number"
              min={1}
              max={500}
              disabled={!isAdmin}
              value={draft.targetParticipantsCount}
              onChange={(e) =>
                setDraft({ ...draft, targetParticipantsCount: Number(e.target.value) || 0 })
              }
              className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink-primary">
              واحدهای سازمانی (با ویرگول جدا کنید — پیش‌فرض تحمیلی ندارد)
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={unitsText}
              onChange={(e) => setUnitsText(e.target.value)}
              placeholder="مثال: واحد فروش منتخب، واحد آموزش"
              className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-ink-primary">اهداف پایلوت (هر هدف در یک خط)</label>
            <textarea
              rows={3}
              disabled={!isAdmin}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-xs leading-6"
            />
          </div>
        </div>

        {/* Selected scope */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl bg-canvas p-3">
            <p className="text-xs font-bold text-ink-primary">
              محصولات منتخب ({formatNumber(draft.selectedProductIds.length, numeralLocale)})
            </p>
            <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
              {products.map((p) => (
                <label key={p.id} className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={draft.selectedProductIds.includes(p.id)}
                    onChange={() =>
                      setDraft({
                        ...draft,
                        selectedProductIds: toggleInList(draft.selectedProductIds, p.id),
                      })
                    }
                    className="accent-crimson-600"
                  />
                  <span className="truncate">{p.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-canvas p-3">
            <p className="text-xs font-bold text-ink-primary">
              مسیرهای یادگیری منتخب ({formatNumber(draft.selectedLearningPathIds.length, numeralLocale)})
            </p>
            <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
              {learningPaths.map((lp) => (
                <label key={lp.id} className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={draft.selectedLearningPathIds.includes(lp.id)}
                    onChange={() =>
                      setDraft({
                        ...draft,
                        selectedLearningPathIds: toggleInList(draft.selectedLearningPathIds, lp.id),
                      })
                    }
                    className="accent-crimson-600"
                  />
                  <span className="truncate">{lp.titleFa}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-canvas p-3">
            <p className="text-xs font-bold text-ink-primary">
              رقابت‌های منتخب ({formatNumber(draft.selectedCompetitionIds.length, numeralLocale)})
            </p>
            <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
              {competitions.length === 0 ? (
                <p className="text-[11px] text-ink-muted">رقابتی تعریف نشده است.</p>
              ) : (
                competitions.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={draft.selectedCompetitionIds.includes(c.id)}
                      onChange={() =>
                        setDraft({
                          ...draft,
                          selectedCompetitionIds: toggleInList(draft.selectedCompetitionIds, c.id),
                        })
                      }
                      className="accent-crimson-600"
                    />
                    <span className="truncate">{c.titleFa}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Assessment Strategy */}
        <div className="mt-4 rounded-2xl border border-border-hairline bg-surface-subtle p-3.5 text-xs">
          <p className="font-bold text-ink-primary">راهبرد ارزیابی آموزشی</p>
          <div className="mt-2 flex flex-wrap gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={draft.assessmentStrategy.useSeparatePostQuestions}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    assessmentStrategy: {
                      ...draft.assessmentStrategy,
                      useSeparatePostQuestions: e.target.checked,
                    },
                  })
                }
                className="accent-crimson-600"
              />
              <span>استفاده از سؤالات متفاوت برای پس‌آزمون</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={draft.assessmentStrategy.enableComparisonGroup}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    assessmentStrategy: {
                      ...draft.assessmentStrategy,
                      enableComparisonGroup: e.target.checked,
                    },
                  })
                }
                className="accent-crimson-600"
              />
              <span>پشتیبانی از گروه مقایسه / اجرای مرحله‌ای</span>
            </label>
          </div>
        </div>

        {/* Success Criteria */}
        <div className="mt-5 border-t border-border-hairline pt-4">
          <h4 className="text-sm font-bold text-ink-primary">معیارهای موفقیت پیشنهادی (پیش از اجرا قابل تنظیم)</h4>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            این مقادیر «هدف پیشنهادی» هستند، نه نتایج اندازه‌گیری‌شده. تغییر پس از شروع پایلوت در تاریخچه ثبت می‌شود.
          </p>
          {config.status !== 'planning' ? (
            <input
              type="text"
              value={criteriaReason}
              onChange={(e) => setCriteriaReason(e.target.value)}
              placeholder="دلیل تغییر معیار پس از شروع پایلوت (الزامی)..."
              className="mt-2 min-h-[36px] w-full rounded-xl border border-amber-warm-100 bg-amber-warm-50 px-3 text-xs"
            />
          ) : null}
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {draft.successCriteria.map((sc) => (
              <div key={sc.id} className="flex items-center justify-between gap-2 rounded-2xl bg-canvas p-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-ink-primary">{sc.labelFa}</p>
                  <p className="text-[10px] text-ink-muted">
                    {sc.comparator === 'gte' ? 'حداقل' : 'حداکثر'} · تغییرات ثبت‌شده: {formatNumber(sc.history.length, numeralLocale)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={sc.targetValue}
                    onChange={(e) => handleCriterionChange(sc.id, Number(e.target.value))}
                    className="h-8 w-16 rounded-lg border border-border-hairline bg-surface px-2 text-center text-xs font-bold tabular-nums"
                  />
                  <span className="w-8 text-[10px] text-ink-muted">
                    {sc.unit === 'pp' ? 'درصد' : sc.unit === '%' ? '%' : 'مورد'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {feedback ? (
          <div
            className={`mt-4 rounded-xl p-3 text-xs font-medium ${
              feedback.tone === 'ok'
                ? 'bg-success-50 text-success-700'
                : 'bg-crimson-50 text-crimson-700'
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        {isAdmin ? (
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700"
            >
              ذخیره پیکربندی پایلوت
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

interface ParticipantsPanelProps {
  participants: PilotParticipant[];
  isAdmin: boolean;
  appDataMode: 'demo' | 'production';
  numeralLocale: NumeralLocale;
  onAddParticipant: (p: PilotParticipant) => void;
  onUpdateParticipant: (updated: PilotParticipant) => void;
}

export function ParticipantsPanel({
  participants,
  isAdmin,
  appDataMode,
  numeralLocale,
  onAddParticipant,
  onUpdateParticipant,
}: ParticipantsPanelProps) {
  const [name, setName] = useState('');
  const [dept, setDept] = useState('');
  const [studyGroup, setStudyGroup] = useState<'pilot' | 'comparison'>('pilot');
  const [prodAuthorized, setProdAuthorized] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleAdd = () => {
    setFormError(null);
    if (name.trim().length < 2) {
      setFormError('لطفاً نام یا برچسب شرکت‌کننده را وارد کنید.');
      return;
    }
    if (appDataMode === 'production' && !prodAuthorized) {
      setFormError('در حالت عملیاتی، تأیید صریح مدیر برای ثبت شرکت‌کننده واقعی الزامی است.');
      return;
    }
    onAddParticipant({
      id: `${appDataMode === 'demo' ? 'SYN' : 'EMP'}-${Date.now().toString(36).toUpperCase()}`,
      displayName: name.trim(),
      departmentLabel: dept.trim() || 'مشخص‌نشده',
      studyGroup,
      registrationStatus: 'registered',
      invitationStatus: appDataMode === 'production' ? 'authorized_pending' : 'draft',
      enrollmentDateIso: new Date().toISOString().slice(0, 10),
      participationStatus: 'not_started',
      completionStatus: 'not_started',
      loginCount: 0,
      activeLearningDays: 0,
      productsStudiedCount: 0,
      gamesCompletedCount: 0,
      questionsAnsweredCount: 0,
      accuracyPercent: 0,
      scheduledReviewsCompleted: 0,
      learningPathsCompleted: 0,
      competitionParticipationCount: 0,
      feedbackSubmittedCount: 0,
      isSynthetic: appDataMode === 'demo',
    });
    setName('');
    setDept('');
    setProdAuthorized(false);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-ink-primary">مدیریت شرکت‌کنندگان پایلوت</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              {appDataMode === 'demo'
                ? 'در حالت نمایشی، تنها داده‌های مصنوعی (Synthetic) نمایش داده می‌شوند و هیچ دعوت‌نامه واقعی ارسال نمی‌گردد.'
                : 'در حالت عملیاتی، فهرست به‌صورت پیش‌فرض خالی است و هیچ هویت جعلی ساخته نمی‌شود.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle px-2.5 py-1 text-[11px] font-bold text-ink-secondary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {formatNumber(participants.length, numeralLocale)} نفر ثبت‌شده
          </span>
        </div>

        {isAdmin ? (
          <div className="mt-4 space-y-2.5 rounded-2xl border border-border-hairline bg-canvas p-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={appDataMode === 'demo' ? 'برچسب شرکت‌کننده نمونه' : 'نام کارمند مجاز'}
                className="min-h-[38px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
              />
              <input
                type="text"
                value={dept}
                onChange={(e) => setDept(e.target.value)}
                placeholder="واحد سازمانی (اختیاری)"
                className="min-h-[38px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
              />
              <select
                value={studyGroup}
                onChange={(e) => setStudyGroup(e.target.value as 'pilot' | 'comparison')}
                className="min-h-[38px] rounded-xl border border-border-hairline bg-surface px-2.5 text-xs"
              >
                <option value="pilot">گروه پایلوت</option>
                <option value="comparison">گروه مقایسه</option>
              </select>
              <button
                type="button"
                onClick={handleAdd}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-3 text-xs font-bold text-white hover:bg-crimson-700"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>افزودن به فهرست</span>
              </button>
            </div>
            {appDataMode === 'production' ? (
              <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-amber-warm-700">
                <input
                  type="checkbox"
                  checked={prodAuthorized}
                  onChange={(e) => setProdAuthorized(e.target.checked)}
                  className="accent-crimson-600"
                />
                <span>تأیید می‌کنم که مجوز سازمانی برای ثبت این شرکت‌کننده واقعی وجود دارد (ارسال دعوت‌نامه خودکار انجام نمی‌شود).</span>
              </label>
            ) : null}
            {formError ? <p className="text-[11px] font-semibold text-crimson-700">{formError}</p> : null}
          </div>
        ) : null}

        {participants.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border-hairline p-6 text-center text-xs text-ink-muted">
            <Plus className="mx-auto mb-1.5 h-5 w-5 opacity-50" aria-hidden="true" />
            هنوز هیچ شرکت‌کننده‌ای ثبت نشده است.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px] text-right text-xs">
              <thead className="border-b border-border-hairline text-ink-muted">
                <tr>
                  <th className="py-2 font-semibold">شرکت‌کننده</th>
                  <th className="py-2 font-semibold">واحد / گروه</th>
                  <th className="py-2 font-semibold">دعوت</th>
                  <th className="py-2 font-semibold">مشارکت</th>
                  <th className="py-2 font-semibold">تکمیل</th>
                  <th className="py-2 font-semibold">فعالیت یادگیری</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {participants.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5">
                      <div className="font-bold text-ink-primary">{p.displayName}</div>
                      <div className="text-[10px] text-ink-muted">
                        <span dir="ltr" className="font-mono">{p.id}</span>
                        {p.isSynthetic ? ' · مصنوعی (دمو)' : ''}
                      </div>
                    </td>
                    <td className="py-2.5 text-ink-secondary">
                      <div>{p.departmentLabel}</div>
                      <span className="text-[10px] text-ink-muted">
                        {p.studyGroup === 'pilot' ? 'گروه پایلوت' : 'گروه مقایسه'}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <select
                        disabled={!isAdmin}
                        value={p.invitationStatus}
                        onChange={(e) =>
                          onUpdateParticipant({
                            ...p,
                            invitationStatus: e.target.value as ParticipantInvitationStatus,
                          })
                        }
                        className="rounded-lg border border-border-hairline bg-surface-subtle px-2 py-1 text-[11px]"
                      >
                        <option value="draft">پیش‌نویس</option>
                        <option value="authorized_pending">مجاز (در انتظار)</option>
                        <option value="sent">ارسال‌شده</option>
                        <option value="accepted">پذیرفته‌شده</option>
                        <option value="declined">رد‌شده</option>
                      </select>
                    </td>
                    <td className="py-2.5">
                      <select
                        disabled={!isAdmin}
                        value={p.participationStatus}
                        onChange={(e) =>
                          onUpdateParticipant({
                            ...p,
                            participationStatus: e.target.value as ParticipantParticipationStatus,
                          })
                        }
                        className="rounded-lg border border-border-hairline bg-surface-subtle px-2 py-1 text-[11px]"
                      >
                        <option value="not_started">شروع‌نشده</option>
                        <option value="active">فعال</option>
                        <option value="withdrawn">انصرافی</option>
                      </select>
                    </td>
                    <td className="py-2.5">
                      <select
                        disabled={!isAdmin}
                        value={p.completionStatus}
                        onChange={(e) =>
                          onUpdateParticipant({
                            ...p,
                            completionStatus: e.target.value as ParticipantCompletionStatus,
                          })
                        }
                        className="rounded-lg border border-border-hairline bg-surface-subtle px-2 py-1 text-[11px]"
                      >
                        <option value="not_started">شروع‌نشده</option>
                        <option value="in_progress">در حال انجام</option>
                        <option value="completed">تکمیل‌شده</option>
                      </select>
                    </td>
                    <td className="tabular-nums py-2.5 text-[11px] text-ink-secondary">
                      {formatNumber(p.questionsAnsweredCount, numeralLocale)} سؤال ({formatNumber(p.accuracyPercent, numeralLocale)}٪) ·{' '}
                      {formatNumber(p.gamesCompletedCount, numeralLocale)} بازی
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
