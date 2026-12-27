import { FRONTEND_ENV } from '../../config/environment';
import { ROLE_OPTIONS } from '../../config/navigation';
import { resolveIsolationFlags } from '../../config/rbac';
import type { UserRole } from '../../types/domain';

interface RoleSwitcherProps {
  activeRole: UserRole;
  onChangeRole: (role: UserRole) => void;
  compact?: boolean;
}

/**
 * Demo-only role switcher allowing evaluation of Employee, Content Manager, and Admin views.
 * Strictly disabled (renders null) in Production or API-backed enterprise mode.
 */
export function RoleSwitcher({
  activeRole,
  onChangeRole,
  compact = false,
}: RoleSwitcherProps) {
  const isolation = resolveIsolationFlags({
    isProduction: FRONTEND_ENV.isProduction,
    dataSource: FRONTEND_ENV.dataSource,
  });

  if (!isolation.allowDemoRoleSwitcher) {
    return null;
  }

  if (compact) {
    return (
      <div className="space-y-1.5">
        <label
          htmlFor="demo-role-select"
          className="block text-[11px] font-semibold text-ink-muted"
        >
          نقش نمایشی (آزمایشی)
        </label>
        <select
          id="demo-role-select"
          value={activeRole}
          onChange={(e) => onChangeRole(e.target.value as UserRole)}
          className="min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-2.5 text-xs font-semibold text-ink-primary focus:border-crimson-600"
        >
          {ROLE_OPTIONS.map((role) => (
            <option key={role.id} value={role.id}>
              {role.shortLabelFa}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div
      className="grid w-full grid-cols-3 gap-1 rounded-xl bg-surface-subtle p-1 sm:inline-flex sm:w-fit sm:self-start lg:self-center"
      role="group"
      aria-label="تغییر نقش نمایشی"
    >
      {ROLE_OPTIONS.map((role) => {
        const isActive = activeRole === role.id;
        return (
          <button
            key={role.id}
            type="button"
            onClick={() => onChangeRole(role.id)}
            aria-pressed={isActive}
            className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap sm:px-3.5 ${
              isActive
                ? 'bg-crimson-600 text-white shadow-xs'
                : 'text-ink-secondary hover:bg-surface hover:text-ink-primary'
            }`}
          >
            {role.shortLabelFa}
          </button>
        );
      })}
    </div>
  );
}
