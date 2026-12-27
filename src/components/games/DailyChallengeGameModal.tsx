import { useEffect, useState } from 'react';
import { CheckCircle2, Coins, Loader2, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  createIdempotencyKey,
  gameApiClient,
  type SanitizedServerQuestion,
  type ServerGameSessionDto,
} from '../../services/api/gameApiClient';
import { ApiClientError } from '../../services/api/apiClient';
import type {
  GameSessionResult,
  NumeralLocale,
  Product,
  Question,
  QuestionAnswerInput,
  QuestionEvaluationResult,
} from '../../types/domain';
import {
  DEFAULT_SCORING_CONFIG,
  calculateGameSessionResult,
  evaluateQuestionAnswer,
  hasSubmittedAnswerInput,
} from '../../utils/gameEngine';
import { formatNumber } from '../../utils/formatters';
import { QuestionRenderer } from './QuestionRenderer';

interface DailyChallengeGameModalProps {
  isOpen: boolean;
  dailyKey: string;
  question: Question | null;
  product?: Product;
  isAlreadyCompleted: boolean;
  numeralLocale: NumeralLocale;
  onClose: () => void;
  onCompleteSession: (result: GameSessionResult) => void;
  onOpenRelatedProduct: (productId: string) => void;
}

function mapSanitizedQuestion(sq: SanitizedServerQuestion): Question {
  return {
    id: sq.id,
    questionText: sq.prompt,
    questionType: sq.questionType,
    options: sq.options ?? [],
    matchingPairs: (sq.matchingPrompts ?? []).map((p) => ({
      id: p.id,
      prompt: p.prompt,
      match: '',
    })),
    correctAnswer: '',
    explanation: '',
    relatedProductId: sq.productId,
    relatedCategory: 'other',
    difficulty: sq.difficulty,
    educationalObjective: '',
    contentSource: '',
    sourceVerified: true,
    contentStatus: 'Published',
    author: '',
    lastUpdated: '',
    isDemoContent: false,
    version: sq.versionNumber,
    versionHistory: [],
  };
}

/**
 * Daily Challenge modal powered by server-authoritative NestJS game APIs in Production/API mode.
 * Zero local grading or duplicate SoliCoin payouts in Production.
 */
