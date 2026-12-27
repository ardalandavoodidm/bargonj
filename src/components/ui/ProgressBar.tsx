interface ProgressBarProps {
  value: number;
  ariaLabel: string;
  barClassName?: string;
  heightClassName?: string;
  minVisiblePercent?: number;
}

/**
 * Accessible horizontal progress bar with unified RTL-native fill direction and warm track color.
 */
export function ProgressBar({
  value,
  ariaLabel,
  barClassName = 'bg-crimson-600',
  heightClassName = 'h-2.5',
  minVisiblePercent = 0,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const renderWidth = clamped > 0 ? Math.max(minVisiblePercent, clamped) : minVisiblePercent;

  return (
    <div
      className={`${heightClassName} w-full overflow-hidden rounded-full bg-[#EFEAE2]`}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
    >
      <div
        className={`h-full rounded-full ${barClassName} transition-[width] duration-500 ease-out`}
        style={{ width: `${renderWidth}%` }}
      />
    </div>
  );
}
