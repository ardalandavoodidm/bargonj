import { useState } from 'react';
import { History, Plus, Trash2 } from 'lucide-react';
import type {
  DifficultyLevel,
  MatchingPair,
  Product,
  ProductCategory,
  Question,
  QuestionOption,
  QuestionType,
} from '../../types/domain';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  validateQuestionInput,
} from '../../utils/adminLogic';
import { DrawerShell } from '../ui/DrawerShell';
import { StatusBadge } from './StatusBadge';

export interface QuestionFormValues {
  questionText: string;
  questionType: QuestionType;
  relatedProductId: string;
  difficulty: DifficultyLevel;
  options: QuestionOption[];
  correctAnswer: string;
  correctOptionIds: string[];
  matchingPairs: MatchingPair[];
  explanation: string;
  educationalObjective: string;
  contentSource: string;
  sourceVerified: boolean;
  isDemoContent: boolean;
  submitForReview: boolean;
}

interface AdminQuestionDrawerProps {
  question: Question | null;
  products: Product[];
  categories: ProductCategory[];
  requireSourceVerification: boolean;
  onClose: () => void;
  onSave: (values: QuestionFormValues, existingId?: string) => void;
}

const DEFAULT_OPTIONS: QuestionOption[] = [
  { id: 'opt-1', text: '' },
  { id: 'opt-2', text: '' },
  { id: 'opt-3', text: '' },
];

