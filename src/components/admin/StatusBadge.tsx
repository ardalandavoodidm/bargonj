import { AlertCircle } from 'lucide-react';
import type { ContentStatus } from '../../types/domain';
import { getContentStatusMeta } from '../../utils/formatters';

interface StatusBadgeProps {
  status: ContentStatus;
  needsResubmission?: boolean;
  compact?: boolean;
}

const SHORT_LABELS: Record<ContentStatus, string> = {
  Draft: 'پیش‌نویس',
  'Pending Review': 'در انتظار بررسی',
  Approved: 'تأییدشده',
  Published: 'منتشرشده',
  Archived: 'بایگانی',
};

/**
 * Consistent editorial status badge across Admin tables, drawers, and review queue.
 */
export function StatusBadge({
  status,
  needsResubmission = false,
  compact = false,
}: StatusBadgeProps) {
  const meta = getContentStatusMeta(status);

  if (needsResubmission && status === 'Draft') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-crimson-50 px-2.5 py-1 text-[11px] font-bold text-crimson-700 whitespace-nowrap">
        <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>نیازمند اصلاح</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${meta.bgClass} ${meta.textClass}`}
    >
      {compact ? SHORT_LABELS[status] : meta.labelFa}
    </span>
  );
}
