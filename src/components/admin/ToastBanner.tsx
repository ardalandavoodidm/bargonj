import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'warning' | 'error';
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const styles =
    toast.tone === 'error'
      ? 'border-[#E6C2C5] bg-[#FDF2F3] text-crimson-700'
      : toast.tone === 'warning'
        ? 'border-[#F0DEC7] bg-amber-warm-50 text-amber-warm-700'
        : 'border-[#CAE2D4] bg-success-50 text-success-700';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 z-[60] mx-auto max-w-md lg:bottom-6 lg:left-6 lg:right-auto"
    >
      <div className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-lg ${styles}`}>
        <div className="flex items-center gap-2">
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{toast.text}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="بستن پیام"
          className="rounded-lg p-1 hover:bg-black/5"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
