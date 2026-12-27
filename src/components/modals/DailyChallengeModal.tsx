import { useState } from 'react';
import { CheckCircle2, Coins, HelpCircle, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { DailyChallenge, NumeralLocale } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';

interface DailyChallengeModalProps {
  challenge: DailyChallenge;
  isOpen: boolean;
  isCompleted: boolean;
  numeralLocale: NumeralLocale;
  onClose: () => void;
  onComplete: (challenge: DailyChallenge) => void;
  onOpenRelatedProduct: (productId: string) => void;
}

export function DailyChallengeModal({
  challenge,
  isOpen,
  isCompleted,
  numeralLocale,
  onClose,
  onComplete,
  onOpenRelatedProduct,
}: DailyChallengeModalProps) {
  const [selectedId, setSelectedId] = useState<string>(
    isCompleted ? challenge.correctOptionId : ''
  );
  const [submitted, setSubmitted] = useState<boolean>(isCompleted);
  useBodyScrollLock(isOpen);

  if (!isOpen) {
    return null;
  }

  const isCorrect = submitted && selectedId === challenge.correctOptionId;

  const handleSubmit = () => {
    if (!selectedId) {
      return;
    }
    setSubmitted(true);
    if (selectedId === challenge.correctOptionId && !isCompleted) {
      onComplete(challenge);
    }
  };

  const handleRetry = () => {
    setSubmitted(false);
    setSelectedId('');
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
        <div className="flex items-start justify-between gap-4 border-b border-border-hairline px-6 py-5">
          <div>
            <p className="text-xs font-medium text-amber-warm-700">{challenge.dateLabel}</p>
            <h2 id="daily-challenge-title" className="mt-1 text-lg font-bold text-ink-primary">
              {challenge.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن چالش روزانه"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          <p className="text-sm leading-7 text-ink-primary">{challenge.question}</p>

          <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="گزینه‌های پاسخ">
            {challenge.options.map((option) => {
              const isSelected = selectedId === option.id;
              const isRightOption = option.id === challenge.correctOptionId;

              let optionStyle =
                'border-border-hairline bg-surface hover:border-border-strong hover:bg-surface-subtle';
              if (submitted) {
                if (isRightOption) {
                  optionStyle = 'border-success-600 bg-success-50 text-success-700';
                } else if (isSelected && !isRightOption) {
                  optionStyle = 'border-crimson-600 bg-crimson-50 text-crimson-700';
                } else {
                  optionStyle = 'border-border-hairline bg-surface-subtle text-ink-muted';
                }
              } else if (isSelected) {
                optionStyle = 'border-crimson-600 bg-crimson-50 text-ink-primary';
              }

              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={submitted}
                  onClick={() => setSelectedId(option.id)}
                  className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-right text-sm leading-6 transition-colors ${optionStyle}`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? submitted && isRightOption
                          ? 'border-success-600 bg-success-600'
                          : 'border-crimson-600 bg-crimson-600'
                        : 'border-border-strong bg-white'
                    }`}
                  >
                    {isSelected ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
                  </span>
                  <span className="flex-1">{option.text}</span>
                </button>
              );
            })}
          </div>

          {submitted ? (
            <div
              className={`mt-5 rounded-2xl p-4 text-sm leading-7 ${
                isCorrect ? 'bg-success-50 text-success-700' : 'bg-amber-warm-50 text-amber-warm-700'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {isCorrect ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>
                      پاسخ صحیح!{' '}
                      <span dir="ltr" className="inline-block tabular-nums">
                        +{formatNumber(challenge.rewardCoins, numeralLocale)}
                      </span>{' '}
                      سولی‌کوین نمایشی
                    </span>
                  </>
                ) : (
                  <>
                    <HelpCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>نزدیک بودید! نکته آموزشی را بخوانید و دوباره امتحان کنید.</span>
                  </>
                )}
              </div>
              <p className="mt-2 text-ink-primary">{challenge.explanation}</p>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline bg-surface-subtle px-6 py-4">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted tabular-nums">
            <Coins className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
            <span>پاداش پیش‌نمایش: {formatNumber(challenge.rewardCoins, numeralLocale)} سولی‌کوین</span>
          </div>

          <div className="flex items-center gap-2">
            {submitted && !isCorrect ? (
              <button
                type="button"
                onClick={handleRetry}
                className="min-h-[42px] rounded-xl border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-canvas whitespace-nowrap"
              >
                تلاش دوباره
              </button>
            ) : null}

            {submitted && isCorrect ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRelatedProduct(challenge.relatedProductId);
                }}
                className="min-h-[42px] rounded-xl bg-success-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-success-700 whitespace-nowrap"
              >
                مطالعه کارت محصول
              </button>
            ) : null}

            {!submitted ? (
              <button
                type="button"
                disabled={!selectedId}
                onClick={handleSubmit}
                className="min-h-[42px] rounded-xl bg-crimson-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                ثبت پاسخ
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
