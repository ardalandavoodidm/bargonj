import { useState } from 'react';
import { Archive, Copy, Edit3, Eye, Plus, Search, Send } from 'lucide-react';
import type {
  ContentStatus,
  DifficultyLevel,
  NumeralLocale,
  Product,
  Question,
  QuestionType,
  UserRole,
} from '../../../types/domain';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  canApproveOrPublish,
} from '../../../utils/adminLogic';
import { formatDateAdded } from '../../../utils/formatters';
import { StatusBadge } from '../StatusBadge';

interface AdminQuestionsSectionProps {
  questions: Question[];
  products: Product[];
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  onAddQuestion: () => void;
  onEditQuestion: (question: Question) => void;
  onPreviewQuestion: (question: Question) => void;
  onDuplicateQuestion: (question: Question) => void;
  onSubmitQuestion: (question: Question) => void;
  onArchiveQuestion: (question: Question) => void;
}

export function AdminQuestionsSection({
  questions,
  products,
  activeRole,
  numeralLocale,
  onAddQuestion,
  onEditQuestion,
  onPreviewQuestion,
  onDuplicateQuestion,
  onSubmitQuestion,
  onArchiveQuestion,
}: AdminQuestionsSectionProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<QuestionType | 'all'>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyLevel | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ContentStatus | 'all'>('all');

  const isAdmin = canApproveOrPublish(activeRole);
  const productMap = new Map(products.map((p) => [p.id, p.name]));

  const filtered = questions.filter((q) => {
    if (typeFilter !== 'all' && q.questionType !== typeFilter) return false;
    if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
    if (statusFilter !== 'all' && q.contentStatus !== statusFilter) return false;
    if (query.trim()) {
      const needle = query.trim().toLowerCase();
      return `${q.id} ${q.questionText} ${q.contentSource} ${productMap.get(q.relatedProductId) ?? ''}`
        .toLowerCase()
        .includes(needle);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجوی متن، شناسه یا منبع سؤال..."
                aria-label="جستجو در بانک سؤالات"
                className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle pr-9 pl-3 text-xs focus:border-crimson-600 focus:bg-surface"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as QuestionType | 'all')}
              aria-label="فیلتر نوع سؤال"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs"
            >
              <option value="all">همه انواع</option>
              {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((type) => (
                <option key={type} value={type}>{QUESTION_TYPE_LABELS[type]}</option>
              ))}
            </select>

            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as DifficultyLevel | 'all')}
              aria-label="فیلتر دشواری سؤال"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs"
            >
              <option value="all">همه سطوح</option>
              {(Object.keys(DIFFICULTY_LABELS) as DifficultyLevel[]).map((level) => (
                <option key={level} value={level}>{DIFFICULTY_LABELS[level]}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ContentStatus | 'all')}
              aria-label="فیلتر وضعیت سؤال"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface-subtle px-2.5 text-xs"
            >
              <option value="all">همه وضعیت‌ها</option>
              <option value="Draft">پیش‌نویس</option>
              <option value="Pending Review">در انتظار بررسی</option>
              <option value="Approved">تأییدشده</option>
              <option value="Published">منتشرشده</option>
              <option value="Archived">بایگانی‌شده</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onAddQuestion}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>سؤال جدید</span>
          </button>
        </div>
      </section>

      {filtered.length === 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-10 text-center text-sm text-ink-muted shadow-[var(--shadow-card)]">
          سؤالی با این فیلتر یافت نشد.
        </section>
      ) : (
        <section className="space-y-3">
          {filtered.map((q) => (
            <article
              key={q.id}
              className="rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
            >
              <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                    <span className="ltr-inline font-bold text-ink-secondary">{q.id}</span>
                    <span>·</span>
                    <span className="font-semibold text-crimson-700">{QUESTION_TYPE_LABELS[q.questionType]}</span>
                    <span>·</span>
                    <span>سطح: {DIFFICULTY_LABELS[q.difficulty]}</span>
                    <span>·</span>
                    <span>{productMap.get(q.relatedProductId) ?? q.relatedProductId}</span>
                  </div>

                  <h3 className="mt-2 text-sm font-bold leading-6 text-ink-primary">{q.questionText}</h3>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                    <span>منبع: {q.contentSource}</span>
                    <span>·</span>
                    <span>به‌روزرسانی: {formatDateAdded(q.lastUpdated, numeralLocale)}</span>
                    {q.contentStatus === 'Published' ? (
                      <span className="font-semibold text-success-700">· مجاز برای بازی‌ها</span>
                    ) : null}
                  </div>

                  {q.reviewComment ? (
                    <div className="mt-2.5 rounded-xl bg-crimson-50 px-3 py-2 text-xs text-crimson-700">
                      <strong>یادداشت اصلاحی بازبین: </strong>
                      {q.reviewComment}
                    </div>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-col items-start gap-2.5 lg:items-end">
                  <StatusBadge status={q.contentStatus} needsResubmission={q.needsResubmission} compact />

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreviewQuestion(q)}
                      aria-label={`پیش‌نمایش ${q.id}`}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-surface-subtle px-2.5 text-[11px] font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>پیش‌نمایش</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditQuestion(q)}
                      aria-label={`ویرایش ${q.id}`}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-surface-subtle px-2.5 text-[11px] font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>ویرایش</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateQuestion(q)}
                      aria-label={`کپی ${q.id}`}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-surface-subtle px-2.5 text-[11px] font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>کپی</span>
                    </button>

                    {q.contentStatus === 'Draft' ? (
                      <button
                        type="button"
                        onClick={() => onSubmitQuestion(q)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-warm-50 px-2.5 text-[11px] font-bold text-amber-warm-700 hover:bg-amber-warm-100"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ارسال بررسی</span>
                      </button>
                    ) : null}

                    {(isAdmin && q.contentStatus !== 'Archived') ||
                    (!isAdmin && q.contentStatus === 'Draft') ? (
                      <button
                        type="button"
                        onClick={() => onArchiveQuestion(q)}
                        aria-label={`بایگانی ${q.id}`}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>بایگانی</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
