import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  Clock,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type {
  DifficultyLevel,
  GameConfig,
  GameModeId,
  GameQuestionCount,
  GameSessionResult,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  Question,
  UserRole,
} from '../types/domain';
import { canAccessAdmin, DIFFICULTY_LABELS } from '../utils/adminLogic';
import { formatNumber } from '../utils/formatters';
import {
  DEFAULT_SCORING_CONFIG,
  GAME_COUNT_OPTIONS,
  GAME_MODES,
  buildGameSessionQuestions,
  formatDurationSeconds,
  getEligibleQuestionsForConfig,
  getModeAllowedQuestions,
} from '../utils/gameEngine';
import { GameResultsView } from '../components/games/GameResultsView';
import { GameSessionPlayer } from '../components/games/GameSessionPlayer';

interface GamesPageProps {
  eligibleQuestions: Question[];
  categories: ProductCategory[];
  products: Product[];
  gameHistory: GameSessionResult[];
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  onCompleteGame: (result: GameSessionResult) => void;
  onOpenProduct: (product: Product) => void;
  onOpenAdminQuestions: () => void;
  dueReviewCount?: number;
  onOpenSmartReview?: () => void;
}

type ActiveViewState =
  | { stage: 'center' }
  | { stage: 'playing'; config: GameConfig; sessionQuestions: Question[] }
  | { stage: 'results'; result: GameSessionResult; lastConfig: GameConfig };

function ModeIcon({ name }: { name: 'zap' | 'check_square' | 'layers' }) {
  if (name === 'zap') return <Zap className="h-5 w-5" aria-hidden="true" />;
  if (name === 'check_square') return <CheckSquare className="h-5 w-5" aria-hidden="true" />;
  return <Layers className="h-5 w-5" aria-hidden="true" />;
}

