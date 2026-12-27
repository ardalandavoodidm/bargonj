import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Handshake,
  Swords,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import type {
  DemoColleagueProfile,
  DuelAnswerSummary,
  DuelRecord,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  Question,
  QuestionAnswerInput,
} from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { scoreDuelAnswer } from '../../utils/competitionEngine';
import { ProgressBar } from '../ui/ProgressBar';

interface NewDuelModalProps {
  colleagues: DemoColleagueProfile[];
  categories: ProductCategory[];
  products: Product[];
  numeralLocale: NumeralLocale;
  onClose: () => void;
  onCreateDuel: (params: {
    opponent: DemoColleagueProfile;
    categoryId: ProductCategoryId | 'all';
    productId: string | 'all';
    questionCount: 3 | 5 | 7;
  }) => void;
}

export function NewDuelModal({
  colleagues,
  categories,
  products,
  numeralLocale,
  onClose,
  onCreateDuel,
}: NewDuelModalProps) {
  const [opponentId, setOpponentId] = useState(colleagues[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState<ProductCategoryId | 'all'>('all');
  const [productId, setProductId] = useState<string | 'all'>('all');
  const [questionCount, setQuestionCount] = useState<3 | 5 | 7>(3);

  const filteredProducts =
    categoryId === 'all' ? products : products.filter((p) => p.category === categoryId);

  const handleSubmit = () => {
    const selectedOpponent = colleagues.find((c) => c.id === opponentId);
    if (!selectedOpponent) return;
    onCreateDuel({
      opponent: selectedOpponent,
      categoryId,
      productId,
      questionCount,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-duel-title"
    >
      <div className="animate-panel-in w-full max-w-lg rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-floating)] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
              <Swords className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="new-duel-title" className="text-base font-extrabold text-ink-primary">
                دعوت به دوئل یک‌به‌یک
              </h3>
              <p className="text-[11px] text-ink-muted">
                هر دو شرکت‌کننده دقیقاً با سؤالات و زمان یکسان رقابت می‌کنند (حریف شبیه‌سازی‌شده در دمو).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره دوئل"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-xs">
          <div>
            <label htmlFor="duel-opponent" className="mb-1.5 block font-bold text-ink-primary">
              انتخاب همکار (حریف شبیه‌سازی‌شده)
            </label>
            <select
              id="duel-opponent"
              value={opponentId}
              onChange={(e) => setOpponentId(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary focus:border-crimson-500 focus:outline-none"
            >
              {colleagues.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.fullName}
                  {col.departmentLabel ? ` · ${col.departmentLabel}` : ''} (شبیه‌سازی‌شده)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="duel-cat" className="mb-1.5 block font-bold text-ink-primary">
                دسته‌بندی محصول
              </label>
              <select
                id="duel-cat"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value as ProductCategoryId | 'all');
                  setProductId('all');
                }}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary focus:border-crimson-500 focus:outline-none"
              >
                <option value="all">همه دسته‌بندی‌ها</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.titleFa}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="duel-prod" className="mb-1.5 block font-bold text-ink-primary">
                محصول مشخص (اختیاری)
              </label>
              <select
                id="duel-prod"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary focus:border-crimson-500 focus:outline-none"
              >
                <option value="all">همه محصولات دسته</option>
                {filteredProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block font-bold text-ink-primary">تعداد سؤالات دوئل</span>
            <div className="grid grid-cols-3 gap-2">
              {([3, 5, 7] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setQuestionCount(cnt)}
                  className={`min-h-[40px] rounded-xl border text-xs font-extrabold transition-colors tabular-nums ${
                    questionCount === cnt
                      ? 'border-crimson-600 bg-crimson-600 text-white'
                      : 'border-border-hairline bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
                  }`}
                >
                  {formatNumber(cnt, numeralLocale)} سؤال
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-amber-warm-50 p-3 text-[11px] leading-5 text-amber-warm-700">
            قانون دوئل: پاسخ صحیح امتیاز اصلی ({formatNumber(100, numeralLocale)}) را دارد و سرعت تنها در صورت درست بودن پاسخ پاداش کوچک (تا {formatNumber(15, numeralLocale)}) می‌دهد. در صورت تساوی امتیاز، نتیجه «مساوی» ثبت می‌شود.
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleSubmit}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-crimson-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700"
          >
            <Swords className="h-4 w-4" aria-hidden="true" />
            <span>شروع دوئل</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-2xl border border-border-hairline bg-surface-subtle px-5 text-xs font-bold text-ink-secondary hover:bg-[#ECE7DF]"
          >
            انصراف
          </button>
        </div>
      </div>
    </div>
  );
}

interface DuelArenaModalProps {
  duel: DuelRecord;
  questions: Question[];
  currentUserId: string;
  numeralLocale: NumeralLocale;
  onClose: () => void;
  onComplete: (answers: DuelAnswerSummary[]) => DuelRecord;
}

export function DuelArenaModal({
  duel,
  questions,
  currentUserId,
  numeralLocale,
  onClose,
  onComplete,
}: DuelArenaModalProps) {
  const [index, setIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState('');
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [blankText, setBlankText] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(duel.timeLimitSeconds);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    earned: number;
    speedBonus: number;
    correctAnswerSummary: string;
    explanation: string;
  } | null>(null);
  const [answers, setAnswers] = useState<DuelAnswerSummary[]>([]);
  const [finalResult, setFinalResult] = useState<DuelRecord | null>(null);

  const currentQuestion = questions[index];
  const totalCount = questions.length;
  const opponentName =
    duel.challenger.id === currentUserId ? duel.opponent.name : duel.challenger.name;

  useEffect(() => {
    if (finalResult || feedback || !currentQuestion) return;
    setSecondsLeft(duel.timeLimitSeconds);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [index, finalResult, feedback, currentQuestion, duel.timeLimitSeconds]);

  useEffect(() => {
    if (secondsLeft === 0 && !feedback && !finalResult && currentQuestion) {
      handleSubmit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  const handleSubmit = (timedOut = false) => {
    if (!currentQuestion || feedback) return;
    const input: QuestionAnswerInput =
      currentQuestion.questionType === 'select_all'
        ? { selectedOptionIds }
        : currentQuestion.questionType === 'fill_blank'
          ? { blankText }
          : { selectedOptionId };

    const spent = timedOut ? duel.timeLimitSeconds : Math.max(1, duel.timeLimitSeconds - secondsLeft);
    const scored = scoreDuelAnswer({
      question: currentQuestion,
      answer: input,
      timeSpentSeconds: spent,
      timeLimitSeconds: duel.timeLimitSeconds,
      timedOut,
    });
    setAnswers((prev) => [...prev, scored.summary]);
    setFeedback({
      isCorrect: scored.summary.isCorrect,
      earned: scored.summary.totalPoints,
      speedBonus: scored.summary.speedBonus,
      correctAnswerSummary: scored.correctAnswerSummary,
      explanation: scored.explanation,
    });
  };

  const handleNext = () => {
    if (index + 1 >= totalCount) {
      const done = onComplete(answers);
      setFinalResult(done);
      return;
    }
    setIndex((i) => i + 1);
    setSelectedOptionId('');
    setSelectedOptionIds([]);
    setBlankText('');
    setFeedback(null);
  };

  const toggleMultiOption = (optId: string) => {
    setSelectedOptionIds((prev) =>
      prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId]
    );
  };

  if (finalResult) {
    const isWin = finalResult.winnerId === currentUserId;
    const isDraw = finalResult.winnerId === 'draw';
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="duel-result-title"
      >
        <div className="animate-panel-in w-full max-w-lg rounded-3xl border border-border-hairline bg-surface p-6 text-center shadow-[var(--shadow-floating)]">
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
              isWin
                ? 'bg-success-50 text-success-600'
                : isDraw
                  ? 'bg-amber-warm-50 text-amber-warm-600'
                  : 'bg-crimson-50 text-crimson-600'
            }`}
          >
            {isWin ? (
              <Trophy className="h-8 w-8" aria-hidden="true" />
            ) : isDraw ? (
              <Handshake className="h-8 w-8" aria-hidden="true" />
            ) : (
              <Swords className="h-8 w-8" aria-hidden="true" />
            )}
          </div>

          <h3 id="duel-result-title" className="mt-4 text-xl font-extrabold text-ink-primary">
            {isWin ? 'پیروزی در دوئل!' : isDraw ? 'نتیجه مساوی!' : 'پایان دوئل — فرصت دوباره!'}
          </h3>
          <p className="mt-1 text-xs leading-6 text-ink-secondary">{finalResult.resultNote}</p>

          <div className="mt-5 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl border border-success-100 bg-success-50/50 p-4">
              <p className="text-[11px] font-bold text-ink-muted">شما</p>
              <p className="tabular-nums mt-1 text-2xl font-extrabold text-ink-primary">
                {formatNumber(finalResult.challengerScore, numeralLocale)}
              </p>
              <p className="mt-1 text-[11px] text-ink-secondary tabular-nums">
                {formatNumber(finalResult.challengerCorrect, numeralLocale)} پاسخ صحیح
              </p>
            </div>
            <div className="rounded-2xl border border-border-hairline bg-surface-subtle p-4">
              <p className="text-[11px] font-bold text-ink-muted">
                {opponentName} (شبیه‌سازی‌شده)
              </p>
              <p className="tabular-nums mt-1 text-2xl font-extrabold text-ink-primary">
                {formatNumber(finalResult.opponentScore, numeralLocale)}
              </p>
              <p className="mt-1 text-[11px] text-ink-secondary tabular-nums">
                {formatNumber(finalResult.opponentCorrect, numeralLocale)} پاسخ صحیح
              </p>
            </div>
          </div>

          {isWin || isDraw ? (
            <p className="mt-4 rounded-xl bg-amber-warm-50 px-3 py-2 text-xs font-bold text-amber-warm-700 tabular-nums">
              پاداش ثبت‌شده در دفترکل: +{formatNumber(isWin ? finalResult.rewardCoins : Math.round(finalResult.rewardCoins * 0.5), numeralLocale)} سولی‌کوین · +{formatNumber(isWin ? finalResult.rewardXp : Math.round(finalResult.rewardXp * 0.5), numeralLocale)} XP
            </p>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-2xl bg-crimson-600 px-5 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700"
          >
            بازگشت به تاریخچه دوئل‌ها
          </button>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
        <div className="w-full max-w-md rounded-3xl bg-surface p-6 text-center">
          <p className="text-sm font-bold text-ink-primary">سؤال منتشرشده‌ای برای این فیلتر یافت نشد.</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 min-h-[42px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white"
          >
            بستن
          </button>
        </div>
      </div>
    );
  }

  const canSubmit =
    currentQuestion.questionType === 'select_all'
      ? selectedOptionIds.length > 0
      : currentQuestion.questionType === 'fill_blank'
        ? blankText.trim().length > 0
        : Boolean(selectedOptionId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="میدان دوئل آموزشی"
    >
      <div className="animate-panel-in max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-floating)] sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-border-hairline pb-3">
          <div>
            <p className="text-xs font-extrabold text-crimson-700">
              دوئل در برابر {opponentName} (حریف شبیه‌سازی‌شده)
            </p>
            <p className="text-[11px] text-ink-muted tabular-nums">
              سؤال {formatNumber(index + 1, numeralLocale)} از {formatNumber(totalCount, numeralLocale)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`tabular-nums inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                secondsLeft <= 7 ? 'bg-crimson-50 text-crimson-700' : 'bg-surface-subtle text-ink-primary'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{formatNumber(secondsLeft, numeralLocale)} ثانیه</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="خروج از دوئل"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-3">
          <ProgressBar
            value={Math.round(((index + (feedback ? 1 : 0)) / Math.max(1, totalCount)) * 100)}
            ariaLabel="پیشرفت دوئل"
            barClassName="bg-crimson-600"
            heightClassName="h-2"
          />
        </div>

        <div className="mt-5">
          <h4 className="text-sm font-extrabold leading-7 text-ink-primary sm:text-base">
            {currentQuestion.questionText}
          </h4>

          <div className="mt-4 space-y-2.5">
            {currentQuestion.questionType === 'fill_blank' ? (
              <input
                type="text"
                value={blankText}
                disabled={Boolean(feedback)}
                onChange={(e) => setBlankText(e.target.value)}
                placeholder="پاسخ دقیق را تایپ کنید..."
                className="min-h-[44px] w-full rounded-2xl border border-border-hairline bg-surface-subtle px-4 text-sm text-ink-primary focus:border-crimson-500 focus:outline-none"
              />
            ) : (
              currentQuestion.options.map((opt) => {
                const isSelected =
                  currentQuestion.questionType === 'select_all'
                    ? selectedOptionIds.includes(opt.id)
                    : selectedOptionId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() =>
                      currentQuestion.questionType === 'select_all'
                        ? toggleMultiOption(opt.id)
                        : setSelectedOptionId(opt.id)
                    }
                    className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-right text-xs font-semibold transition-colors sm:text-sm ${
                      isSelected
                        ? 'border-crimson-600 bg-crimson-50 text-crimson-700'
                        : 'border-border-hairline bg-surface-subtle text-ink-primary hover:bg-[#EFEBE5]'
                    }`}
                  >
                    <span>{opt.text}</span>
                  </button>
                );
              })
            )}
          </div>

          {feedback ? (
            <div
              className={`mt-4 rounded-2xl border p-4 text-xs leading-6 ${
                feedback.isCorrect
                  ? 'border-success-100 bg-success-50/70 text-success-700'
                  : 'border-crimson-200 bg-crimson-50/70 text-crimson-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-extrabold">
                <span className="inline-flex items-center gap-1.5">
                  {feedback.isCorrect ? (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {feedback.isCorrect ? 'پاسخ صحیح!' : 'پاسخ نادرست یا پایان زمان'}
                  </span>
                </span>
                <span dir="ltr" className="tabular-nums inline-block">
                  +{formatNumber(feedback.earned, numeralLocale)} pts
                </span>
              </div>
              <p className="mt-1.5 text-ink-primary">
                <strong>پاسخ صحیح:</strong> {feedback.correctAnswerSummary}
              </p>
              <p className="mt-1 text-ink-secondary">{feedback.explanation}</p>
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          {!feedback ? (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => handleSubmit(false)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-crimson-600 px-6 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              ثبت پاسخ
            </button>
          ) : (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-success-600 px-6 text-xs font-extrabold text-white transition-colors hover:bg-success-700"
            >
              {index + 1 >= totalCount ? 'مشاهده نتیجه دوئل' : 'سؤال بعدی'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
