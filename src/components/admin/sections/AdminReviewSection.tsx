import { useState } from 'react';
import { CheckCircle2, Eye, XCircle } from 'lucide-react';
import type {
  ContentStatus,
  LearningMaterial,
  Product,
  Question,
  UserRole,
} from '../../../types/domain';
import { QUESTION_TYPE_LABELS, canApproveOrPublish } from '../../../utils/adminLogic';
import { StatusBadge } from '../StatusBadge';

interface AdminReviewSectionProps {
  products: Product[];
  questions: Question[];
  learningMaterials: LearningMaterial[];
  activeRole: UserRole;
  onPreviewQuestion: (question: Question, reviewMode: boolean) => void;
  onProductStatus: (product: Product, nextStatus: ContentStatus, comment?: string) => void;
  onQuestionStatus: (question: Question, nextStatus: ContentStatus, comment?: string) => void;
  onLearningStatus: (material: LearningMaterial, nextStatus: ContentStatus, comment?: string) => void;
}

export function AdminReviewSection({
  products,
  questions,
  learningMaterials,
  activeRole,
  onPreviewQuestion,
  onProductStatus,
  onQuestionStatus,
  onLearningStatus,
}: AdminReviewSectionProps) {
  const [rejectTarget, setRejectTarget] = useState<{
    type: 'product' | 'learning';
    id: string;
    title: string;
  } | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [rejectError, setRejectError] = useState('');

  const isAdmin = canApproveOrPublish(activeRole);
  const productMap = new Map(products.map((p) => [p.id, p.name]));

  const queueQuestions = questions.filter(
    (q) => q.contentStatus === 'Pending Review' || q.contentStatus === 'Approved'
  );
  const queueProducts = products.filter(
    (p) => p.contentStatus === 'Pending Review' || p.contentStatus === 'Approved'
  );
  const queueLearning = learningMaterials.filter(
    (m) => m.contentStatus === 'Pending Review' || m.contentStatus === 'Approved'
  );

  const totalItems = queueQuestions.length + queueProducts.length + queueLearning.length;

  const handleConfirmReject = () => {
    if (!rejectTarget) return;
    if (!rejectComment.trim()) {
      setRejectError('برای رد محتوا، درج یادداشت اصلاحی الزامی است.');
      return;
    }
    if (rejectTarget.type === 'product') {
      const target = products.find((p) => p.id === rejectTarget.id);
      if (target) onProductStatus(target, 'Draft', rejectComment.trim());
    } else {
      const target = learningMaterials.find((m) => m.id === rejectTarget.id);
      if (target) onLearningStatus(target, 'Draft', rejectComment.trim());
    }
    setRejectTarget(null);
    setRejectComment('');
    setRejectError('');
  };

  return (
    <div className="space-y-6">
      {!isAdmin ? (
        <div className="rounded-2xl bg-amber-warm-50 p-4 text-xs leading-6 text-amber-warm-700">
          شما با نقش «مدیر محتوا» وارد شده‌اید. می‌توانید صف بررسی را مشاهده و پیش‌نمایش کنید، اما تأیید نهایی، رد کردن یا انتشار فقط با نقش «مدیر ارشد» انجام می‌شود.
        </div>
      ) : null}

      {rejectTarget ? (
        <section className="rounded-3xl border border-[#E6C2C5] bg-[#FDF2F3] p-5 shadow-[var(--shadow-card)]">
          <h3 className="text-sm font-bold text-crimson-700">
            رد و بازگشت به مدیر محتوا: {rejectTarget.title}
          </h3>
          <textarea
            rows={2}
            value={rejectComment}
            onChange={(e) => {
              setRejectComment(e.target.value);
              setRejectError('');
            }}
            placeholder="دلیل رد یا تغییرات لازم را بنویسید..."
            className="mt-3 w-full rounded-xl border border-border-hairline bg-surface p-3 text-xs"
          />
          {rejectError ? <p className="mt-1 text-[11px] font-medium text-crimson-700">{rejectError}</p> : null}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={handleConfirmReject}
              className="min-h-[38px] rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white"
            >
              ثبت رد و ارسال یادداشت
            </button>
            <button
              type="button"
              onClick={() => {
                setRejectTarget(null);
                setRejectComment('');
                setRejectError('');
              }}
              className="min-h-[38px] rounded-xl bg-surface px-4 text-xs font-semibold text-ink-secondary"
            >
              انصراف
            </button>
          </div>
        </section>
      ) : null}

      {totalItems === 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-12 text-center shadow-[var(--shadow-card)]">
          <CheckCircle2 className="mx-auto h-8 w-8 text-success-600" aria-hidden="true" />
          <h3 className="mt-3 text-base font-bold text-ink-primary">صف بررسی خالی است</h3>
          <p className="mt-1 text-xs text-ink-muted">همه موارد ارسال‌شده بررسی یا منتشر شده‌اند.</p>
        </section>
      ) : null}

      {/* Questions Review Queue */}
      {queueQuestions.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-ink-primary">سؤالات در صف بررسی و انتشار ({queueQuestions.length})</h2>
          {queueQuestions.map((q) => (
            <div
              key={q.id}
              className="flex flex-col justify-between gap-3 rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:p-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                  <span className="ltr-inline font-bold text-ink-secondary">{q.id}</span>
                  <span>·</span>
                  <span>{QUESTION_TYPE_LABELS[q.questionType]}</span>
                  <span>·</span>
                  <span>{productMap.get(q.relatedProductId) ?? q.relatedProductId}</span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-ink-primary">{q.questionText}</p>
                <p className="mt-1 text-[11px] text-ink-muted">منبع: {q.contentSource}</p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <StatusBadge status={q.contentStatus} compact />
                <button
                  type="button"
                  onClick={() => onPreviewQuestion(q, true)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-surface-subtle px-3 text-xs font-bold text-ink-primary hover:bg-[#ECE7DF]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>بررسی و پیش‌نمایش</span>
                </button>
                {isAdmin && q.contentStatus === 'Approved' ? (
                  <button
                    type="button"
                    onClick={() => onQuestionStatus(q, 'Published')}
                    className="min-h-[38px] rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white hover:bg-crimson-700"
                  >
                    انتشار
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {/* Products Review Queue */}
      {queueProducts.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-ink-primary">محصولات در صف بررسی و انتشار ({queueProducts.length})</h2>
          {queueProducts.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between gap-3 rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:p-5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-ink-primary">{p.name}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{p.shortDescription}</p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <StatusBadge status={p.contentStatus} compact />
                {isAdmin && p.contentStatus === 'Pending Review' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onProductStatus(p, 'Approved')}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-success-600 px-3.5 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تأیید</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectTarget({ type: 'product', id: p.id, title: p.name })}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-crimson-50 px-3.5 text-xs font-bold text-crimson-700"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>رد</span>
                    </button>
                  </>
                ) : null}
                {isAdmin && p.contentStatus === 'Approved' ? (
                  <button
                    type="button"
                    onClick={() => onProductStatus(p, 'Published')}
                    className="min-h-[38px] rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white"
                  >
                    انتشار
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {/* Learning Materials Queue */}
      {queueLearning.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-ink-primary">محتوای آموزشی در صف بررسی ({queueLearning.length})</h2>
          {queueLearning.map((m) => (
            <div
              key={m.id}
              className="flex flex-col justify-between gap-3 rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:p-5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-ink-primary">{m.title}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  محصول: {productMap.get(m.relatedProductId) ?? m.relatedProductId} · {m.shortDescription}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <StatusBadge status={m.contentStatus} compact />
                {isAdmin && m.contentStatus === 'Pending Review' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onLearningStatus(m, 'Approved')}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-success-600 px-3.5 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تأیید</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectTarget({ type: 'learning', id: m.id, title: m.title })}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-crimson-50 px-3.5 text-xs font-bold text-crimson-700"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>رد</span>
                    </button>
                  </>
                ) : null}
                {isAdmin && m.contentStatus === 'Approved' ? (
                  <button
                    type="button"
                    onClick={() => onLearningStatus(m, 'Published')}
                    className="min-h-[38px] rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white"
                  >
                    انتشار
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