export function GamesPage({
  eligibleQuestions,
  categories,
  products,
  gameHistory,
  activeRole,
  numeralLocale,
  onCompleteGame,
  onOpenProduct,
  onOpenAdminQuestions,
  dueReviewCount = 0,
  onOpenSmartReview,
}: GamesPageProps) {
  const [selectedMode, setSelectedMode] = useState<Exclude<GameModeId, 'daily_challenge' | 'smart_review'>>('quick_quiz');
  const [categoryId, setCategoryId] = useState<ProductCategoryId | 'all'>('all');
  const [productId, setProductId] = useState<string | 'all'>('all');
  const [difficulty, setDifficulty] = useState<DifficultyLevel | 'all'>('all');
  const [questionCount, setQuestionCount] = useState<GameQuestionCount>(5);
  const [view, setView] = useState<ActiveViewState>({ stage: 'center' });

  const currentConfig: GameConfig = useMemo(
    () => ({
      mode: selectedMode,
      categoryId,
      productId,
      difficulty,
      questionCount,
    }),
    [selectedMode, categoryId, productId, difficulty, questionCount]
  );

  // Narrow product dropdown by selected category when chosen
  const selectableProducts = useMemo(
    () =>
      categoryId === 'all'
        ? products
        : products.filter((p) => p.category === categoryId),
    [categoryId, products]
  );

  const poolInfo = useMemo(
    () => getEligibleQuestionsForConfig(eligibleQuestions, currentConfig),
    [currentConfig, eligibleQuestions]
  );

  const modeCounts = useMemo(
    () => ({
      quick_quiz: getModeAllowedQuestions(eligibleQuestions, 'quick_quiz').length,
      correct_statements: getModeAllowedQuestions(eligibleQuestions, 'correct_statements').length,
      product_challenge: getModeAllowedQuestions(eligibleQuestions, 'product_challenge').length,
    }),
    [eligibleQuestions]
  );

  const handleSelectMode = (mode: Exclude<GameModeId, 'daily_challenge' | 'smart_review'>) => {
    setSelectedMode(mode);
    setQuestionCount(5);
    if (mode === 'product_challenge') {
      // Pre-select a rich published product if user hasn't picked one yet
      const milk = products.find((p) => p.id === 'prod-milk-lactosefree');
      if (productId === 'all' && milk) {
        setCategoryId('all');
        setProductId(milk.id);
      }
    } else {
      setProductId('all');
    }
  };

  const handleCategoryChange = (nextCat: ProductCategoryId | 'all') => {
    setCategoryId(nextCat);
    if (nextCat !== 'all' && productId !== 'all') {
      const stillValid = products.some((p) => p.id === productId && p.category === nextCat);
      if (!stillValid) setProductId('all');
    }
  };

  const handleStartGame = (configToStart: GameConfig = currentConfig) => {
    const sessionQuestions = buildGameSessionQuestions(eligibleQuestions, configToStart);
    if (sessionQuestions.length === 0) return;
    setView({ stage: 'playing', config: configToStart, sessionQuestions });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRelaxFilters = () => {
    setCategoryId('all');
    setProductId('all');
    setDifficulty('all');
    setQuestionCount(5);
  };

  const handleGameComplete = (result: GameSessionResult) => {
    onCompleteGame(result);
    setView({ stage: 'results', result, lastConfig: result.configSnapshot });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---------- Active Game Player View ----------
  if (view.stage === 'playing') {
    return (
      <GameSessionPlayer
        config={view.config}
        questions={view.sessionQuestions}
        products={products}
        numeralLocale={numeralLocale}
        scoringConfig={DEFAULT_SCORING_CONFIG}
        onComplete={handleGameComplete}
        onExit={() => setView({ stage: 'center' })}
      />
    );
  }

  // ---------- Results View ----------
  if (view.stage === 'results') {
    return (
      <GameResultsView
        result={view.result}
        products={products}
        numeralLocale={numeralLocale}
        onPlayAgain={() => handleStartGame(view.lastConfig)}
        onBackToCenter={() => setView({ stage: 'center' })}
        onOpenProduct={onOpenProduct}
        onOpenSmartReview={onOpenSmartReview}
      />
    );
  }

  // ---------- Game Center & Configuration View ----------
  const activeModeMeta = GAME_MODES.find((m) => m.id === selectedMode) ?? GAME_MODES[0];

  return (
    <div className="space-y-6">
      {/* Header Transparency Banner */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-ink-primary sm:text-lg">
                مرکز بازی‌های آموزشی بارگُنج
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-6 text-ink-secondary sm:text-sm">
                یادگیری کوتاه، تعاملی و بدون فشار از روی بانک سؤال «منتشرشده و دارای منبع تأییدشده». اول دقت و یادگیری، بعد امتیاز سرعت!
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 rounded-2xl bg-success-50 px-3.5 py-2 text-xs font-bold text-success-700 tabular-nums">
            <CheckCircle2 className="h-4 w-4 text-success-600" aria-hidden="true" />
            <span>{formatNumber(eligibleQuestions.length, numeralLocale)} سؤال تأییدشده</span>
          </div>
        </div>
      </section>

      {/* Phase 5 Smart Review Callout */}
      {dueReviewCount > 0 && onOpenSmartReview ? (
        <section className="flex flex-col justify-between gap-3 rounded-3xl border border-[#F2DEC5] bg-amber-warm-50 p-4 sm:flex-row sm:items-center sm:p-5">
          <div>
            <h3 className="text-sm font-extrabold text-amber-warm-700">
              {formatNumber(dueReviewCount, numeralLocale)} سؤال در صف مرور هوشمند شما منتظر است
            </h3>
            <p className="mt-0.5 text-xs text-ink-secondary">
              مرور تکرار فاصله‌دار بدون فشار زمان برای تثبیت پاسخ‌های اشتباه و مباحث ضعیف‌تر.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSmartReview}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-warm-600 px-5 text-xs font-bold text-white hover:bg-amber-warm-700 whitespace-nowrap"
          >
            <span>رفتن به مرور هوشمند</span>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      ) : null}

      {/* 3 Game Mode Selector Cards */}
      <section aria-label="حالت‌های بازی آموزشی" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {GAME_MODES.map((mode) => {
          const isSelected = selectedMode === mode.id;
          const availableCount = modeCounts[mode.id];
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => handleSelectMode(mode.id)}
              aria-pressed={isSelected}
              className={`flex h-full flex-col justify-between rounded-3xl border p-5 text-right transition-all sm:p-6 ${
                isSelected
                  ? 'border-crimson-600 bg-surface shadow-[var(--shadow-card-hover)] ring-1 ring-crimson-600/20'
                  : 'border-border-hairline bg-surface shadow-[var(--shadow-card)] hover:border-border-strong'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                      isSelected
                        ? 'bg-crimson-600 text-white'
                        : 'bg-surface-subtle text-crimson-600'
                    }`}
                  >
                    <ModeIcon name={mode.iconName} />
                  </span>
                  <span className="tabular-nums rounded-lg bg-surface-subtle px-2.5 py-1 text-[11px] font-semibold text-ink-muted">
                    {formatNumber(availableCount, numeralLocale)} سؤال آماده
                  </span>
                </div>

                <h3 className="mt-4 text-base font-extrabold text-ink-primary">{mode.titleFa}</h3>
                <p className="ltr-inline mt-0.5 text-[11px] text-ink-muted">{mode.titleEn}</p>
                <p className="mt-2.5 text-xs leading-6 text-ink-secondary">{mode.description}</p>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-3.5 text-[11px] text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {mode.timerLabel}
                </span>
                <span className="font-semibold text-ink-primary">{mode.supportedTypesLabel}</span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Game Configuration Panel */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-ink-primary">
              تنظیمات بازی: {activeModeMeta.titleFa}
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              دسته‌بندی، محصول، سطح دشواری و تعداد سؤال را انتخاب کنید؛ فقط سؤالات منتشرشده استفاده می‌شوند.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-success-600" aria-hidden="true" />
            فرمول امتیاز: ۱۰۰ صحیح + تا ۲۰ سرعت (بدون نمره منفی)
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Category */}
          <div>
            <label htmlFor="game-category" className="mb-1.5 block text-xs font-bold text-ink-primary">
              دسته‌بندی محصول
            </label>
            <select
              id="game-category"
              value={categoryId}
              onChange={(e) => handleCategoryChange(e.target.value as ProductCategoryId | 'all')}
              className="min-h-[44px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary focus:border-crimson-600 focus:bg-surface"
            >
              <option value="all">همه دسته‌بندی‌ها</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.titleFa}
                </option>
              ))}
            </select>
          </div>

          {/* Product */}
          <div>
            <label htmlFor="game-product" className="mb-1.5 block text-xs font-bold text-ink-primary">
              محصول مشخص
            </label>
            <select
              id="game-product"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary focus:border-crimson-600 focus:bg-surface"
            >
              <option value="all">همه محصولات منتشرشده</option>
              {selectableProducts.map((prod) => (
                <option key={prod.id} value={prod.id}>
                  {prod.name}
                </option>
              ))}
            </select>
          </div>

          {/* Difficulty */}
          <div>
            <label htmlFor="game-difficulty" className="mb-1.5 block text-xs font-bold text-ink-primary">
              سطح دشواری
            </label>
            <select
              id="game-difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel | 'all')}
              className="min-h-[44px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary focus:border-crimson-600 focus:bg-surface"
            >
              <option value="all">همه سطوح</option>
              {(Object.keys(DIFFICULTY_LABELS) as DifficultyLevel[]).map((level) => (
                <option key={level} value={level}>
                  {DIFFICULTY_LABELS[level]}
                </option>
              ))}
            </select>
          </div>

          {/* Question Count */}
          <div>
            <span className="mb-1.5 block text-xs font-bold text-ink-primary">تعداد سؤال</span>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="تعداد سؤال">
              {GAME_COUNT_OPTIONS.map((count) => {
                const isActive = questionCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setQuestionCount(count)}
                    className={`min-h-[44px] rounded-xl text-xs font-bold transition-colors tabular-nums ${
                      isActive
                        ? 'bg-crimson-600 text-white'
                        : 'border border-border-hairline bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
                    }`}
                  >
                    {formatNumber(count, numeralLocale)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pool Availability Notice & Start CTA */}
        <div className="mt-5 flex flex-col justify-between gap-4 border-t border-border-hairline pt-5 sm:flex-row sm:items-center">
          {poolInfo.isSufficient ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-success-700 tabular-nums">
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-success-600" aria-hidden="true" />
              <span>
                {formatNumber(poolInfo.totalAvailable, numeralLocale)} سؤال تأییدشده برای این تنظیمات آماده است؛ بازی با{' '}
                {formatNumber(questionCount, numeralLocale)} سؤال آغاز می‌شود.
              </span>
            </div>
          ) : (
            <div className="flex flex-1 items-start gap-2.5 rounded-2xl bg-amber-warm-50 p-3.5 text-xs leading-6 text-amber-warm-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  سؤال تأییدشده کافی برای این ترکیب وجود ندارد ({formatNumber(poolInfo.totalAvailable, numeralLocale)} از{' '}
                  {formatNumber(questionCount, numeralLocale)} مورد).
                </p>
                <p className="mt-0.5">
                  بارگُنج هرگز سؤال جعلی تولید نمی‌کند. فیلترها را گسترده‌تر کنید یا تعداد سؤال را کاهش دهید.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleRelaxFilters}
                    className="rounded-lg bg-surface px-3 py-1.5 text-[11px] font-bold text-ink-primary shadow-xs hover:bg-surface-subtle"
                  >
                    بازنشانی فیلترها (۵ سؤال)
                  </button>
                  {canAccessAdmin(activeRole) ? (
                    <button
                      type="button"
                      onClick={onOpenAdminQuestions}
                      className="rounded-lg bg-amber-warm-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-warm-700"
                    >
                      افزودن سؤال در پنل مدیریت
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={!poolInfo.isSufficient}
            onClick={() => handleStartGame(currentConfig)}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-crimson-600 px-7 text-sm font-extrabold text-white transition-colors hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>شروع بازی</span>
          </button>
        </div>
      </section>

      {/* Recent Game History */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-4.5 w-4.5 text-amber-warm-600" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink-primary">تاریخچه بازی‌های اخیر</h3>
          </div>
          <span className="tabular-nums text-xs text-ink-muted">
            {formatNumber(gameHistory.length, numeralLocale)} بازی تکمیل‌شده
          </span>
        </div>

        {gameHistory.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface-subtle p-5 text-center text-xs leading-6 text-ink-muted">
            هنوز بازی تکمیل‌شده‌ای ثبت نشده است. باز کردن بازی بدون پایان آن، در پیشرفت یادگیری محاسبه نمی‌شود.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-border-hairline">
            {gameHistory.slice(0, 6).map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-ink-primary">{session.modeLabelFa}</p>
                  <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                    {session.completedAt} · {formatNumber(session.correctCount, numeralLocale)} از{' '}
                    {formatNumber(session.totalQuestions, numeralLocale)} درست ·{' '}
                    {formatDurationSeconds(session.totalTimeSpentSeconds, numeralLocale)}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`tabular-nums rounded-lg px-2.5 py-1 font-bold ${
                      session.accuracyPercent >= 80
                        ? 'bg-success-50 text-success-700'
                        : session.accuracyPercent >= 50
                          ? 'bg-amber-warm-50 text-amber-warm-700'
                          : 'bg-crimson-50 text-crimson-700'
                    }`}
                  >
                    {formatNumber(session.accuracyPercent, numeralLocale)}٪ دقت
                  </span>
                  <span className="tabular-nums font-bold text-ink-primary">
                    {formatNumber(session.totalPoints, numeralLocale)} امتیاز
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setView({ stage: 'results', result: session, lastConfig: session.configSnapshot })
                    }
                    className="inline-flex items-center gap-1 font-semibold text-crimson-600 hover:underline"
                  >
                    <span>جزئیات</span>
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
