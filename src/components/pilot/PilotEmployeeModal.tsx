import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, ClipboardCheck, Lock, MessageSquareHeart, X } from 'lucide-react';
import type { NumeralLocale, Question } from '../../types/domain';
import type {
  AssessmentPhase,
  PilotAssessmentAttempt,
  PilotSurveyRatings,
  PilotSurveyResponse,
} from '../../types/pilot';
import { formatNumber } from '../../utils/formatters';
import {
  SURVEY_DIMENSION_LABELS,
  buildBalancedAssessmentQuestions,
  gradeAssessmentAttempt,
} from '../../utils/pilotEngine';

interface PilotEmployeeModalProps {
  isOpen: boolean;
  initialMode: 'assessment' | 'survey';
  pilotId: string;
  participantId: string;
  participantName: string;
  departmentLabel?: string;
  selectedProductIds: string[];
  eligibleQuestions: Question[];
  existingAttempts: PilotAssessmentAttempt[];
  isDemoMode: boolean;
  numeralLocale: NumeralLocale;
  onClose: () => void;
  onSubmitAssessment: (attempt: PilotAssessmentAttempt) => { saved: boolean; error?: string };
  onSubmitSurvey: (response: PilotSurveyResponse) => void;
}

const DEFAULT_RATINGS: PilotSurveyRatings = {
  easeOfUse: 4,
  contentClarity: 4,
  gameEnjoyment: 4,
  recommendationRelevance: 4,
  motivationToContinue: 4,
  workplaceUsefulness: 4,
  technicalReliability: 4,
};

