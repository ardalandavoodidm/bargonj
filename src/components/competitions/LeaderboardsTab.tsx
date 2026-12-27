import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import type {
  CompetitionRecord,
  LeaderboardDimension,
  LeaderboardRankingConfig,
  NumeralLocale,
  ProductCategory,
  ProductCategoryId,
  RankedLeaderboardRow,
} from '../../types/domain';
import { formatNumber } from '../../utils/formatters';

interface LeaderboardsTabProps {
  dimension: LeaderboardDimension;
  selectedCategoryId: ProductCategoryId;
  selectedCompetitionId: string;
  categories: ProductCategory[];
  competitions: CompetitionRecord[];
  rows: RankedLeaderboardRow[];
  currentUserRow: RankedLeaderboardRow | null;
  rankingConfig: LeaderboardRankingConfig;
  numeralLocale: NumeralLocale;
  onChangeDimension: (dim: LeaderboardDimension) => void;
  onChangeCategory: (catId: ProductCategoryId) => void;
  onChangeCompetition: (compId: string) => void;
}

const DIMENSIONS: Array<{ id: LeaderboardDimension; label: string }> = [
  { id: 'overall', label: 'کلی' },
  { id: 'weekly', label: 'هفتگی' },
  { id: 'monthly', label: 'ماهانه' },
  { id: 'category', label: 'دسته‌بندی محصول' },
  { id: 'competition', label: 'رقابت خاص' },
];

export function LeaderboardsTab({
  dimension,
  selectedCategoryId,
  selectedCompetitionId,
  categories,
  competitions,
  rows,
  currentUserRow,
  rankingConfig,
  numeralLocale,
  onChangeDimension,
  onChangeCategory,
  onChangeCompetition,
}: LeaderboardsTabProps) {
  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h3 className="text-base font-extrabold text-ink-primary">
              جدول امتیازات چندبُعدی (محیط نمایشی)
            </h3>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              مبنای رتبه‌بندی قابل تنظیم: پاسخ صحیح ({formatNumber(rankingConfig.correctAnswerPoints, numeralLocale)}) + ضریب دقت ({formatNumber(rankingConfig.accuracyMultiplier, numeralLocale)}٪) + تکمیل فعالیت ({formatNumber(rankingConfig.activityCompletionPoints, numeralLocale)}) + برد دوئل ({formatNumber(rankingConfig.duelWinPoints, numeralLocale)}).
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="ابعاد جدول امتیازات">
            {DIMENSIONS.map((dim) => (
              <button
                key={dim.id}
                type="button"
                aria-pressed={dimension === dim.id}
                onClick={() => onChangeDimension(dim.id)}
                className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  dimension === dim.id
                    ? 'bg-crimson-600 text-white'
                    : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
                }`}
              >
                {dim.label}
              </button>
            ))}
          </div>
        </div>

        {dimension === 'category' ? (
          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border-hairline pt-4">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onChangeCategory(cat.id)}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap ${
                  selectedCategoryId === cat.id
                    ? 'bg-amber-warm-600 text-white'
                    : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]'
                }`}
              >
                {cat.titleFa}
              </button>
            ))}
          </div>
        ) : null}

        {dimension === 'competition' ? (
          <div className="mt-4 border-t border-border-hairline pt-4">
            <select
              aria-label="انتخاب رقابت"
              value={selectedCompetitionId}
              onChange={(e) => onChangeCompetition(e.target.value)}
              className="min-h-[40px] w-full max-w-md rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary"
            >
              {competitions.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.titleFa}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {/* Pinned Current User Position Card (Always visible even if outside top N) */}
        {currentUserRow ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-crimson-200 bg-crimson-50/70 px-4 py-3 text-xs">
            <div className="flex items-center gap-3">
              <span className="tabular-nums flex h-9 w-9 items-center justify-center rounded-xl bg-crimson-600 text-sm font-extrabold text-white">
                {formatNumber(currentUserRow.rank, numeralLocale)}
              </span>
              <div>
                <p className="font-extrabold text-ink-primary">
                  جایگاه فعلی شما ({currentUserRow.name})
                </p>
                <p className="text-[11px] text-ink-muted">
                  دقت تأییدشده: {formatNumber(currentUserRow.accuracyPercent, numeralLocale)}٪
                  {currentUserRow.departmentLabel ? ` · ${currentUserRow.departmentLabel}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <RankDeltaBadge delta={currentUserRow.rankDelta} locale={numeralLocale} />
              <span className="tabular-nums text-sm font-extrabold text-crimson-700">
                {formatNumber(currentUserRow.score, numeralLocale)} امتیاز
              </span>
            </div>
          </div>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-right text-xs">
            <thead>
              <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                <th className="px-3 py-3 font-semibold">رتبه</th>
                <th className="px-3 py-3 font-semibold">تغییر</th>
                <th className="px-3 py-3 font-semibold">همکار</th>
                <th className="px-3 py-3 font-semibold">واحد / تیم</th>
                <th className="px-3 py-3 text-center font-semibold">دقت</th>
                <th className="px-3 py-3 text-left font-semibold">امتیاز</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {rows.map((entry) => (
                <tr
                  key={entry.userId}
                  className={entry.isCurrentUser ? 'bg-crimson-50/45' : 'hover:bg-surface-subtle/40'}
                >
                  <td className="tabular-nums px-3 py-3 font-extrabold text-ink-primary">
                    {formatNumber(entry.rank, numeralLocale)}
                  </td>
                  <td className="px-3 py-3">
                    <RankDeltaBadge delta={entry.rankDelta} locale={numeralLocale} />
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      {entry.avatarUrl ? (
                        <img
                          src={entry.avatarUrl}
                          alt={entry.name}
                          className="h-8 w-8 rounded-full object-cover ring-1 ring-border-hairline"
                        />
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-subtle text-xs font-extrabold text-ink-secondary">
                          {entry.name.slice(0, 1)}
                        </span>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 font-bold text-ink-primary">
                          <span>{entry.name}</span>
                          {entry.isCurrentUser ? (
                            <span className="text-[10px] text-crimson-700">(شما)</span>
                          ) : entry.isSimulated ? (
                            <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                              شبیه‌سازی‌شده
                            </span>
                          ) : null}
                        </div>
                        {entry.roleTitle ? (
                          <div className="text-[10px] text-ink-muted">{entry.roleTitle}</div>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-ink-secondary">
                    {entry.departmentLabel ?? 'ثبت‌نشده'}
                  </td>
                  <td className="tabular-nums px-3 py-3 text-center font-semibold text-ink-secondary">
                    {formatNumber(entry.accuracyPercent, numeralLocale)}٪
                  </td>
                  <td className="tabular-nums px-3 py-3 text-left text-sm font-extrabold text-ink-primary">
                    {formatNumber(entry.score, numeralLocale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function RankDeltaBadge({ delta, locale }: { delta: number; locale: NumeralLocale }) {
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-lg bg-success-50 px-1.5 py-0.5 text-[11px] font-bold text-success-700 tabular-nums">
        <ArrowUp className="h-3 w-3" aria-hidden="true" />
        {formatNumber(delta, locale)}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-lg bg-crimson-50 px-1.5 py-0.5 text-[11px] font-bold text-crimson-700 tabular-nums">
        <ArrowDown className="h-3 w-3" aria-hidden="true" />
        {formatNumber(Math.abs(delta), locale)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-lg bg-surface-subtle px-1.5 py-0.5 text-[11px] text-ink-muted">
      <Minus className="h-3 w-3" aria-hidden="true" />
    </span>
  );
}
