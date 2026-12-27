import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface DrawerShellProps {
  titleId: string;
  eyebrow: ReactNode;
  title: string;
  closeLabel: string;
  maxWidthClassName?: string;
  isDirty?: boolean;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Shared RTL drawer container used by Product, Game, Admin, and Campaign detail drawers.
 * Locks background scroll, traps Escape to close, optionally guards unsaved changes inline,
 * moves focus on open, and restores focus on close.
 */
export function DrawerShell({
  titleId,
  eyebrow,
  title,
  closeLabel,
  maxWidthClassName = 'max-w-lg',
  isDirty = false,
  onClose,
  footer,
  children,
}: DrawerShellProps) {
  useBodyScrollLock(true);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  }, [requestClose]);

  useEffect(() => {
    if (!isDirty && confirmDiscard) {
      setConfirmDiscard(false);
    }
  }, [isDirty, confirmDiscard]);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        requestCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink-primary/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={requestClose}
    >
      <div
        className={`animate-drawer-in flex h-full w-full ${maxWidthClassName} flex-col bg-surface shadow-[var(--shadow-drawer)]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border-hairline px-5 py-4">
          <div className="min-w-0">
            <div className="truncate text-xs text-ink-muted">{eyebrow}</div>
            <h2 id={titleId} className="truncate text-base font-bold text-ink-primary">
              {title}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={requestClose}
            aria-label={closeLabel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {confirmDiscard ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-warm-100 bg-amber-warm-50 px-5 py-3 text-xs text-amber-warm-700"
          >
            <span className="font-semibold">
              تغییرات ذخیره‌نشده دارید. آیا از بستن و صرف‌نظر از تغییرات مطمئن هستید؟
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-[34px] rounded-lg border border-border-hairline bg-surface px-3 font-semibold text-ink-primary hover:bg-surface-subtle whitespace-nowrap"
              >
                ادامه ویرایش
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[34px] rounded-lg bg-crimson-600 px-3 font-bold text-white hover:bg-crimson-700 whitespace-nowrap"
              >
                بستن بدون ذخیره
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>

        {footer ? (
          <div className="border-t border-border-hairline bg-surface px-5 py-4">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}
