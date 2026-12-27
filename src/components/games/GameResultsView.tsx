import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Coins,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import type {
  GameSessionResult,
  NumeralLocale,
  Product,
} from '../../types/domain';
import { formatDurationSeconds, getPerformanceMessage } from '../../utils/gameEngine';
import { formatNumber } from '../../utils/formatters';
import { ProgressRing } from '../ui/ProgressRing';

interface GameResultsViewProps {
  result: GameSessionResult;
  products: Product[];
  numeralLocale: NumeralLocale;
  onPlayAgain: () => void;
  onBackToCenter: () => void;
  onOpenProduct: (product: Product) => void;
  onOpenSmartReview?: () => void;
  backLabel?: string;
}

export function GameResultsView({
  result,
  products,
  numeralLocale,
  onPlayAgain,
  onBackToCenter,
  onOpenProduct,
  onOpenSmartReview,
  backLabel = 'بازگشت به مرکز بازی‌ها',
}: GameResultsViewProps) {
  const [showIncorrectReview, setShowIncorrectReview] = useState(
    result.incorrectCount > 0
  );

  const productById = new Map(products.map((p) => [p.id, p]));
  const performance = getPerformanceMessage(result.accuracyPercent);
  const coveredProducts = result.productsCoveredIds
    .map((id) => productById.get(id))
    .filter((p): p is Product => Boolean(p));
  const incorrectItems = result.answers.filter((a) => !a.isCorrect);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Main Results Card */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:text-right">
          <ProgressRing
            percent={result.accuracyPercent}
            size={104}
            strokeWidth={9}
            label={`${formatNumber(result.accuracyPercent, numeralLocale)}٪`}
          />

          <div className="flex-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-crimson-600">
              <Trophy className="h-4 w-4" aria-hidden="true" />
              <span>نتیجه {result.modeLabelFa}</span>
            </div>
            <h2 className="mt-1.5 text-2xl font-extrabold text-ink-primary">{performance.title}</h2>
            <p className="mt-2 text-sm leading-7 text-ink-secondary">{performance.body}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-amber-warm-50 px-3 py-1.5 text-xs font-bold text-amber-warm-700 tabular-nums">
              <Coins className="h-4 w-4" aria-hidden="true" />
              پاداش واجدشرایط بر اساس قوانین در دفترکل سولی‌کوین و XP ثبت شد (بدون تکرار)
            </p>
          </div>
        </div>

        {/* Summary Metrics */}
        <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-border-hairline pt-6 sm:grid-cols-4">
          <div className="rounded-2xl bg-surface-subtle p-3.5 text-center">
            <dt className="text-[11px] font-medium text-ink-muted">امتیاز نهایی</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-ink-primary">
              {formatNumber(result.totalPoints, numeralLocale)}
            </dd>
            {result.speedBonusTotal > 0 ? (
              <p className="tabular-nums mt-0.5 text-[10px] text-ink-muted">
                شامل {formatNumber(result.speedBonusTotal, numeralLocale)} سرعت
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl bg-success-50 p-3.5 text-center">
            <dt className="text-[11px] font-medium text-success-700">پاسخ صحیح</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-success-700">
              {formatNumber(result.correctCount, numeralLocale)}
            </dd>
          </div>

          <div className="rounded-2xl bg-crimson-50 p-3.5 text-center">
            <dt className="text-[11px] font-medium text-crimson-700">نیازمند مرور</dt>
            <dd className="tabular-nums mt-1 text-xl font-extrabold text-crimson-700">
              {formatNumber(result.incorrectCount, numeralLocale)}
            </dd>
          </div>

          <div className="rounded-2xl bg-surface-subtle p-3.5 text-center">
            <dt className="flex items-center justify-center gap-1 text-[11px] font-medium text-ink-muted">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>زمان صرف‌شده</span>
            </dt>
            <dd className="tabular-nums mt-1 text-sm font-extrabold text-ink-primary">
              {formatDurationSeconds(result.totalTimeSpentSeconds, numeralLocale)}
            </dd>
          </div>
        </dl>

        {/* Primary Actions */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-crimson-600 px-5 text-sm font-bold text-white hover:bg-crimson-700 sm:flex-none"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>بازی مجدد</span>
          </button>

          {incorrectItems.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowIncorrectReview((prev) => !prev)}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-warm-50 px-5 text-sm font-bold text-amber-warm-700 hover:bg-amber-warm-100 sm:flex-none"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              <span>
                {showIncorrectReview ? 'بستن مرور اشتباهات' : 'مرور پاسخ‌های اشتباه'}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onBackToCenter}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-surface-subtle px-4 text-xs font-bold text-ink-primary hover:bg-[#ECE7DF]"
          >
            <span>{backLabel}</span>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {onOpenSmartReview && result.incorrectCount > 0 ? (
            <button
              type="button"
              onClick={onOpenSmartReview}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-crimson-600/30 bg-crimson-50 px-4 text-xs font-bold text-crimson-700 hover:bg-crimson-100"
            >
              <span>مشاهده صف مرور هوشمند</span>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Phase 5 Smart Review Feedback Strip */}
        <p className="mt-4 rounded-2xl bg-surface-subtle px-4 py-2.5 text-xs leading-6 text-ink-secondary">
          {result.incorrectCount > 0
            ? `سطح تسلط محصولات به‌روزرسانی شد و ${formatNumber(result.incorrectCount, numeralLocale)} سؤال اشتباه برای مرور زودهنگام به صف «مرور هوشمند» اضافه گردید.`
            : 'سطح تسلط محصولات و زمان‌بندی تکرار فاصله‌دار (۱ تا ۳۰ روز) بر اساس عملکرد موفق شما به‌روزرسانی شد.'}
        </p>
      </section>

      {/* Review Incorrect Answers */}
      {showIncorrectReview && incorrectItems.length > 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h3 className="text-base font-bold text-ink-primary">
            مرور پاسخ‌های اشتباه ({formatNumber(incorrectItems.length, numeralLocale)} مورد)
          </h3>
          <div className="mt-4 space-y-4">
            {incorrectItems.map((item) => {
              const prod = productById.get(item.productId);
              return (
                <article
                  key={`${item.questionId}-${item.timeSpentSeconds}`}
                  className="rounded-2xl border border-border-hairline bg-surface-subtle p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                    <span className="ltr-inline font-semibold">{item.questionId}</span>
                    {prod ? <span className="font-semibold text-crimson-700">{prod.name}</span> : null}
                  </div>
                  <h4 className="mt-2 text-sm font-bold leading-7 text-ink-primary">
                    {item.questionText}
                  </h4>

                  <div className="mt-3 space-y-1.5 text-xs">
                    <p className="text-crimson-700">
                      <strong className="font-bold">پاسخ شما: </strong>
                      {item.selectedAnswerSummary}
                    </p>
                    <p className="text-success-700">
                      <strong className="font-bold">پاسخ صحیح: </strong>
                      {item.correctAnswerSummary}
                    </p>
                    <p className="mt-2 rounded-xl bg-surface p-3 leading-6 text-ink-secondary">
                      <strong className="font-bold text-ink-primary">توضیح آموزشی: </strong>
                      {item.explanation}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Products Covered */}
      {coveredProducts.length > 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4.5 w-4.5 text-success-600" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink-primary">محصولات مرور‌شده در این بازی</h3>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {coveredProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => onOpenProduct(product)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-surface-subtle px-3.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-crimson-50 hover:text-crimson-700"
              >
                <span>{product.name}</span>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
