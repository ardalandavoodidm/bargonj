import { useState, type FormEvent } from 'react';
import { MessageSquareWarning, Send, X } from 'lucide-react';
import type { Product, Question } from '../../types/domain';
import type { FeedbackCategory, FeedbackReport } from '../../types/qa';
import { FEEDBACK_CATEGORY_LABELS, validateFeedbackInput } from '../../utils/qaEngine';

interface FeedbackModalProps {
  isOpen: boolean;
  products: Product[];
  questions: Question[];
  reporterUid: string;
  reporterName: string;
  isDemoMode: boolean;
  onClose: () => void;
  onSubmitReport: (report: FeedbackReport) => Promise<void> | void;
}

export function FeedbackModal({
  isOpen,
  products,
  questions,
  reporterUid,
  reporterName,
  isDemoMode,
  onClose,
  onSubmitReport,
}: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>('product_info');
  const [description, setDescription] = useState('');
  const [relatedProductId, setRelatedProductId] = useState('');
  const [relatedQuestionId, setRelatedQuestionId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const check = validateFeedbackInput({ category, description });
    if (!check.valid) {
      setError(check.error || 'اطلاعات گزارش معتبر نیست.');
      return;
    }

    const id = `FB-${Date.now().toString(36).toUpperCase()}`;
    const report: FeedbackReport = {
      id,
      category,
      description: description.trim(),
      reporterUid,
      reporterName,
      createdAtIso: new Date().toISOString().slice(0, 10),
      displayDate: new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date()),
      relatedProductId: relatedProductId || undefined,
      relatedQuestionId: relatedQuestionId || undefined,
      status: 'open',
      isDemoRecord: isDemoMode,
    };

    setSubmitting(true);
    try {
      await onSubmitReport(report);
      setDescription('');
      setRelatedProductId('');
      setRelatedQuestionId('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت گزارش ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-warm-50 text-amber-warm-700">
              <MessageSquareWarning className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="feedback-modal-title" className="text-base font-extrabold text-ink-primary">
                ثبت بازخورد یا گزارش خطا
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {isDemoMode
                  ? 'در حالت نمایشی، گزارش شما فقط در مرورگر ذخیره و در پنل مدیریت نمایش داده می‌شود.'
                  : 'گزارش شما برای تیم مدیریت در پایگاه داده Firestore ثبت می‌شود.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن فرم بازخورد"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="fb-category" className="mb-1 block text-xs font-bold text-ink-primary">
              دسته‌بندی گزارش
            </label>
            <select
              id="fb-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
              className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm text-ink-primary focus:border-crimson-500"
            >
              {(Object.entries(FEEDBACK_CATEGORY_LABELS) as Array<[FeedbackCategory, string]>).map(
                ([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fb-product" className="mb-1 block text-xs font-bold text-ink-primary">
                محصول مرتبط (اختیاری)
              </label>
              <select
                id="fb-product"
                value={relatedProductId}
                onChange={(e) => setRelatedProductId(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs text-ink-primary"
              >
                <option value="">انتخاب نشده</option>
                {products.slice(0, 30).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fb-question" className="mb-1 block text-xs font-bold text-ink-primary">
                سؤال مرتبط (اختیاری)
              </label>
              <select
                id="fb-question"
                value={relatedQuestionId}
                onChange={(e) => setRelatedQuestionId(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs text-ink-primary"
              >
                <option value="">انتخاب نشده</option>
                {questions.slice(0, 30).map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.id} — {q.questionText.slice(0, 28)}…
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fb-desc" className="mb-1 block text-xs font-bold text-ink-primary">
              شرح دقیق مشکل یا پیشنهاد *
            </label>
            <textarea
              id="fb-desc"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="لطفاً مورد مشاهده‌شده، صفحه مربوطه و پیشنهاد اصلاحی را کوتاه بنویسید..."
              className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-sm leading-6 text-ink-primary focus:border-crimson-500"
            />
          </div>

          {error ? (
            <div className="rounded-xl border border-crimson-200 bg-crimson-50 p-3 text-xs text-crimson-700">
              {error}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl bg-surface-subtle px-4 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF]"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submitting ? 'در حال ثبت...' : 'ارسال گزارش'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
