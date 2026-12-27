import { useState } from 'react';
import { CheckCircle2, Info, Package, XCircle } from 'lucide-react';
import type { Product, Question, UserRole } from '../../types/domain';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  canApproveOrPublish,
} from '../../utils/adminLogic';
import { DrawerShell } from '../ui/DrawerShell';
import { StatusBadge } from './StatusBadge';

interface QuestionPreviewDrawerProps {
  question: Question | null;
  product?: Product;
  activeRole: UserRole;
  reviewMode?: boolean;
  onClose: () => void;
  onApprove?: (questionId: string) => void;
  onReject?: (questionId: string, comment: string) => void;
  onPublish?: (questionId: string) => void;
}

/**
 * Interactive preview showing exactly how an employee sees the question,
 * plus reviewer inspection and approval/rejection actions for Admins.
 */
export function QuestionPreviewDrawer({
  question,
  product,
  activeRole,
  reviewMode = false,
  onClose,
  onApprove,
  onReject,
  onPublish,
}: QuestionPreviewDrawerProps) {
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<string>('');
  const [selectedMulti, setSelectedMulti] = useState<string[]>([]);
  const [blankInput, setBlankInput] = useState('');

  if (!question) return null;

  const isAdmin = canApproveOrPublish(activeRole);
  const showReviewerActions = reviewMode && isAdmin;

  const handleRejectClick = () => {
    if (!comment.trim()) {
      setCommentError('برای رد سؤال و بازگشت به مدیر محتوا، ثبت یادداشت اصلاحی الزامی است.');
      return;
    }
    setCommentError('');
    onReject?.(question.id, comment.trim());
    onClose();
  };

  return (
    <DrawerShell
      titleId="question-preview-title"
      eyebrow={`پیش‌نمایش کارمندی · ${question.id}`}
      title={`${QUESTION_TYPE_LABELS[question.questionType]} (${DIFFICULTY_LABELS[question.difficulty]})`}
      closeLabel="بستن پیش‌نمایش سؤال"
      maxWidthClassName="max-w-xl"
      onClose={onClose}
      footer={
        showReviewerActions ? (
          <div className="space-y-3">
            {question.contentStatus === 'Pending Review' ? (
              <>
                <div>
                  <label htmlFor="review-comment" className="mb-1 block text-xs font-bold text-ink-primary">
                    یادداشت بازبین (در صورت رد سؤال الزامی است)
                  </label>
                  <textarea
                    id="review-comment"
                    rows={2}
                    value={comment}
                    onChange={(e) => {
                      setComment(e.target.value);
                      setCommentError('');
                    }}
                    placeholder="نکته اصلاحی یا توضیح تأیید..."
                    className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-2.5 text-xs focus:border-crimson-600 focus:bg-surface"
                  />
                  {commentError ? (
                    <p className="mt-1 text-[11px] font-medium text-crimson-600">{commentError}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleRejectClick}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-crimson-50 px-4 text-xs font-bold text-crimson-700 hover:bg-crimson-100"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>رد و بازگشت به مدیر محتوا</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApprove?.(question.id);
                      onClose();
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-success-600 px-4 text-xs font-bold text-white hover:bg-success-700"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>تأیید سؤال</span>
                  </button>
                </div>
              </>
            ) : null}

            {question.contentStatus === 'Approved' ? (
              <button
                type="button"
                onClick={() => {
                  onPublish?.(question.id);
                  onClose();
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>انتشار نهایی در بانک بازی‌های آموزشی</span>
              </button>
            ) : null}
          </div>
        ) : undefined
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge
            status={question.contentStatus}
            needsResubmission={question.needsResubmission}
          />
          {question.isDemoContent ? (
            <span className="text-[11px] font-semibold text-amber-warm-700">داده نمایشی</span>
          ) : null}
        </div>

        {/* Employee-facing view simulation */}
        <section className="rounded-3xl border border-border-hairline bg-surface-subtle/60 p-5">
          <p className="text-[11px] font-semibold text-ink-muted">نمای کارمند</p>
          <h3 className="mt-2 text-base font-bold leading-7 text-ink-primary">
            {question.questionText}
          </h3>

          <div className="mt-4 space-y-2">
            {(question.questionType === 'multiple_choice' || question.questionType === 'true_false')
              ? (question.options.length > 0
                  ? question.options
                  : [
                      { id: 'true', text: 'درست' },
                      { id: 'false', text: 'نادرست' },
                    ]
                ).map((opt) => {
                  const isCorrect = opt.id === question.correctAnswer;
                  const isPicked = selectedChoice === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedChoice(opt.id)}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-right text-xs font-medium transition-colors ${
                        isCorrect
                          ? 'border-success-600/40 bg-success-50 text-success-700'
                          : isPicked
                            ? 'border-crimson-600 bg-surface text-ink-primary'
                            : 'border-border-hairline bg-surface text-ink-secondary'
                      }`}
                    >
                      <span>{opt.text}</span>
                      {isCorrect ? (
                        <span className="text-[11px] font-bold">پاسخ صحیح</span>
                      ) : null}
                    </button>
                  );
                })
              : null}

            {question.questionType === 'select_all'
              ? question.options.map((opt) => {
                  const isCorrect = (question.correctOptionIds ?? []).includes(opt.id);
                  const checked = selectedMulti.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setSelectedMulti((prev) =>
                          prev.includes(opt.id)
                            ? prev.filter((id) => id !== opt.id)
                            : [...prev, opt.id]
                        )
                      }
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-right text-xs font-medium ${
                        isCorrect
                          ? 'border-success-600/40 bg-success-50 text-success-700'
                          : checked
                            ? 'border-crimson-600 bg-surface text-ink-primary'
                            : 'border-border-hairline bg-surface text-ink-secondary'
                      }`}
                    >
                      <span>{opt.text}</span>
                      {isCorrect ? <span className="text-[11px] font-bold">گزینه درست</span> : null}
                    </button>
                  );
                })
              : null}

            {question.questionType === 'matching' ? (
              <div className="space-y-2">
                {(question.matchingPairs ?? []).map((pair) => (
                  <div
                    key={pair.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-hairline bg-surface px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-bold text-ink-primary">{pair.prompt}</span>
                    <span className="rounded-lg bg-success-50 px-2.5 py-1 font-semibold text-success-700">
                      ← {pair.match}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {question.questionType === 'fill_blank' ? (
              <div className="space-y-2">
                <input
                  type="text"
                  value={blankInput}
                  onChange={(e) => setBlankInput(e.target.value)}
                  placeholder="جای خالی را برای تست پر کنید..."
                  className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-sm"
                />
                <p className="text-xs font-semibold text-success-700">
                  پاسخ صحیح مورد انتظار: {question.correctAnswer}
                </p>
              </div>
            ) : null}
          </div>
        </section>

        {/* Reviewer Audit Metadata */}
        <section className="space-y-3 rounded-2xl border border-border-hairline bg-surface p-4 text-xs">
          <div className="flex items-start gap-2 rounded-xl bg-success-50 p-3 text-success-700">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <strong className="font-bold">توضیح علمی پاسخ: </strong>
              <span className="leading-6">{question.explanation}</span>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-[11px] text-ink-muted">محصول مرتبط</dt>
              <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-ink-primary">
                <Package className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                {product?.name ?? question.relatedProductId}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-ink-muted">نویسنده</dt>
              <dd className="mt-0.5 font-semibold text-ink-primary">{question.author}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] text-ink-muted">هدف آموزشی</dt>
              <dd className="mt-0.5 text-ink-secondary">{question.educationalObjective}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] text-ink-muted">منبع محتوا</dt>
              <dd className="mt-0.5 font-medium text-ink-primary">
                {question.contentSource}{' '}
                <span className={question.sourceVerified ? 'text-success-700' : 'text-amber-warm-700'}>
                  ({question.sourceVerified ? 'تأییدشده' : 'نیازمند بررسی منبع'})
                </span>
              </dd>
            </div>
          </dl>

          {question.reviewComment ? (
            <div className="rounded-xl bg-crimson-50 p-3 text-crimson-700">
              <strong className="font-bold">آخرین یادداشت بازبین: </strong>
              {question.reviewComment}
            </div>
          ) : null}
        </section>
      </div>
    </DrawerShell>
  );
}