export function AdminQuestionDrawer({
  question,
  products,
  categories,
  requireSourceVerification,
  onClose,
  onSave,
}: AdminQuestionDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<'form' | 'history'>('form');
  const [questionText, setQuestionText] = useState(question?.questionText ?? '');
  const [questionType, setQuestionType] = useState<QuestionType>(
    question?.questionType ?? 'multiple_choice'
  );
  const [relatedProductId, setRelatedProductId] = useState(
    question?.relatedProductId ?? products[0]?.id ?? ''
  );
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(question?.difficulty ?? 'easy');
  const [options, setOptions] = useState<QuestionOption[]>(
    question && question.options.length >= 2 ? question.options : DEFAULT_OPTIONS
  );
  const [correctAnswer, setCorrectAnswer] = useState(
    question?.correctAnswer ?? (question?.questionType === 'true_false' ? 'true' : 'opt-1')
  );
  const [correctOptionIds, setCorrectOptionIds] = useState<string[]>(
    question?.correctOptionIds ?? []
  );
  const [matchingPairs, setMatchingPairs] = useState<MatchingPair[]>(
    question?.matchingPairs && question.matchingPairs.length >= 2
      ? question.matchingPairs
      : [
          { id: 'mp-1', prompt: '', match: '' },
          { id: 'mp-2', prompt: '', match: '' },
        ]
  );
  const [explanation, setExplanation] = useState(question?.explanation ?? '');
  const [educationalObjective, setEducationalObjective] = useState(
    question?.educationalObjective ?? ''
  );
  const [contentSource, setContentSource] = useState(question?.contentSource ?? '');
  const [sourceVerified, setSourceVerified] = useState(question?.sourceVerified ?? false);
  const [isDemoContent, setIsDemoContent] = useState(question?.isDemoContent ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const selectedProduct = products.find((p) => p.id === relatedProductId);
  const selectedCategory = categories.find((c) => c.id === selectedProduct?.category);

  const handleTypeChange = (nextType: QuestionType) => {
    setQuestionType(nextType);
    setErrors({});
    if (nextType === 'true_false') {
      setCorrectAnswer('true');
    } else if (nextType === 'multiple_choice') {
      setCorrectAnswer(options[0]?.id ?? 'opt-1');
    } else if (nextType === 'fill_blank') {
      setCorrectAnswer('');
    }
  };

  const handleAddOption = () => {
    if (options.length >= 5) return;
    setOptions((prev) => [...prev, { id: `opt-${Date.now()}`, text: '' }]);
  };

  const handleRemoveOption = (optId: string) => {
    if (options.length <= 2) return;
    const next = options.filter((o) => o.id !== optId);
    setOptions(next);
    if (correctAnswer === optId) {
      setCorrectAnswer(next[0]?.id ?? '');
    }
    setCorrectOptionIds((prev) => prev.filter((id) => id !== optId));
  };

  const toggleSelectAllCorrect = (optId: string) => {
    setCorrectOptionIds((prev) =>
      prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId]
    );
  };

  const handleSubmit = (submitForReview: boolean) => {
    const cleanedOptions =
      questionType === 'true_false'
        ? [
            { id: 'true', text: 'درست' },
            { id: 'false', text: 'نادرست' },
          ]
        : questionType === 'multiple_choice' || questionType === 'select_all'
          ? options.filter((o) => o.text.trim().length > 0)
          : [];

    const cleanedPairs =
      questionType === 'matching'
        ? matchingPairs.filter((p) => p.prompt.trim().length > 0 && p.match.trim().length > 0)
        : [];

    const validationErrors = validateQuestionInput(
      {
        questionText,
        questionType,
        relatedProductId,
        options: cleanedOptions,
        correctAnswer,
        correctOptionIds,
        matchingPairs: cleanedPairs,
        explanation,
        educationalObjective,
        contentSource,
        sourceVerified,
      },
      requireSourceVerification
    );

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setDrawerTab('form');
      return;
    }

    onSave(
      {
        questionText: questionText.trim(),
        questionType,
        relatedProductId,
        difficulty,
        options: cleanedOptions,
        correctAnswer:
          questionType === 'select_all' || questionType === 'matching' ? '' : correctAnswer.trim(),
        correctOptionIds: questionType === 'select_all' ? correctOptionIds : undefined,
        matchingPairs: questionType === 'matching' ? cleanedPairs : undefined,
        explanation: explanation.trim(),
        educationalObjective: educationalObjective.trim(),
        contentSource: contentSource.trim(),
        sourceVerified,
        isDemoContent,
        submitForReview,
      } as QuestionFormValues,
      question?.id
    );
  };

  const willResetToReview =
    question && (question.contentStatus === 'Published' || question.contentStatus === 'Approved');

  return (
    <DrawerShell
      titleId="admin-question-drawer-title"
      eyebrow={question ? `ویرایش سؤال ${question.id} · نسخه ${question.version}` : 'افزودن سؤال جدید'}
      title={question ? QUESTION_TYPE_LABELS[question.questionType] : 'طراحی سؤال آموزشی'}
      closeLabel="بستن فرم سؤال"
      maxWidthClassName="max-w-2xl"
      onClose={onClose}
      footer={
        drawerTab === 'form' ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[11px] text-ink-muted">
              سؤال‌های تأییدنشده هرگز وارد بازی‌های کارمندان نمی‌شوند.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="min-h-[42px] flex-1 rounded-xl border border-border-hairline bg-surface px-4 py-2 text-xs font-bold text-ink-primary hover:bg-surface-subtle sm:flex-none whitespace-nowrap"
              >
                {willResetToReview ? 'ذخیره و ارسال مجدد' : 'ذخیره پیش‌نویس'}
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                className="min-h-[42px] flex-1 rounded-xl bg-crimson-600 px-4 py-2 text-xs font-bold text-white hover:bg-crimson-700 sm:flex-none whitespace-nowrap"
              >
                ارسال برای بررسی
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      {question ? (
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-border-hairline pb-3">
          <div className="inline-flex rounded-xl bg-surface-subtle p-1">
            <button
              type="button"
              onClick={() => setDrawerTab('form')}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold ${
                drawerTab === 'form' ? 'bg-surface text-ink-primary shadow-xs' : 'text-ink-muted'
              }`}
            >
              ویرایش سؤال
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('history')}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 text-xs font-semibold ${
                drawerTab === 'history' ? 'bg-surface text-ink-primary shadow-xs' : 'text-ink-muted'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              تاریخچه نسخه
            </button>
          </div>
          <StatusBadge
            status={question.contentStatus}
            needsResubmission={question.needsResubmission}
            compact
          />
        </div>
      ) : null}

      {drawerTab === 'history' && question ? (
        <div className="space-y-3">
          {question.versionHistory.map((entry) => (
            <div key={entry.id} className="rounded-2xl bg-surface-subtle p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-ink-primary">
                  نسخه {entry.version} · {entry.author}
                </span>
                <StatusBadge status={entry.statusAfter} compact />
              </div>
              <p className="mt-1.5 text-ink-secondary">{entry.summary}</p>
              <p className="mt-1 text-[11px] text-ink-muted">{entry.timestamp}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {question?.reviewComment ? (
            <div className="rounded-2xl bg-crimson-50 p-3.5 text-xs leading-6 text-crimson-700">
              <strong className="font-bold">یادداشت اصلاحی بازبین: </strong>
              {question.reviewComment}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="q-type" className="mb-1.5 block text-xs font-bold text-ink-primary">
                نوع سؤال *
              </label>
              <select
                id="q-type"
                value={questionType}
                onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              >
                {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((type) => (
                  <option key={type} value={type}>
                    {QUESTION_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="q-difficulty" className="mb-1.5 block text-xs font-bold text-ink-primary">
                سطح دشواری *
              </label>
              <select
                id="q-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              >
                {(Object.keys(DIFFICULTY_LABELS) as DifficultyLevel[]).map((level) => (
                  <option key={level} value={level}>
                    {DIFFICULTY_LABELS[level]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="q-product" className="mb-1.5 block text-xs font-bold text-ink-primary">
                محصول مرتبط *
              </label>
              <select
                id="q-product"
                value={relatedProductId}
                onChange={(e) => setRelatedProductId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm text-ink-primary focus:border-crimson-600 focus:bg-surface"
              >
                {products.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.name} ({prod.skuCode})
                  </option>
                ))}
              </select>
              {selectedCategory ? (
                <p className="mt-1 text-[11px] text-ink-muted">
                  دسته‌بندی خودکار: {selectedCategory.titleFa}
                </p>
              ) : null}
              {errors.relatedProductId ? (
                <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.relatedProductId}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label htmlFor="q-text" className="mb-1.5 block text-xs font-bold text-ink-primary">
              متن سؤال *
            </label>
            <textarea
              id="q-text"
              rows={3}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder={
                questionType === 'fill_blank'
                  ? 'مثال: آنزیم _____ باعث تجزیه قند طبیعی شیر می‌شود.'
                  : 'متن روشن و دقیق سؤال را بنویسید...'
              }
              className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3.5 text-sm leading-6 text-ink-primary focus:border-crimson-600 focus:bg-surface"
            />
            {errors.questionText ? (
              <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.questionText}</p>
            ) : null}
          </div>

          {/* Type-specific Answer Builder */}
          <div className="space-y-3 rounded-2xl border border-border-hairline bg-surface-subtle/60 p-4">
            <h3 className="text-xs font-bold text-ink-primary">
              طراحی پاسخ ({QUESTION_TYPE_LABELS[questionType]})
            </h3>

            {(questionType === 'multiple_choice' || questionType === 'select_all') ? (
              <div className="space-y-2.5">
                <p className="text-[11px] text-ink-muted">
                  {questionType === 'multiple_choice'
                    ? 'بین ۲ تا ۵ گزینه وارد کنید و یک گزینه صحیح را انتخاب کنید.'
                    : 'بین ۲ تا ۵ گزینه وارد کنید و همه موارد صحیح را تیک بزنید.'}
                </p>
                {options.map((opt, idx) => (
                  <div key={opt.id} className="flex items-center gap-2">
                    {questionType === 'multiple_choice' ? (
                      <input
                        type="radio"
                        name="mc-correct"
                        checked={correctAnswer === opt.id}
                        onChange={() => setCorrectAnswer(opt.id)}
                        aria-label={`انتخاب گزینه ${idx + 1} به عنوان پاسخ صحیح`}
                        className="h-4 w-4 shrink-0 accent-success-600"
                      />
                    ) : (
                      <input
                        type="checkbox"
                        checked={correctOptionIds.includes(opt.id)}
                        onChange={() => toggleSelectAllCorrect(opt.id)}
                        aria-label={`علامت‌گذاری گزینه ${idx + 1} به عنوان مورد درست`}
                        className="h-4 w-4 shrink-0 accent-success-600"
                      />
                    )}
                    <input
                      type="text"
                      value={opt.text}
                      onChange={(e) =>
                        setOptions((prev) =>
                          prev.map((item) =>
                            item.id === opt.id ? { ...item, text: e.target.value } : item
                          )
                        )
                      }
                      placeholder={`متن گزینه ${idx + 1}`}
                      className="min-h-[38px] flex-1 rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary focus:border-crimson-600"
                    />
                    {options.length > 2 ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(opt.id)}
                        aria-label={`حذف گزینه ${idx + 1}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-crimson-50 hover:text-crimson-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ))}
                {options.length < 5 ? (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:text-crimson-700"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>افزودن گزینه (حداکثر ۵)</span>
                  </button>
                ) : null}
                {errors.options ? (
                  <p className="text-[11px] font-medium text-crimson-600">{errors.options}</p>
                ) : null}
                {errors.correctAnswer ? (
                  <p className="text-[11px] font-medium text-crimson-600">{errors.correctAnswer}</p>
                ) : null}
              </div>
            ) : null}

            {questionType === 'true_false' ? (
              <div className="flex flex-wrap gap-3">
                {[
                  { id: 'true', label: 'درست' },
                  { id: 'false', label: 'نادرست' },
                ].map((choice) => (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => setCorrectAnswer(choice.id)}
                    aria-pressed={correctAnswer === choice.id}
                    className={`min-h-[40px] flex-1 rounded-xl px-4 text-xs font-bold transition-colors ${
                      correctAnswer === choice.id
                        ? 'bg-success-600 text-white'
                        : 'border border-border-hairline bg-surface text-ink-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            ) : null}

            {questionType === 'matching' ? (
              <div className="space-y-2.5">
                <p className="text-[11px] text-ink-muted">حداقل ۲ جفت کامل برای تطبیق وارد کنید.</p>
                {matchingPairs.map((pair, idx) => (
                  <div key={pair.id} className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={pair.prompt}
                      onChange={(e) =>
                        setMatchingPairs((prev) =>
                          prev.map((item) =>
                            item.id === pair.id ? { ...item, prompt: e.target.value } : item
                          )
                        )
                      }
                      placeholder={`مورد ${idx + 1} (مثال: بستنی)`}
                      className="col-span-5 min-h-[38px] rounded-xl border border-border-hairline bg-surface px-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={pair.match}
                      onChange={(e) =>
                        setMatchingPairs((prev) =>
                          prev.map((item) =>
                            item.id === pair.id ? { ...item, match: e.target.value } : item
                          )
                        )
                      }
                      placeholder="پاسخ متناظر (مثال: منفی ۱۸ درجه)"
                      className="col-span-6 min-h-[38px] rounded-xl border border-border-hairline bg-surface px-2.5 text-xs"
                    />
                    {matchingPairs.length > 2 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setMatchingPairs((prev) => prev.filter((item) => item.id !== pair.id))
                        }
                        aria-label={`حذف جفت ${idx + 1}`}
                        className="col-span-1 flex items-center justify-center rounded-xl text-ink-muted hover:text-crimson-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setMatchingPairs((prev) => [
                      ...prev,
                      { id: `mp-${Date.now()}`, prompt: '', match: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>افزودن جفت جدید</span>
                </button>
                {errors.matchingPairs ? (
                  <p className="text-[11px] font-medium text-crimson-600">{errors.matchingPairs}</p>
                ) : null}
              </div>
            ) : null}

            {questionType === 'fill_blank' ? (
              <div>
                <label htmlFor="q-blank-answer" className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                  کلمه یا عبارت صحیح برای جای خالی *
                </label>
                <input
                  id="q-blank-answer"
                  type="text"
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  placeholder="مثال: لاکتاز"
                  className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-sm"
                />
                {errors.correctAnswer ? (
                  <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.correctAnswer}</p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div>
            <label htmlFor="q-explanation" className="mb-1.5 block text-xs font-bold text-ink-primary">
              توضیح آموزشی پاسخ صحیح *
            </label>
            <textarea
              id="q-explanation"
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="w-full rounded-xl border border-border-hairline bg-surface-subtle p-3 text-sm leading-6 focus:border-crimson-600 focus:bg-surface"
            />
            {errors.explanation ? (
              <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.explanation}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="q-objective" className="mb-1.5 block text-xs font-bold text-ink-primary">
              هدف آموزشی *
            </label>
            <input
              id="q-objective"
              type="text"
              value={educationalObjective}
              onChange={(e) => setEducationalObjective(e.target.value)}
              placeholder="مثال: تسلط بر تفاوت نگهداری نان و لبنیات"
              className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm focus:border-crimson-600 focus:bg-surface"
            />
            {errors.educationalObjective ? (
              <p className="mt-1 text-[11px] font-medium text-crimson-600">{errors.educationalObjective}</p>
            ) : null}
          </div>

          <div className="space-y-2 rounded-2xl border border-border-hairline bg-surface-subtle/60 p-4">
            <label htmlFor="q-source" className="block text-xs font-bold text-ink-primary">
              منبع معتبر محتوا *
            </label>
            <input
              id="q-source"
              type="text"
              value={contentSource}
              onChange={(e) => setContentSource(e.target.value)}
              placeholder="مثال: بروشور رسمی محصول / راهنمای آموزشی دمو"
              className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs focus:border-crimson-600"
            />
            {errors.contentSource ? (
              <p className="text-[11px] font-medium text-crimson-600">{errors.contentSource}</p>
            ) : null}

            <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs font-semibold text-ink-primary">
              <input
                type="checkbox"
                checked={sourceVerified}
                onChange={(e) => setSourceVerified(e.target.checked)}
                className="h-4 w-4 accent-success-600"
              />
              <span>صحت این منبع توسط تیم محتوا بررسی و تأیید شده است</span>
            </label>
            {errors.sourceVerified ? (
              <p className="text-[11px] font-medium text-crimson-600">{errors.sourceVerified}</p>
            ) : null}

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-secondary">
              <input
                type="checkbox"
                checked={isDemoContent}
                onChange={(e) => setIsDemoContent(e.target.checked)}
                className="h-4 w-4 accent-amber-warm-600"
              />
              <span>علامت‌گذاری به‌عنوان داده نمایشی</span>
            </label>
          </div>
        </div>
      )}
    </DrawerShell>
  );
}
