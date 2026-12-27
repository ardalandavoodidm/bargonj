import { useMemo } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';
import type {
  NumeralLocale,
  Question,
  QuestionAnswerInput,
  QuestionEvaluationResult,
} from '../../types/domain';
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from '../../utils/adminLogic';
import { formatNumber } from '../../utils/formatters';

interface QuestionRendererProps {
  question: Question;
  productName?: string;
  answer: QuestionAnswerInput;
  evaluation: QuestionEvaluationResult | null;
  numeralLocale: NumeralLocale;
  disabled?: boolean;
  matchingChoicesOverride?: string[];
  onChangeAnswer: (next: QuestionAnswerInput) => void;
}

/**
 * Reusable interactive question renderer for all 5 BARGONJ question types:
 * multiple_choice, true_false, select_all, matching, and fill_blank.
 */
export function QuestionRenderer({
  question,
  productName,
  answer,
  evaluation,
  numeralLocale,
  disabled = false,
  matchingChoicesOverride,
  onChangeAnswer,
}: QuestionRendererProps) {
  const locked = disabled || Boolean(evaluation);

  // Shuffled target choices for matching (stable per question ID)
  const matchingTargets = useMemo(() => {
    if (matchingChoicesOverride && matchingChoicesOverride.length > 0) {
      return matchingChoicesOverride;
    }
    const pairs = question.matchingPairs ?? [];
    const values = pairs.map((p) => p.match);
    // Deterministic rotation so options aren't always 1:1 aligned without flickering on re-renders
    if (values.length <= 1) return values;
    return [...values.slice(1), values[0]];
  }, [matchingChoicesOverride, question.id, question.matchingPairs]);

  const toggleSelectAllOption = (optionId: string) => {
    if (locked) return;
    const current = new Set(answer.selectedOptionIds ?? []);
    if (current.has(optionId)) {
      current.delete(optionId);
    } else {
      current.add(optionId);
    }
    onChangeAnswer({ ...answer, selectedOptionIds: [...current] });
  };

  return (
    <div className="space-y-5">
      {/* Meta header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-ink-muted">
          <span className="rounded-lg bg-surface-subtle px-2.5 py-1 font-semibold text-ink-primary">
            {QUESTION_TYPE_LABELS[question.questionType]}
          </span>
          <span className="rounded-lg bg-surface-subtle px-2.5 py-1 font-medium">
            سطح: {DIFFICULTY_LABELS[question.difficulty]}
          </span>
          {productName ? (
            <span className="font-medium text-crimson-700">{productName}</span>
          ) : null}
        </div>
        {question.isDemoContent ? (
          <span className="text-[11px] font-medium text-ink-muted">سؤال نمایشی</span>
        ) : null}
      </div>

      {/* Question Prompt */}
      <h3 className="text-lg font-extrabold leading-8 text-ink-primary sm:text-xl">
        {question.questionText}
      </h3>

      {question.questionType === 'select_all' ? (
        <p className="text-xs font-medium text-amber-warm-700">
          می‌توانید بیش از یک گزینه را انتخاب کنید؛ تمام موارد صحیح را علامت بزنید.
        </p>
      ) : null}

      {question.questionType === 'matching' ? (
        <p className="text-xs font-medium text-amber-warm-700">
          برای هر مورد، گزینه متناظر درست را از فهرست کشویی انتخاب کنید.
        </p>
      ) : null}

      {/* Answer Controls by Question Type */}
      {question.questionType === 'multiple_choice' ? (
        <div className="space-y-2.5" role="radiogroup" aria-label="گزینه‌های پاسخ">
          {question.options.map((option) => {
            const isSelected = answer.selectedOptionId === option.id;
            const isCorrectOpt = option.id === question.correctAnswer;

            let classes =
              'border-border-hairline bg-surface text-ink-primary hover:border-border-strong hover:bg-surface-subtle';
            if (evaluation) {
              if (isCorrectOpt) {
                classes = 'border-success-600 bg-success-50 text-success-700 font-semibold';
              } else if (isSelected && !isCorrectOpt) {
                classes = 'border-crimson-600 bg-crimson-50 text-crimson-700';
              } else {
                classes = 'border-border-hairline bg-surface-subtle text-ink-muted';
              }
            } else if (isSelected) {
              classes = 'border-crimson-600 bg-crimson-50 text-ink-primary font-semibold';
            }

            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={locked}
                onClick={() => onChangeAnswer({ ...answer, selectedOptionId: option.id })}
                className={`flex min-h-[54px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-right text-sm leading-6 transition-colors ${classes}`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    evaluation && isCorrectOpt
                      ? 'border-success-600 bg-success-600 text-white'
                      : isSelected
                        ? evaluation
                          ? 'border-crimson-600 bg-crimson-600 text-white'
                          : 'border-crimson-600 bg-crimson-600'
                        : 'border-border-strong bg-white'
                  }`}
                >
                  {evaluation && isCorrectOpt ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : isSelected && !evaluation ? (
                    <span className="h-2 w-2 rounded-full bg-white" />
                  ) : null}
                </span>
                <span className="flex-1">{option.text}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {question.questionType === 'true_false' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="درست یا نادرست">
          {[
            { id: 'true', label: 'درست' },
            { id: 'false', label: 'نادرست' },
          ].map((choice) => {
            const isSelected = answer.selectedOptionId === choice.id;
            const isCorrectOpt = choice.id === question.correctAnswer;

            let classes =
              'border-border-hairline bg-surface text-ink-primary hover:border-border-strong hover:bg-surface-subtle';
            if (evaluation) {
              if (isCorrectOpt) {
                classes = 'border-success-600 bg-success-50 text-success-700';
              } else if (isSelected && !isCorrectOpt) {
                classes = 'border-crimson-600 bg-crimson-50 text-crimson-700';
              } else {
                classes = 'border-border-hairline bg-surface-subtle text-ink-muted';
              }
            } else if (isSelected) {
              classes = 'border-crimson-600 bg-crimson-50 text-crimson-700';
            }

            return (
              <button
                key={choice.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={locked}
                onClick={() => onChangeAnswer({ ...answer, selectedOptionId: choice.id })}
                className={`flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border px-5 py-3 text-base font-bold transition-colors ${classes}`}
              >
                {evaluation && isCorrectOpt ? (
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                ) : evaluation && isSelected && !isCorrectOpt ? (
                  <XCircle className="h-5 w-5" aria-hidden="true" />
                ) : null}
                <span>{choice.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {question.questionType === 'select_all' ? (
        <div className="space-y-2.5" role="group" aria-label="انتخاب تمام گزاره‌های درست">
          {question.options.map((option) => {
            const selectedSet = new Set(answer.selectedOptionIds ?? []);
            const correctSet = new Set(question.correctOptionIds ?? []);
            const isSelected = selectedSet.has(option.id);
            const isCorrectOpt = correctSet.has(option.id);

            let classes =
              'border-border-hairline bg-surface text-ink-primary hover:border-border-strong hover:bg-surface-subtle';
            let statusNote = '';

            if (evaluation) {
              if (isCorrectOpt && isSelected) {
                classes = 'border-success-600 bg-success-50 text-success-700 font-semibold';
                statusNote = 'درست انتخاب شد';
              } else if (isCorrectOpt && !isSelected) {
                classes = 'border-amber-warm-500 bg-amber-warm-50 text-amber-warm-700 font-semibold';
                statusNote = 'گزاره درست (انتخاب نشده)';
              } else if (!isCorrectOpt && isSelected) {
                classes = 'border-crimson-600 bg-crimson-50 text-crimson-700';
                statusNote = 'نادرست (نباید انتخاب می‌شد)';
              } else {
                classes = 'border-border-hairline bg-surface-subtle text-ink-muted';
                statusNote = 'گزاره نادرست';
              }
            } else if (isSelected) {
              classes = 'border-crimson-600 bg-crimson-50 text-ink-primary font-semibold';
            }

            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                disabled={locked}
                onClick={() => toggleSelectAllOption(option.id)}
                className={`flex min-h-[54px] w-full items-start gap-3 rounded-2xl border px-4 py-3 text-right text-sm leading-6 transition-colors ${classes}`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    evaluation && isCorrectOpt
                      ? 'border-success-600 bg-success-600 text-white'
                      : isSelected
                        ? evaluation && !isCorrectOpt
                          ? 'border-crimson-600 bg-crimson-600 text-white'
                          : 'border-crimson-600 bg-crimson-600 text-white'
                        : 'border-border-strong bg-white'
                  }`}
                >
                  {isSelected || (evaluation && isCorrectOpt) ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : null}
                </span>
                <div className="flex-1">
                  <span>{option.text}</span>
                  {statusNote ? (
                    <span className="mt-1 block text-[11px] font-bold">{statusNote}</span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      ) : null}

      {question.questionType === 'matching' ? (
        <div className="space-y-3">
          {(question.matchingPairs ?? []).map((pair) => {
            const currentVal = answer.matchingSelections?.[pair.id] ?? '';
            const isPairCorrect = evaluation && currentVal === pair.match;
            const isPairWrong = evaluation && currentVal !== pair.match;

            return (
              <div
                key={pair.id}
                className={`flex flex-col gap-2.5 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                  isPairCorrect
                    ? 'border-success-600 bg-success-50/70'
                    : isPairWrong
                      ? 'border-crimson-600 bg-crimson-50/70'
                      : 'border-border-hairline bg-surface-subtle/60'
                }`}
              >
                <label
                  htmlFor={`match-${pair.id}`}
                  className="text-sm font-bold text-ink-primary sm:flex-1"
                >
                  {pair.prompt}
                </label>

                <div className="flex flex-col gap-1 sm:w-72">
                  <select
                    id={`match-${pair.id}`}
                    disabled={locked}
                    value={currentVal}
                    onChange={(e) =>
                      onChangeAnswer({
                        ...answer,
                        matchingSelections: {
                          ...(answer.matchingSelections ?? {}),
                          [pair.id]: e.target.value,
                        },
                      })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs font-semibold text-ink-primary focus:border-crimson-600 disabled:opacity-80"
                  >
                    <option value="">انتخاب پاسخ متناظر...</option>
                    {matchingTargets.map((target) => (
                      <option key={target} value={target}>
                        {target}
                      </option>
                    ))}
                  </select>
                  {isPairWrong ? (
                    <span className="text-[11px] font-semibold text-success-700">
                      پاسخ درست: {pair.match}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {question.questionType === 'fill_blank' ? (
        <div className="space-y-2.5">
          <label htmlFor={`blank-${question.id}`} className="block text-xs font-bold text-ink-secondary">
            کلمه یا عبارت مناسب جای خالی را وارد کنید:
          </label>
          <input
            id={`blank-${question.id}`}
            type="text"
            disabled={locked}
            value={answer.blankText ?? ''}
            onChange={(e) => onChangeAnswer({ ...answer, blankText: e.target.value })}
            placeholder="پاسخ خود را بنویسید..."
            className={`min-h-[50px] w-full rounded-2xl border px-4 text-sm font-semibold text-ink-primary focus:border-crimson-600 focus:bg-surface ${
              evaluation
                ? evaluation.isCorrect
                  ? 'border-success-600 bg-success-50/70'
                  : 'border-crimson-600 bg-crimson-50/70'
                : 'border-border-hairline bg-surface-subtle'
            }`}
          />
          {evaluation && !evaluation.isCorrect ? (
            <p className="text-xs font-bold text-success-700">
              پاسخ صحیح مورد انتظار: {question.correctAnswer}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Immediate Feedback & Educational Explanation */}
      {evaluation ? (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border p-4 sm:p-5 ${
            evaluation.isCorrect
              ? 'animate-pop-correct border-success-100 bg-success-50 text-success-700'
              : 'animate-shake-soft border-[#EBC4C7] bg-[#FDF2F3] text-crimson-700'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold">
              {evaluation.isCorrect ? (
                <>
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>پاسخ صحیح!</span>
                </>
              ) : evaluation.timedOut ? (
                <>
                  <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>زمان پاسخ‌گویی به پایان رسید</span>
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>پاسخ نیازمند مرور بیشتر است</span>
                </>
              )}
            </div>

            <div className="tabular-nums flex items-center gap-2 text-xs font-bold">
              <span className="rounded-lg bg-white/80 px-2.5 py-1 text-ink-primary">
                +{formatNumber(evaluation.earnedPoints, numeralLocale)} امتیاز
              </span>
              {evaluation.isCorrect && evaluation.speedBonus > 0 ? (
                <span className="text-[11px] font-semibold">
                  ({formatNumber(evaluation.basePoints, numeralLocale)} پایه +{' '}
                  {formatNumber(evaluation.speedBonus, numeralLocale)} سرعت)
                </span>
              ) : null}
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-xl bg-white/75 p-3.5 text-xs leading-6 text-ink-primary">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
            <div>
              <strong className="font-bold">توضیح آموزشی: </strong>
              <span>{evaluation.explanation}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
