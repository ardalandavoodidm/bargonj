/**
 * Accessible RTL Skeleton fallback for lazy-loaded pages and async data views.
 */
export function PageSkeleton({ label = 'در حال بارگذاری صفحه...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="space-y-5 animate-pulse"
    >
      <span className="sr-only">{label}</span>
      <div className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="h-5 w-48 rounded-lg bg-border-hairline" />
        <div className="mt-2.5 h-3.5 w-72 max-w-full rounded-lg bg-surface-subtle" />
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="h-20 rounded-2xl bg-surface-subtle" />
          <div className="h-20 rounded-2xl bg-surface-subtle" />
          <div className="h-20 rounded-2xl bg-surface-subtle" />
          <div className="h-20 rounded-2xl bg-surface-subtle" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="h-44 rounded-3xl border border-border-hairline bg-surface p-5" />
        <div className="h-44 rounded-3xl border border-border-hairline bg-surface p-5" />
      </div>
    </div>
  );
}
