import type { KnowledgeTrendPoint, NumeralLocale } from '../../types/domain';
import { formatDateAdded, formatNumber } from '../../utils/formatters';

interface KnowledgeTrendChartProps {
  points: KnowledgeTrendPoint[];
  numeralLocale: NumeralLocale;
}

/**
 * Lightweight, dependency-free SVG trend chart illustrating cumulative knowledge accuracy over time.
 */
export function KnowledgeTrendChart({ points, numeralLocale }: KnowledgeTrendChartProps) {
  if (points.length === 0) {
    return (
      <div className="rounded-2xl bg-surface-subtle p-6 text-center text-xs leading-6 text-ink-muted">
        هنوز جلسه سنجش تکمیل‌شده‌ای برای رسم نمودار پیشرفت وجود ندارد. با انجام اولین بازی یا جلسه مرور هوشمند، روند رشد دانش شما اینجا نمایش داده می‌شود.
      </div>
    );
  }

  const width = 560;
  const height = 190;
  const padX = 36;
  const padY = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const getX = (index: number) => {
    if (points.length === 1) return padX + innerW / 2;
    return padX + (index / (points.length - 1)) * innerW;
  };
  const getY = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    return padY + (1 - clamped / 100) * innerH;
  };

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.cumulativeAccuracy).toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${getX(points.length - 1).toFixed(1)} ${(padY + innerH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
      : '';

  const gridLevels = [0, 50, 100];

  return (
    <div className="space-y-2">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[300px]"
          role="img"
          aria-label="نمودار روند دقت دانش در طول زمان"
        >
          {/* Horizontal gridlines */}
          {gridLevels.map((lvl) => {
            const y = getY(lvl);
            return (
              <g key={lvl}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#E8E3DC"
                  strokeWidth="1"
                  strokeDasharray={lvl === 0 ? undefined : '4 4'}
                />
                <text
                  x={padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#7A7269] text-[10px]"
                >
                  {formatNumber(lvl, numeralLocale)}٪
                </text>
              </g>
            );
          })}

          {/* Subtle shaded area */}
          {areaPath ? (
            <path d={areaPath} fill="#1B7F4B" fillOpacity="0.1" />
          ) : null}

          {/* Cumulative accuracy line */}
          <path
            d={linePath}
            fill="none"
            stroke="#1B7F4B"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Data nodes */}
          {points.map((pt, i) => {
            const cx = getX(i);
            const cy = getY(pt.cumulativeAccuracy);
            return (
              <g key={pt.id}>
                <circle cx={cx} cy={cy} r="5" fill="#FFFFFF" stroke="#1B7F4B" strokeWidth="2.5" />
                <text
                  x={cx}
                  y={Math.max(12, cy - 10)}
                  textAnchor="middle"
                  className="fill-[#1F1C19] text-[10px] font-bold"
                >
                  {formatNumber(pt.cumulativeAccuracy, numeralLocale)}٪
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Concise X-axis legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2 text-[11px] text-ink-muted tabular-nums">
        <span>
          شروع: {formatDateAdded(points[0].isoDate, numeralLocale)} (
          {formatNumber(points[0].cumulativeAccuracy, numeralLocale)}٪)
        </span>
        <span>
          آخرین وضعیت: {formatDateAdded(points[points.length - 1].isoDate, numeralLocale)} (
          {formatNumber(points[points.length - 1].cumulativeAccuracy, numeralLocale)}٪ ·{' '}
          {formatNumber(points[points.length - 1].totalQuestionsAnswered, numeralLocale)} سؤال)
        </span>
      </div>
    </div>
  );
}