export function PilotEmployeeModal({
  isOpen,
  initialMode,
  pilotId,
  participantId,
  participantName,
  departmentLabel,
  selectedProductIds,
  eligibleQuestions,
  existingAttempts,
  isDemoMode,
  numeralLocale,
  onClose,
  onSubmitAssessment,
  onSubmitSurvey,
}: PilotEmployeeModalProps) {
  const [mode, setMode] = useState<'assessment' | 'survey'>(initialMode);
  const [phase, setPhase] = useState<AssessmentPhase>('baseline');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [assessmentMsg, setAssessmentMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [isAnonymous, setIsAnonymous] = useState(true);
  const [ratings, setRatings] = useState<PilotSurveyRatings>(DEFAULT_RATINGS);
  const [comment, setComment] = useState('');
  const [technicalIssue, setTechnicalIssue] = useState(false);
  const [surveyDone, setSurveyDone] = useState(false);

  const baselineAttempt = useMemo(
    () =>
      existingAttempts.find(
        (a) => a.pilotId === pilotId && a.participantId === participantId && a.phase === 'baseline'
      ),
    [existingAttempts, participantId, pilotId]
  );

  const form = useMemo(
    () =>
      buildBalancedAssessmentQuestions({
        eligibleQuestions,
        selectedProductIds,
        phase,
        excludeQuestionIds: baselineAttempt?.questionIds ?? [],
        maxQuestions: 5,
      }),
    [baselineAttempt?.questionIds, eligibleQuestions, phase, selectedProductIds]
  );

  if (!isOpen) return null;

  const isBaselineLocked = phase === 'baseline' && Boolean(baselineAttempt?.locked);

  const handleAssessmentSubmit = (event: FormEvent) => {
    event.preventDefault();
    setAssessmentMsg(null);
    if (isBaselineLocked) {
      setAssessmentMsg({
        tone: 'err',
        text: 'آزمون پایه قبلاً ثبت و قفل شده است تا امکان بازنویسی وجود نداشته باشد.',
      });
      return;
    }
    if (form.questions.length === 0) {
      setAssessmentMsg({ tone: 'err', text: 'سؤال منتشرشده‌ای برای این محدوده یافت نشد.' });
      return;
    }

    const graded = gradeAssessmentAttempt({
      questions: form.questions,
      answersByQuestionId: answers,
    });

    const attempt: PilotAssessmentAttempt = {
      id: `ASMT-${Date.now().toString(36).toUpperCase()}`,
      pilotId,
      participantId,
      participantLabel: participantName,
      phase,
      formId: form.formId,
      submittedAtIso: new Date().toISOString().slice(0, 10),
      questionIds: form.questions.map((q) => q.id),
      totalQuestions: graded.totalQuestions,
      correctCount: graded.correctCount,
      scorePercent: graded.scorePercent,
      byCategory: graded.byCategory,
      byProduct: graded.byProduct,
      locked: phase === 'baseline',
      isSynthetic: isDemoMode,
    };

    const result = onSubmitAssessment(attempt);
    if (!result.saved) {
      setAssessmentMsg({ tone: 'err', text: result.error || 'ثبت آزمون انجام نشد.' });
      return;
    }
    setAnswers({});
    setAssessmentMsg({
      tone: 'ok',
      text:
        phase === 'baseline'
          ? 'آزمون پایه شما با موفقیت ثبت و قفل شد (پاسخ‌های صحیح در این مرحله نمایش داده نمی‌شوند).'
          : `آزمون مرحله ${phase === 'post' ? 'نهایی' : 'ماندگاری'} با موفقیت ثبت شد.`,
    });
  };

  const handleSurveySubmit = (event: FormEvent) => {
    event.preventDefault();
    const response: PilotSurveyResponse = {
      id: `SRV-${Date.now().toString(36).toUpperCase()}`,
      pilotId,
      submittedAtIso: new Date().toISOString().slice(0, 10),
      isAnonymous,
      ...(isAnonymous ? {} : { participantId, departmentLabel }),
      ratings,
      comment: comment.trim() || undefined,
      technicalProblemReported: technicalIssue,
      isSynthetic: isDemoMode,
    };
    onSubmitSurvey(response);
    setComment('');
    setTechnicalIssue(false);
    setSurveyDone(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/45 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilot-employee-modal-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border-hairline p-4 sm:p-5">
          <div>
            <h2 id="pilot-employee-modal-title" className="text-base font-extrabold text-ink-primary">
              ارزیابی دانش و نظرسنجی پایلوت
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {isDemoMode
                ? 'حالت نمایشی: پاسخ‌ها فقط در مرورگر ذخیره می‌شوند و به هیچ کارمند واقعی ارسال نمی‌گردند.'
                : 'پاسخ‌های فردی با رعایت حریم خصوصی ذخیره می‌شوند.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره پایلوت"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="flex gap-2 border-b border-border-hairline px-4 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={() => setMode('assessment')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
              mode === 'assessment'
                ? 'bg-crimson-600 text-white'
                : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ارزیابی دانش (پایه / نهایی)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('survey');
              setSurveyDone(false);
            }}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
              mode === 'survey'
                ? 'bg-crimson-600 text-white'
                : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
            }`}
          >
            <MessageSquareHeart className="h-3.5 w-3.5" aria-hidden="true" />
            <span>نظرسنجی تجربه کاربری</span>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {mode === 'assessment' ? (
            <form onSubmit={handleAssessmentSubmit} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-subtle p-3 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: 'baseline', label: 'پیش‌آزمون (Baseline)' },
                    { id: 'post', label: 'پس‌آزمون (Post-Test)' },
                    { id: 'retention', label: 'ماندگاری (Retention)' },
                  ] as Array<{ id: AssessmentPhase; label: string }>).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPhase(p.id);
                        setAssessmentMsg(null);
                      }}
                      className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                        phase === p.id
                          ? 'bg-surface text-crimson-700 shadow-xs ring-1 ring-crimson-200'
                          : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-ink-muted">
                  فرم: <span dir="ltr" className="font-mono">{form.formId}</span>
                </span>
              </div>

              {phase !== 'baseline' && !form.hasSeparateQuestions ? (
                <p className="rounded-xl border border-amber-warm-100 bg-amber-warm-50 p-2.5 text-[11px] text-amber-warm-700">
                  به دلیل محدودیت تعداد سؤالات منتشرشده در محصولات منتخب، بخشی از سؤالات ممکن است با پیش‌آزمون مشترک باشند.
                </p>
              ) : null}

              {isBaselineLocked ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-success-100 bg-success-50 p-4 text-xs text-success-700">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-bold">پیش‌آزمون (Baseline) شما قبلاً ثبت و قفل شده است.</p>
                    <p className="mt-1">
                      برای حفظ دقت مقایسه آموزشی، تلاش مجدد نمره اولیه را بازنویسی نمی‌کند. می‌توانید پس از یادگیری از تب «پس‌آزمون» استفاده کنید.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {form.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-border-hairline bg-canvas p-3.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold leading-6 text-ink-primary">
                          {formatNumber(idx + 1, numeralLocale)}. {q.questionText}
                        </p>
                        <span className="shrink-0 rounded-md bg-surface-subtle px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                          {q.difficulty === 'easy' ? 'آسان' : q.difficulty === 'medium' ? 'متوسط' : 'دشوار'}
                        </span>
                      </div>

                      {q.questionType === 'multiple_choice' ? (
                        <div className="mt-2.5 space-y-1.5">
                          {q.options.map((opt) => (
                            <label
                              key={opt.id}
                              className="flex cursor-pointer items-center gap-2 rounded-xl bg-surface px-3 py-2 text-xs hover:bg-surface-subtle"
                            >
                              <input
                                type="radio"
                                name={q.id}
                                value={opt.id}
                                checked={answers[q.id] === opt.id}
                                onChange={(e) =>
                                  setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                className="accent-crimson-600"
                              />
                              <span>{opt.text}</span>
                            </label>
                          ))}
                        </div>
                      ) : null}

                      {q.questionType === 'true_false' ? (
                        <div className="mt-2.5 flex gap-2">
                          {[
                            { id: 'true', label: 'درست' },
                            { id: 'false', label: 'نادرست' },
                          ].map((opt) => (
                            <label
                              key={opt.id}
                              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-surface py-2 font-semibold hover:bg-surface-subtle"
                            >
                              <input
                                type="radio"
                                name={q.id}
                                value={opt.id}
                                checked={answers[q.id] === opt.id}
                                onChange={(e) =>
                                  setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                className="accent-crimson-600"
                              />
                              <span>{opt.label}</span>
                            </label>
                          ))}
                        </div>
                      ) : null}

                      {q.questionType === 'fill_blank' ? (
                        <input
                          type="text"
                          value={answers[q.id] ?? ''}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="پاسخ کوتاه را بنویسید..."
                          className="mt-2.5 min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                        />
                      ) : null}

                      {q.questionType === 'select_all' ? (
                        <div className="mt-2.5 space-y-1.5">
                          {q.options.map((opt) => {
                            const current = (answers[q.id] ?? '').split(',').filter(Boolean);
                            const checked = current.includes(opt.id);
                            return (
                              <label
                                key={opt.id}
                                className="flex cursor-pointer items-center gap-2 rounded-xl bg-surface px-3 py-2 text-xs hover:bg-surface-subtle"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = checked
                                      ? current.filter((v) => v !== opt.id)
                                      : [...current, opt.id];
                                    setAnswers((prev) => ({ ...prev, [q.id]: next.join(',') }));
                                  }}
                                  className="accent-crimson-600"
                                />
                                <span>{opt.text}</span>
                              </label>
                            );
                          })}
                        </div>
                      ) : null}

                      {q.questionType === 'matching' ? (
                        <p className="mt-2 rounded-lg bg-surface p-2 text-[11px] text-ink-muted">
                          این سؤال تطبیقی در آزمون کوتاه نمایشی به‌صورت خودارزیابی ثبت نمی‌شود.
                        </p>
                      ) : null}
                    </div>
                  ))}
                  <p className="text-[11px] text-ink-muted">
                    برای حفظ اعتبار علمی پایلوت، پاسخ‌های صحیح هنگام تکمیل ارزیابی نمایش داده نمی‌شوند.
                  </p>
                </div>
              )}

              {assessmentMsg ? (
                <div
                  className={`rounded-xl p-3 text-xs font-medium ${
                    assessmentMsg.tone === 'ok'
                      ? 'bg-success-50 text-success-700'
                      : 'bg-crimson-50 text-crimson-700'
                  }`}
                >
                  {assessmentMsg.text}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-xl bg-surface-subtle px-4 text-xs font-semibold text-ink-primary"
                >
                  بستن
                </button>
                {!isBaselineLocked ? (
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700"
                  >
                    ثبت پاسخ‌های ارزیابی
                  </button>
                ) : null}
              </div>
            </form>
          ) : surveyDone ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-success-600" aria-hidden="true" />
              <p className="mt-3 text-sm font-bold text-ink-primary">
                سپاس! بازخورد شما با موفقیت ثبت شد.
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {isAnonymous
                  ? 'این نظرسنجی به‌صورت کاملاً ناشناس ذخیره شد.'
                  : 'بازخورد شما در گزارش تجمیعی پایلوت لحاظ خواهد شد.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white"
              >
                بستن
              </button>
            </div>
          ) : (
            <form onSubmit={handleSurveySubmit} className="space-y-4">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border-hairline bg-surface-subtle p-3 text-xs">
                <div>
                  <span className="font-bold text-ink-primary">ارسال به‌صورت ناشناس</span>
                  <p className="text-[11px] text-ink-muted">
                    در صورت فعال‌بودن، نام و شناسه شما در رکورد نظرسنجی ذخیره نمی‌شود.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="h-4 w-4 accent-crimson-600"
                />
              </label>

              <div className="space-y-2.5">
                {(Object.entries(SURVEY_DIMENSION_LABELS) as Array<[keyof PilotSurveyRatings, string]>).map(
                  ([key, label]) => (
                    <div
                      key={key}
                      className="flex flex-col justify-between gap-2 rounded-2xl border border-border-hairline bg-canvas p-3 sm:flex-row sm:items-center"
                    >
                      <span className="text-xs font-semibold text-ink-primary">{label}</span>
                      <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
                        {[1, 2, 3, 4, 5].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setRatings((prev) => ({ ...prev, [key]: val }))}
                            className={`h-8 w-8 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                              ratings[key] === val
                                ? 'bg-crimson-600 text-white'
                                : 'bg-surface text-ink-secondary hover:bg-surface-subtle'
                            }`}
                          >
                            {formatNumber(val, numeralLocale)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={technicalIssue}
                  onChange={(e) => setTechnicalIssue(e.target.checked)}
                  className="h-4 w-4 accent-amber-warm-600"
                />
                <span>در طول پایلوت با مشکل فنی مواجه شدم</span>
              </label>

              <div>
                <label htmlFor="pilot-survey-comment" className="mb-1 block text-xs font-bold text-ink-primary">
                  پیشنهاد یا نظر تکمیلی (اختیاری)
                </label>
                <textarea
                  id="pilot-survey-comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="تجربه خود را کوتاه بنویسید..."
                  className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-xs leading-6"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-xl bg-surface-subtle px-4 text-xs font-semibold text-ink-primary"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700"
                >
                  ثبت نظرسنجی
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
