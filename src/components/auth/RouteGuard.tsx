import { Lock, ServerOff } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  ENTERPRISE_ROLE_META,
  hasEnterprisePermission,
  type EnterprisePermission,
  type EnterpriseRole,
} from '../../config/rbac';

interface RouteGuardProps {
  isAuthenticated: boolean;
  userRole: EnterpriseRole | null;
  serverError?: string | null;
  allowedRoles?: EnterpriseRole[];
  requiredPermission?: EnterprisePermission;
  onRequestLogin?: () => void;
  onRetryConnection?: () => void;
  children: ReactNode;
}

/**
 * Production-grade frontend Route Guard.
 * Improves UX only — authoritative RBAC & scope checks are strictly enforced by NestJS backend.
 * Never renders Demo Role Switcher or Demo fallback content.
 */
export function RouteGuard({
  isAuthenticated,
  userRole,
  serverError,
  allowedRoles,
  requiredPermission,
  onRequestLogin,
  onRetryConnection,
  children,
}: RouteGuardProps) {
  if (serverError) {
    return (
      <section className="mx-auto max-w-lg rounded-3xl border border-crimson-200 bg-surface p-8 text-center shadow-[var(--shadow-card)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
          <ServerOff className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-lg font-extrabold text-ink-primary">
          عدم ارتباط با سرور عملیاتی
        </h2>
        <p className="mt-2 text-sm leading-7 text-ink-secondary">{serverError}</p>
        {onRetryConnection ? (
          <button
            type="button"
            onClick={onRetryConnection}
            className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-crimson-600 px-5 text-sm font-bold text-white transition-colors hover:bg-crimson-700"
          >
            تلاش مجدد برای اتصال
          </button>
        ) : null}
      </section>
    );
  }

  if (!isAuthenticated || !userRole) {
    return (
      <section className="mx-auto max-w-lg rounded-3xl border border-border-hairline bg-surface p-8 text-center shadow-[var(--shadow-card)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-subtle text-ink-primary">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-lg font-extrabold text-ink-primary">
          برای دسترسی وارد حساب سازمانی شوید
        </h2>
        <p className="mt-2 text-sm leading-7 text-ink-secondary">
          دسترسی به این بخش نیازمند نشست فعال و تأییدشده توسط سرور است.
        </p>
        {onRequestLogin ? (
          <button
            type="button"
            onClick={onRequestLogin}
            className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-crimson-600 px-5 text-sm font-bold text-white transition-colors hover:bg-crimson-700"
          >
            ورود به حساب سازمانی
          </button>
        ) : null}
      </section>
    );
  }

  const roleAllowed = !allowedRoles || allowedRoles.includes(userRole);
  const permAllowed =
    !requiredPermission || hasEnterprisePermission(userRole, requiredPermission);

  if (!roleAllowed || !permAllowed) {
    return (
      <section className="mx-auto max-w-lg rounded-3xl border border-border-hairline bg-surface p-8 text-center shadow-[var(--shadow-card)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-lg font-extrabold text-ink-primary">
          دسترسی مجاز نیست
        </h2>
        <p className="mt-2 text-sm leading-7 text-ink-secondary">
          نقش فعلی شما «{ENTERPRISE_ROLE_META[userRole].shortLabelFa}» مجوز مشاهده یا مدیریت این بخش را ندارد.
        </p>
      </section>
    );
  }

  return <>{children}</>;
}
