import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock, Loader2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  createIdempotencyKey,
  gameApiClient,
  type ApiGameMode,
  type SanitizedServerQuestion,
  type ServerGameSessionDto,
} from '../../services/api/gameApiClient';
import { ApiClientError } from '../../services/api/apiClient';
import { sanitizeUuidFilter } from '../../services/repositories/apiMappers';
import type {
  GameConfig,
  GameSessionResult,
  NumeralLocale,
  Product,
  Question,
  QuestionAnswerInput,
  QuestionEvaluationResult,
  ScoringConfig,
} from '../../types/domain';
import {
  DEFAULT_SCORING_CONFIG,
  calculateGameSessionResult,
  evaluateQuestionAnswer,
  getGameModeLabel,
  hasSubmittedAnswerInput,
} from '../../utils/gameEngine';
import { formatNumber } from '../../utils/formatters';
import { ProgressBar } from '../ui/ProgressBar';
import { QuestionRenderer } from './QuestionRenderer';

interface GameSessionPlayerProps {
  config: GameConfig;
  questions: Question[];
  products: Product[];
  numeralLocale: NumeralLocale;
  scoringConfig?: ScoringConfig;
  onComplete: (result: GameSessionResult) => void;
  onExit: () => void;
}

function mapSanitizedQuestionToUi(sq: SanitizedServerQuestion): Question {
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

function mapConfigModeToApiMode(mode: GameConfig['mode']): ApiGameMode {
  if (
    mode === 'quick_quiz' ||
    mode === 'correct_statements' ||
    mode === 'product_challenge' ||
    mode === 'daily_challenge' ||
    mode === 'smart_review'
  ) {
    return mode;
  }
  return 'quick_quiz';
}

export function GameSessionPlayer({
  config,
  questions,
  products,
  numeralLocale,
  scoringConfig = DEFAULT_SCORING_CONFIG,
  onComplete,
  onExit,
}: GameSessionPlayerProps) {
  const { isApiAuthMode, isProduction } = useAuth();
  const useServerEngine = isApiAuthMode || isProduction;

  const [serverSession, setServerSession] = useState<ServerGameSessionDto | null>(null);
  const [serverLoading, setServerLoading] = useState(useServerEngine);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completing, setCompleting] = useState(false);
  const startedRef = useRef(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answer, setAnswer] = useState<QuestionAnswerInput>({});
  const [currentEval, setCurrentEval] = useState<QuestionEvaluationResult | null>(null);
  const [evaluations, setEvaluations] = useState<QuestionEvaluationResult[]>([]);
  const [confirmExit, setConfirmExit] = useState(false);

  const timeLimit = useServerEngine
    ? serverSession?.timeLimitPerQuestionSec ?? null
    : scoringConfig.timerSecondsByMode[config.mode];
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Start real server-authoritative game session in Production/API mode
  useEffect(() => {
    if (!useServerEngine || startedRef.current) return;
    startedRef.current = true;
    let active = true;

    setServerLoading(true);
    setServerError(null);
    void gameApiClient
      .startSession({
        mode: mapConfigModeToApiMode(config.mode),
        categorySlug: config.categoryId !== 'all' ? config.categoryId : undefined,
        productId: sanitizeUuidFilter(config.productId),
        difficulty: config.difficulty !== 'all' ? config.difficulty : undefined,
        questionCount: config.questionCount,
      })
      .then((res) => {
        if (!active) return;
        setServerSession(res.data);
        setCurrentIndex(0);
        setElapsedSeconds(0);
      })
      .catch((err) => {
        if (!active) return;
        setServerError(
          err instanceof ApiClientError
            ? err.message
            : 'ایجاد نشست بازی روی سرور ناموفق بود. بازی محلی در حالت عملیاتی مجاز نیست.'
        );
      })
      .finally(() => {
        if (active) setServerLoading(false);
      });

    return () => {
      active = false;
    };
  }, [config.categoryId, config.difficulty, config.mode, config.productId, config.questionCount, useServerEngine]);

  const activeServerItem = useServerEngine ? serverSession?.questions[currentIndex] : undefined;
  const currentQuestion = useServerEngine
    ? activeServerItem
      ? mapSanitizedQuestionToUi(activeServerItem.question)
      : undefined
    : questions[currentIndex];
  const totalQuestions = useServerEngine
    ? serverSession?.questions.length ?? 0
    : questions.length;
  const isLastQuestion = totalQuestions > 0 && currentIndex === totalQuestions - 1;
  const productById = new Map(products.map((p) => [p.id, p]));

  const submitAnswer = useCallback(
    async (timedOut = false) => {
      if (!currentQuestion || currentEval || submitting) return;
      if (!timedOut && !hasSubmittedAnswerInput(currentQuestion, answer)) return;

      if (useServerEngine) {
        if (!serverSession || !activeServerItem) return;
        setSubmitting(true);
        setServerError(null);
        try {
          const payload = timedOut
            ? {
                questionId: activeServerItem.question.id,
                expectedQuestionVersion: activeServerItem.question.versionNumber,
              }
            : {
                questionId: activeServerItem.question.id,
                expectedQuestionVersion: activeServerItem.question.versionNumber,
                selectedOptionId: answer.selectedOptionId,
                selectedOptionIds: answer.selectedOptionIds,
                matchingSelections: answer.matchingSelections,
                blankText: answer.blankText,
              };
          const res = await gameApiClient.submitAnswer(
            serverSession.id,
            payload,
            createIdempotencyKey(`ans-${activeServerItem.question.id}`)
          );
          const ans = res.data.answer;
          const mappedEval: QuestionEvaluationResult = {
            questionId: ans.questionId,
            questionText: currentQuestion.questionText,
            questionType: currentQuestion.questionType,
            productId: currentQuestion.relatedProductId,
            categoryId: currentQuestion.relatedCategory,
            difficulty: currentQuestion.difficulty,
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
          setCurrentEval(mappedEval);
          setEvaluations((prev) => [...prev, mappedEval]);
        } catch (err) {
          setServerError(
            err instanceof ApiClientError ? err.message : 'ثبت پاسخ در سرور با خطا مواجه شد.'
          );
        } finally {
          setSubmitting(false);
        }
        return;
      }

      // Isolated local demo mode ONLY
      const evaluated = evaluateQuestionAnswer({
        question: currentQuestion,
        answer: timedOut ? {} : answer,
        timeSpentSeconds: timedOut && timeLimit ? timeLimit : elapsedSeconds,
        timeLimitSeconds: timeLimit,
        timedOut,
        scoringConfig,
      });

      setCurrentEval(evaluated);
      setEvaluations((prev) => [...prev, evaluated]);
    },
    [
      activeServerItem,
      answer,
      currentEval,
      currentQuestion,
      elapsedSeconds,
      scoringConfig,
      serverSession,
      submitting,
      timeLimit,
      useServerEngine,
    ]
  );

  // Per-question timer (stops immediately once answered)
  useEffect(() => {
    if (!currentQuestion || currentEval || serverLoading || submitting) return;

    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (timeLimit && next >= timeLimit) {
          window.clearInterval(timer);
          return timeLimit;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [currentEval, currentIndex, currentQuestion, serverLoading, submitting, timeLimit]);

  // Trigger timeout grading cleanly when countdown reaches 0
  useEffect(() => {
    if (!currentEval && !submitting && !serverLoading && timeLimit && elapsedSeconds >= timeLimit) {
      void submitAnswer(true);
    }
  }, [currentEval, elapsedSeconds, serverLoading, submitAnswer, submitting, timeLimit]);

  const handleExit = async () => {
    if (useServerEngine && serverSession && serverSession.status === 'IN_PROGRESS') {
      await gameApiClient.abandonSession(serverSession.id).catch(() => undefined);
    }
    onExit();
  };

  if (useServerEngine && serverLoading) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center justify-center gap-3 rounded-3xl border border-border-hairline bg-surface p-10 text-center shadow-[var(--shadow-card)]">
        <Loader2 className="h-6 w-6 animate-spin text-crimson-600" aria-hidden="true" />
        <p className="text-sm font-bold text-ink-primary">در حال دریافت سؤالات تأییدشده از سرور...</p>
      </div>
    );
  }

  if (useServerEngine && serverError && !serverSession) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 rounded-3xl border border-crimson-200 bg-crimson-50 p-6 text-right">
        <p className="text-sm font-bold text-crimson-700">{serverError}</p>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700"
        >
          بازگشت
        </button>
      </div>
    );
  }

  if (!currentQuestion) {
    return null;
  }

  const progressPercent =
    totalQuestions > 0
      ? Math.round(((currentIndex + (currentEval ? 1 : 0)) / totalQuestions) * 100)
      : 0;
  const remainingSeconds = timeLimit ? Math.max(0, timeLimit - elapsedSeconds) : null;
  const isTimerUrgent = remainingSeconds !== null && remainingSeconds <= 7 && !currentEval;
  const canSubmit = !currentEval && !submitting && hasSubmittedAnswerInput(currentQuestion, answer);
  const runningScore = evaluations.reduce((sum, e) => sum + e.earnedPoints, 0);

  const handleNext = async () => {
    if (isLastQuestion) {
      if (useServerEngine && serverSession) {
        setCompleting(true);
        setServerError(null);
        try {
          const res = await gameApiClient.completeSession(serverSession.id);
          const sr = res.data.result;
          const mappedResult: GameSessionResult = {
            id: sr.sessionId,
            mode: sr.mode,
            modeLabelFa: getGameModeLabel(sr.mode),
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
            productsCoveredIds: Array.from(new Set(evaluations.map((e) => e.productId))),
            incorrectQuestionIds: evaluations.filter((e) => !e.isCorrect).map((e) => e.questionId),
            answers: evaluations,
            configSnapshot: config,
          };
          onComplete(mappedResult);
        } catch (err) {
          setServerError(
            err instanceof ApiClientError
              ? err.message
              : 'نهایی‌سازی نتیجه بازی در سرور با خطا مواجه شد.'
          );
        } finally {
          setCompleting(false);
        }
        return;
      }

      const finalResult = calculateGameSessionResult({
        config,
        evaluations,
        scoringConfig,
      });
      onComplete(finalResult);
      return;
    }

    setCurrentIndex((prev) => prev + 1);
    setAnswer({});
    setCurrentEval(null);
    setElapsedSeconds(0);
    setServerError(null);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Top HUD Bar */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-crimson-600">
              {getGameModeLabel(config.mode)}
              {useServerEngine ? ' · نمره‌دهی سرور' : ''}
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-ink-primary">
              سؤال {formatNumber(currentIndex + 1, numeralLocale)} از{' '}
              {formatNumber(totalQuestions, numeralLocale)}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="tabular-nums rounded-xl bg-surface-subtle px-3 py-1.5 text-xs font-bold text-ink-primary">
              امتیاز فعلی: {formatNumber(runningScore, numeralLocale)}
            </span>

            {remainingSeconds !== null ? (
              <span
                aria-label={`زمان باقی‌مانده: ${remainingSeconds} ثانیه`}
                className={`tabular-nums inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
                  isTimerUrgent
                    ? 'bg-amber-warm-100 text-amber-warm-700'
                    : 'bg-surface-subtle text-ink-secondary'
                }`}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatNumber(remainingSeconds, numeralLocale)} ثانیه
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              aria-label="خروج از بازی"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink-primary"
            >
              <X className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-3.5">
          <ProgressBar
            value={progressPercent}
            ariaLabel="پیشرفت بازی"
            barClassName="bg-crimson-600"
            heightClassName="h-2"
            minVisiblePercent={5}
          />
        </div>

        {confirmExit ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-warm-50 px-4 py-3 text-xs text-amber-warm-700">
            <span className="font-semibold">
              با خروج پیش از پایان بازی، این جلسه در پیشرفت یادگیری ثبت نمی‌شود.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExit()}
                className="min-h-[34px] rounded-lg bg-crimson-600 px-3 font-bold text-white hover:bg-crimson-700"
              >
                بله، خروج
              </button>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="min-h-[34px] rounded-lg bg-surface px-3 font-semibold text-ink-primary hover:bg-surface-subtle"
              >
                ادامه بازی
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {serverError ? (
        <div className="rounded-2xl border border-crimson-200 bg-crimson-50 px-4 py-3 text-xs font-bold text-crimson-700">
          {serverError}
        </div>
      ) : null}

      {/* Main Question Card */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-7">
        <QuestionRenderer
          question={currentQuestion}
          productName={productById.get(currentQuestion.relatedProductId)?.name}
          answer={answer}
          evaluation={currentEval}
          numeralLocale={numeralLocale}
          disabled={submitting || completing}
          matchingChoicesOverride={activeServerItem?.question.matchingChoices}
          onChangeAnswer={setAnswer}
        />

        {/* Action Footer */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-5">
          <p className="text-[11px] text-ink-muted">
            {currentEval
              ? 'پاسخ ثبت شد؛ پس از مطالعه توضیح به مرحله بعد بروید.'
              : useServerEngine
                ? 'پاسخ‌ها و امتیاز نهایی به‌صورت کاملاً سمت سرور محاسبه و ثبت می‌شوند.'
                : `پاسخ درست: ${formatNumber(scoringConfig.correctPoints, numeralLocale)} امتیاز پایه`}
          </p>

          {!currentEval ? (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => void submitAnswer(false)}
              className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-crimson-600 px-6 text-sm font-bold text-white transition-colors hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
            >
              {submitting ? 'در حال ثبت...' : 'ثبت پاسخ'}
            </button>
          ) : (
            <button
              type="button"
              disabled={completing}
              onClick={() => void handleNext()}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-success-600 px-6 text-sm font-bold text-white transition-colors hover:bg-success-700 disabled:opacity-50 sm:w-auto"
            >
              <span>
                {completing
                  ? 'در حال نهایی‌سازی...'
                  : isLastQuestion
                    ? 'مشاهده نتیجه بازی'
                    : 'سؤال بعدی'}
              </span>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
