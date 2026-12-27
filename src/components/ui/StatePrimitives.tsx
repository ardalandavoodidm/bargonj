import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Inbox,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';

export const OfflineBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full border-b border-amber-warm-100 bg-amber-warm-50 px-4 py-2 text-xs font-medium text-amber-warm-700"
    >
      <div className="mx-auto flex max-w-[1260px] items-center justify-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0 text-amber-warm-600" aria-hidden="true" />
        <span>
          اتصال اینترنت قطع است. تغییرات تا برقراری مجدد اتصال به سرور ارسال نمی‌شوند.
        </span>
      </div>
    </div>
  );
};

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  compact = false,
}) => (
  <div
    className={`flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-border-strong bg-surface-subtle/60 text-center ${
      compact ? 'px-4 py-8' : 'px-6 py-12'
    }`}
  >
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink-muted ring-1 ring-border-hairline">
      {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
    </div>
    <h3 className="text-sm font-bold text-ink-primary">{title}</h3>
    {description ? (
      <p className="mt-1.5 max-w-md text-xs leading-6 text-ink-secondary">
        {description}
      </p>
    ) : null}
    {action ? <div className="mt-4">{action}</div> : null}
  </div>
);

export interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'دریافت اطلاعات با خطا مواجه شد',
  description,
  onRetry,
  retryLabel = 'تلاش مجدد',
  compact = false,
}) => (
  <div
    role="alert"
    className={`flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-danger-100 bg-danger-50/70 text-center ${
      compact ? 'px-4 py-6' : 'px-6 py-10'
    }`}
  >
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-danger-600 ring-1 ring-danger-100">
      <AlertCircle className="h-5 w-5" aria-hidden="true" />
    </div>
    <h3 className="text-sm font-bold text-danger-700">{title}</h3>
    <p className="mt-1.5 max-w-md text-xs leading-6 text-danger-700/90">{description}</p>
    {onRetry ? (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-control)] border border-danger-100 bg-surface px-3.5 py-2 text-xs font-semibold text-danger-700 transition-colors hover:bg-danger-50 whitespace-nowrap"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        {retryLabel}
      </button>
    ) : null}
  </div>
);

export interface PermissionDeniedStateProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}

export const PermissionDeniedState: React.FC<PermissionDeniedStateProps> = ({
  title = 'دسترسی محدود است',
  description = 'حساب کاربری شما مجوز مشاهده یا تغییر این بخش را ندارد. در صورت نیاز با مدیر سازمان خود هماهنگ کنید.',
  action,
}) => (
  <section
    role="alert"
    className="mx-auto flex max-w-xl flex-col items-center justify-center rounded-3xl border border-border-hairline bg-surface px-6 py-12 text-center shadow-[var(--shadow-card)]"
  >
    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600 ring-1 ring-crimson-200/70">
      <ShieldAlert className="h-6 w-6" aria-hidden="true" />
    </div>
    <h2 className="text-lg font-extrabold text-ink-primary">{title}</h2>
    <p className="mt-2 text-sm leading-7 text-ink-secondary">{description}</p>
    {action ? <div className="mt-6 w-full">{action}</div> : null}
  </section>
);

export interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  label?: string;
}

export const TableSkeleton: React.FC<TableSkeletonProps> = ({
  rows = 5,
  columns = 5,
  label = 'در حال بارگذاری جدول',
}) => (
  <div
    role="status"
    aria-label={label}
    className="overflow-hidden rounded-[var(--radius-card)] border border-border-hairline bg-surface"
  >
    <div className="border-b border-border-hairline bg-surface-subtle px-4 py-3">
      <div
        className="grid gap-3"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: columns }).map((_, idx) => (
          <div key={`h-${idx}`} className="h-3.5 rounded bg-border-strong/60" />
        ))}
      </div>
    </div>
    <div className="divide-y divide-border-hairline">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div
          key={`r-${rIdx}`}
          className="grid gap-3 px-4 py-3.5"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }).map((_, cIdx) => (
            <div
              key={`c-${rIdx}-${cIdx}`}
              className={`h-3.5 rounded bg-surface-subtle ${cIdx === 0 ? 'w-3/4' : 'w-1/2'}`}
            />
          ))}
        </div>
      ))}
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

export interface FieldErrorProps {
  message?: string | null;
  id?: string;
}

export const FieldError: React.FC<FieldErrorProps> = ({ message, id }) => {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="mt-1 flex items-center gap-1 text-xs font-medium text-danger-700"
    >
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
};