export function DailyChallengeGameModal({
  isOpen,
  dailyKey,
  question,
  product,
  isAlreadyCompleted,
  numeralLocale,
  onClose,
  onCompleteSession,
  onOpenRelatedProduct,
}: DailyChallengeGameModalProps) {
  const { isApiAuthMode, isProduction } = useAuth();
  const useServerEngine = isApiAuthMode || isProduction;

  const [answer, setAnswer] = useState<QuestionAnswerInput>({});
  const [evaluation, setEvaluation] = useState<QuestionEvaluationResult | null>(null);
  const [startedAt] = useState(() => Date.now());

  const [serverLoading, setServerLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverSession, setServerSession] = useState<ServerGameSessionDto | null>(null);
  const [serverCompleted, setServerCompleted] = useState(false);
  const [serverQuestion, setServerQuestion] = useState<SanitizedServerQuestion | null>(null);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen || !useServerEngine) return;
    let active = true;
    setServerLoading(true);
    setServerError(null);
    setEvaluation(null);
    setAnswer({});

    void gameApiClient
      .getDailyChallenge()
      .then(async (res) => {
        if (!active) return;
        const dc = res.data;
        setServerCompleted(dc.alreadyCompleted);
        setServerQuestion(dc.question);
        if (dc.available && !dc.alreadyCompleted) {
          const sessionRes = await gameApiClient.startSession({ mode: 'daily_challenge' });
          if (!active) return;
          setServerSession(sessionRes.data);
          const first = sessionRes.data.questions[0]?.question;
          if (first) setServerQuestion(first);
        }
      })
      .catch((err) => {
        if (!active) return;
        setServerError(
          err instanceof ApiClientError
            ? err.message
            : 'دریافت چالش روزانه از سرور ناموفق بود.'
        );
      })
      .finally(() => {
        if (active) setServerLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, useServerEngine]);

  if (!isOpen) return null;

  const effectiveQuestion = useServerEngine
    ? serverQuestion
      ? mapSanitizedQuestion(serverQuestion)
      : null
    : question;
  const effectiveCompleted = useServerEngine ? serverCompleted : isAlreadyCompleted;
  const canSubmit =
    Boolean(effectiveQuestion) &&
    !evaluation &&
    !submitting &&
    !serverLoading &&
    hasSubmittedAnswerInput(effectiveQuestion!, answer);

  const handleSubmit = async () => {
    if (!effectiveQuestion || evaluation || submitting) return;

    if (useServerEngine) {
      if (!serverSession || !serverQuestion) {
        setServerError('نشست چالش روزانه روی سرور آماده نیست.');
        return;
      }
      setSubmitting(true);
      setServerError(null);
      try {
        const ansRes = await gameApiClient.submitAnswer(
          serverSession.id,
          {
            questionId: serverQuestion.id,
            expectedQuestionVersion: serverQuestion.versionNumber,
            selectedOptionId: answer.selectedOptionId,
            selectedOptionIds: answer.selectedOptionIds,
            matchingSelections: answer.matchingSelections,
            blankText: answer.blankText,
          },
          createIdempotencyKey(`daily-ans-${dailyKey}`)
        );
        const ans = ansRes.data.answer;
        const mappedEval: QuestionEvaluationResult = {
          questionId: ans.questionId,
          questionText: effectiveQuestion.questionText,
          questionType: effectiveQuestion.questionType,
          productId: effectiveQuestion.relatedProductId,
          categoryId: effectiveQuestion.relatedCategory,
          difficulty: effectiveQuestion.difficulty,
          isCorrect: ans.isCorrect,
          timedOut: ans.timedOut,
          timeSpentSeconds: Math.round(ans.responseTimeMs / 1000),
          basePoints: ans.basePoints,
          speedBonus: ans.speedBonus,
          earnedPoints: ans.earnedPoints,
          explanation: ans.explanation ?? '',
          selectedAnswerSummary: ans.selectedAnswerSummary ?? '—',
          correctAnswerSummary: ans.correctAnswerSummary ?? '—',
        };
        setEvaluation(mappedEval);

        const doneRes = await gameApiClient.completeSession(serverSession.id);
        const sr = doneRes.data.result;
        setServerCompleted(true);
        onCompleteSession({
          id: sr.sessionId,
          mode: 'daily_challenge',
          modeLabelFa: 'چالش روزانه',
          completedAt: sr.completedAt,
          isoDate: sr.completedAt.slice(0, 10),
          totalQuestions: sr.totalQuestions,
          correctCount: sr.correctCount,
          incorrectCount: sr.incorrectCount,
          accuracyPercent: sr.accuracyPercent,
          totalTimeSpentSeconds: sr.durationSeconds,
          totalPoints: sr.totalPoints,
          basePointsTotal: sr.basePointsTotal,
          speedBonusTotal: sr.speedBonusTotal,
          rewardCoins: sr.coinsCreditedTotal,
          rewardXp: sr.xpCreditedTotal,
          productsCoveredIds: [mappedEval.productId],
          incorrectQuestionIds: mappedEval.isCorrect ? [] : [mappedEval.questionId],
          answers: [mappedEval],
          configSnapshot: {
            mode: 'daily_challenge',
            categoryId: 'all',
            productId: 'all',
            difficulty: 'all',
            questionCount: 5,
          },
          dailyChallengeKey: dailyKey,
        });
      } catch (err) {
        setServerError(
          err instanceof ApiClientError ? err.message : 'ثبت چالش روزانه روی سرور ناموفق بود.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Isolated local demo mode ONLY
    const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const evaluated = evaluateQuestionAnswer({
      question: effectiveQuestion,
      answer,
      timeSpentSeconds: elapsed,
      timeLimitSeconds: null,
      scoringConfig: DEFAULT_SCORING_CONFIG,
    });
    setEvaluation(evaluated);

    if (!isAlreadyCompleted) {
      const session = calculateGameSessionResult({
        config: {
          mode: 'daily_challenge',
          categoryId: effectiveQuestion.relatedCategory,
          productId: effectiveQuestion.relatedProductId,
          difficulty: effectiveQuestion.difficulty,
          questionCount: 5,
        },
        evaluations: [evaluated],
        scoringConfig: DEFAULT_SCORING_CONFIG,
        dailyChallengeKey: dailyKey,
      });
      onCompleteSession(session);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-challenge-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-hairline px-6 py-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-warm-700">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {useServerEngine
                  ? 'چالش روزانه · ارزیابی سمت سرور'
                  : 'چالش روزانه · از بانک سؤال منتشرشده'}
              </span>
            </p>
            <h2 id="daily-challenge-title" className="mt-1 text-lg font-extrabold text-ink-primary">
              {effectiveCompleted ? 'مرور چالش امروز' : 'پاسخ به چالش امروز'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن چالش روزانه"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-5">
          {serverLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-ink-muted">
              <Loader2 className="h-5 w-5 animate-spin text-crimson-600" aria-hidden="true" />
              <span>در حال بارگذاری چالش روزانه از سرور...</span>
            </div>
          ) : serverError ? (
            <div className="rounded-2xl border border-crimson-200 bg-crimson-50 p-4 text-xs font-bold leading-6 text-crimson-700">
              {serverError}
            </div>
          ) : !effectiveQuestion ? (
            <div className="rounded-2xl bg-surface-subtle p-6 text-center text-sm text-ink-muted">
              در حال حاضر سؤال منتشرشده و تأییدشده‌ای برای چالش روزانه موجود نیست.
            </div>
          ) : effectiveCompleted && !evaluation ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 rounded-2xl bg-success-50 p-4 text-sm font-bold text-success-700">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>چالش امروز قبلاً تکمیل شده است و پاداش آن ثبت گردیده.</span>
              </div>
              <div className="rounded-2xl border border-border-hairline bg-surface-subtle p-4 text-sm leading-7">
                <p className="font-bold text-ink-primary">{effectiveQuestion.questionText}</p>
                {effectiveQuestion.explanation ? (
                  <p className="mt-2 text-xs text-ink-secondary">{effectiveQuestion.explanation}</p>
                ) : null}
              </div>
            </div>
          ) : (
            <QuestionRenderer
              question={effectiveQuestion}
              productName={product?.name}
              answer={answer}
              evaluation={evaluation}
              numeralLocale={numeralLocale}
              disabled={submitting}
              matchingChoicesOverride={serverQuestion?.matchingChoices}
              onChangeAnswer={setAnswer}
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline bg-surface-subtle px-6 py-4">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted tabular-nums">
            <Coins className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
            <span>
              {effectiveCompleted
                ? 'پاداش امروز دریافت شده است'
                : useServerEngine
                  ? 'پاداش واقعی پس از تأیید پاسخ روی سرور واریز می‌شود'
                  : `پاداش پاسخ صحیح: ${formatNumber(
                      DEFAULT_SCORING_CONFIG.dailyChallengeRewardCoins,
                      numeralLocale
                    )} سولی‌کوین نمایشی`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {effectiveQuestion && (evaluation || effectiveCompleted) ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRelatedProduct(effectiveQuestion.relatedProductId);
                }}
                className="min-h-[42px] rounded-xl bg-success-600 px-5 text-xs font-bold text-white hover:bg-success-700 whitespace-nowrap"
              >
                مطالعه کارت محصول
              </button>
            ) : null}

            {effectiveQuestion && !effectiveCompleted && !evaluation ? (
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => void handleSubmit()}
                className="min-h-[42px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                {submitting ? 'در حال ثبت...' : 'ثبت پاسخ'}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
