import type { ReactNode } from 'react';
import {
  Bell,
  ChevronLeft,
  ClipboardCheck,
  Coins,
  Compass,
  LogIn,
  LogOut,
  MessageSquareWarning,
  ShieldCheck,
} from 'lucide-react';
import { FRONTEND_ENV } from '../../config/environment';
import { MAIN_NAVIGATION, NAV_GROUPS, getNavItem, getRoleMeta } from '../../config/navigation';
import { resolveIsolationFlags } from '../../config/rbac';
import type { NavSectionId, NumeralLocale, UserRole } from '../../types/domain';
import { canAccessAdmin } from '../../utils/adminLogic';
import { formatNumber } from '../../utils/formatters';
import { RoleSwitcher } from '../admin/RoleSwitcher';
import { BrandMark } from '../ui/BrandMark';
import { NavIcon } from '../ui/NavIcon';
import { OfflineBanner } from '../ui/StatePrimitives';
import { UserAvatar } from '../ui/UserAvatar';

interface AppShellProps {
  activeSection: NavSectionId;
  onNavigate: (section: NavSectionId) => void;
  userName: string;
  userAvatarUrl: string;
  userLevel: number;
  soliCoins: number;
  numeralLocale: NumeralLocale;
  activeRole: UserRole;
  onChangeRole: (role: UserRole) => void;
  pendingReviewCount: number;
  dueReviewCount?: number;
  unreadNotificationsCount?: number;
  userAvatarFrameClass?: string;
  appDataMode?: 'demo' | 'production';
  isAuthenticated?: boolean;
  onOpenAuthModal?: () => void;
  onLogout?: () => void;
  onOpenFeedback?: () => void;
  onOpenPilotAssessment?: () => void;
  onOpenIntro?: () => void;
  children: ReactNode;
}

/**
 * Responsive RTL Application Shell:
 * - Desktop (`lg:`): Right-side persistent navigation sidebar + compact sticky top bar + wide canvas.
 * - Mobile (`< lg`): Compact 56px sticky top bar + fixed 58px bottom tab bar (114px total).
 */
export function AppShell({
  activeSection,
  onNavigate,
  userName,
  userAvatarUrl,
  userLevel,
  soliCoins,
  numeralLocale,
  activeRole,
  onChangeRole,
  pendingReviewCount,
  dueReviewCount = 0,
  unreadNotificationsCount = 0,
  userAvatarFrameClass,
  appDataMode = 'demo',
  isAuthenticated = false,
  onOpenAuthModal,
  onLogout,
  onOpenFeedback,
  onOpenPilotAssessment,
  onOpenIntro,
  children,
}: AppShellProps) {
  const currentNav = getNavItem(activeSection);
  const roleAllowed = canAccessAdmin(activeRole);
  const roleMeta = getRoleMeta(activeRole);
  const isolation = resolveIsolationFlags({
    isProduction: FRONTEND_ENV.isProduction,
    dataSource: FRONTEND_ENV.dataSource,
  });
  const showDemoRoleSwitcher = isolation.allowDemoRoleSwitcher && appDataMode !== 'production';

  const visibleSidebarNav = MAIN_NAVIGATION.filter(
    (item) => !item.requiresAdminAccess || roleAllowed
  );
  // Keep mobile bottom navigation focused on the 5 core employee sections; authorized users and My Learning are accessible from header/home.
  const mobileBottomNav = MAIN_NAVIGATION.filter(
    (item) => !item.requiresAdminAccess && !item.hideOnMobileBottom
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink-primary lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:right-3 focus:z-[60] focus:rounded-xl focus:bg-crimson-600 focus:px-4 focus:py-2.5 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
      >
        پرش به محتوای اصلی
      </a>
      {/* Desktop RTL Sidebar */}
      <aside
        aria-label="منوی اصلی دسکتاپ"
        className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:border-l lg:border-border-hairline lg:bg-surface"
      >
        {/* Brand Identity */}
        <div className="flex items-center gap-3 border-b border-border-hairline px-5 py-5">
          <BrandMark size={38} className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-extrabold tracking-tight text-ink-primary">بارگُنج</span>
              <span className="ltr-inline text-[11px] font-semibold tracking-wider text-ink-muted">
                BARGONJ
              </span>
            </div>
            <p className="truncate text-[11px] text-ink-muted">پلتفرم دانش محصول سولیکو</p>
          </div>
        </div>

        {/* Grouped Navigation Links */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="ناوبری بخش‌ها">
          {NAV_GROUPS.map((group) => {
            const items = visibleSidebarNav.filter((item) => item.group === group.id);
            if (items.length === 0) return null;
            return (
              <div key={group.id}>
                <p className="mb-1.5 px-3 text-[11px] font-bold tracking-wide text-ink-muted">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const isActive = activeSection === item.id;
                    const showQueueCount = item.id === 'admin' && pendingReviewCount > 0;
                    const showLearningCount = item.id === 'learning' && dueReviewCount > 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-crimson-50 text-crimson-700 font-semibold'
                            : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <NavIcon
                            name={item.iconName}
                            className={`h-[18px] w-[18px] shrink-0 ${
                              isActive ? 'text-crimson-600' : 'text-ink-muted'
                            }`}
                            strokeWidth={isActive ? 2.2 : 1.8}
                          />
                          <span>{item.label}</span>
                        </span>
                        {showQueueCount ? (
                          <span className="tabular-nums rounded-lg bg-amber-warm-100 px-2 py-0.5 text-[11px] font-bold text-amber-warm-700">
                            {formatNumber(pendingReviewCount, numeralLocale)}
                          </span>
                        ) : null}
                        {showLearningCount ? (
                          <span className="tabular-nums rounded-lg bg-crimson-50 px-2 py-0.5 text-[11px] font-bold text-crimson-700">
                            {formatNumber(dueReviewCount, numeralLocale)}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Demo Role Switcher (Demo mode only) + User Summary */}
        <div className="space-y-3 border-t border-border-hairline p-4">
          {showDemoRoleSwitcher ? (
            <RoleSwitcher activeRole={activeRole} onChangeRole={onChangeRole} compact />
          ) : null}

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex w-full items-center gap-3 rounded-xl bg-surface-subtle p-2.5 text-right transition-colors hover:bg-[#EFEBE5]"
          >
            <UserAvatar
              src={userAvatarUrl}
              name={userName}
              size="md"
              className={userAvatarFrameClass || ''}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-ink-primary">{userName}</div>
              <div className="tabular-nums mt-0.5 text-xs text-ink-muted">
                سطح {formatNumber(userLevel, numeralLocale)} · {formatNumber(soliCoins, numeralLocale)} سولی‌کوین
              </div>
            </div>
          </button>
          {isAuthenticated && onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="flex min-h-[36px] w-full items-center justify-center gap-2 rounded-xl border border-border-hairline bg-surface px-3 py-1.5 text-xs font-semibold text-crimson-700 transition-colors hover:bg-crimson-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>خروج از حساب سازمانی</span>
            </button>
          ) : null}
          <div className="space-y-1.5">
            {onOpenIntro ? (
              <button
                type="button"
                onClick={onOpenIntro}
                className="flex min-h-[34px] w-full items-center justify-start gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
              >
                <Compass className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <span>معرفی سازمانی بارگُنج</span>
              </button>
            ) : null}
            {onOpenPilotAssessment ? (
              <button
                type="button"
                onClick={onOpenPilotAssessment}
                className="flex min-h-[34px] w-full items-center justify-start gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-crimson-600" aria-hidden="true" />
                <span>آزمون و نظرسنجی پایلوت</span>
              </button>
            ) : null}
            {onOpenFeedback ? (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="flex min-h-[34px] w-full items-center justify-start gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
              >
                <MessageSquareWarning className="h-3.5 w-3.5 text-amber-warm-600" aria-hidden="true" />
                <span>بازخورد و گزارش خطا</span>
              </button>
            ) : null}
          </div>
          <p className="px-1 text-[11px] leading-relaxed text-ink-muted">
            {appDataMode === 'production' ? 'محیط عملیاتی' : 'محیط نمایشی'} ·{' '}
            <span className="ltr-inline">SOLICO Group</span>
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Header (56px mobile, 64px desktop) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border-hairline bg-surface/92 px-4 backdrop-blur-md sm:px-6 lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="lg:hidden">
              <BrandMark size={30} />
            </div>
            <div className="min-w-0">
              {activeSection !== 'home' ? (
                <nav
                  aria-label="مسیر ناوبری"
                  className="hidden items-center gap-1 text-[11px] text-ink-muted lg:flex"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate('home')}
                    className="transition-colors hover:text-ink-primary"
                  >
                    خانه
                  </button>
                  <ChevronLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="font-medium text-ink-secondary">{currentNav.label}</span>
                </nav>
              ) : null}
              <h1 className="truncate text-sm font-bold text-ink-primary sm:text-base lg:text-[17px]">
                <span className="lg:hidden">{currentNav.label}</span>
                <span className="hidden lg:inline">{currentNav.pageTitle}</span>
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden text-xs font-medium text-ink-muted sm:inline whitespace-nowrap">
              {roleMeta.shortLabelFa} · {appDataMode === 'production' ? 'محیط عملیاتی' : 'محیط نمایشی'}
            </span>

            {onOpenAuthModal ? (
              <button
                type="button"
                onClick={onOpenAuthModal}
                aria-label={isAuthenticated ? 'مدیریت حساب کاربری' : 'ورود به حساب کاربری'}
                className={`hidden min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap sm:inline-flex ${
                  isAuthenticated
                    ? 'bg-success-50 text-success-700 hover:bg-success-100'
                    : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF] hover:text-ink-primary'
                }`}
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isAuthenticated ? 'حساب متصل' : 'ورود'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onNavigate('learning')}
              aria-label="یادگیری من و یادآورهای مرور هوشمند"
              className={`relative inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl transition-colors ${
                activeSection === 'learning'
                  ? 'bg-crimson-600 text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-crimson-50 hover:text-crimson-700'
              }`}
            >
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              {unreadNotificationsCount > 0 ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ${
                    activeSection === 'learning'
                      ? 'bg-[#FCE7D2] ring-crimson-600'
                      : 'bg-crimson-600 ring-surface'
                  }`}
                />
              ) : null}
            </button>

            {roleAllowed ? (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                aria-label="باز کردن پنل مدیریت محتوا"
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap lg:hidden ${
                  activeSection === 'admin'
                    ? 'bg-crimson-600 text-white'
                    : 'bg-crimson-50 text-crimson-700 hover:bg-crimson-100'
                }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>مدیریت</span>
                {pendingReviewCount > 0 ? (
                  <span className="tabular-nums rounded-md bg-white/25 px-1.5 text-[10px]">
                    {formatNumber(pendingReviewCount, numeralLocale)}
                  </span>
                ) : null}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onNavigate('achievements')}
              aria-label={`موجودی سولی‌کوین: ${formatNumber(soliCoins, numeralLocale)}. رفتن به کیف پول و دستاوردهای من`}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                activeSection === 'achievements'
                  ? 'bg-amber-warm-600 text-white'
                  : 'bg-amber-warm-50 text-amber-warm-700 hover:bg-amber-warm-100'
              }`}
            >
              <Coins
                className={`h-4 w-4 ${activeSection === 'achievements' ? 'text-white' : 'text-amber-warm-600'}`}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="tabular-nums">{formatNumber(soliCoins, numeralLocale)}</span>{' '}
              <span className="hidden font-medium sm:inline">سولی‌کوین</span>
            </button>
          </div>
        </header>

        <OfflineBanner />

        {/* Scrollable Content Viewport */}
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1260px] flex-1 px-4 pt-5 pb-24 focus:outline-none sm:px-6 lg:px-8 lg:pt-7 lg:pb-12"
        >
          <div key={activeSection} className="animate-panel-in">
            {children}
          </div>
          {onOpenFeedback || onOpenPilotAssessment ? (
            <div className="mt-8 flex flex-wrap justify-center gap-2 lg:hidden">
              {onOpenPilotAssessment ? (
                <button
                  type="button"
                  onClick={onOpenPilotAssessment}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-border-hairline bg-surface px-3.5 py-2 text-xs font-semibold text-ink-primary shadow-xs transition-colors hover:bg-surface-subtle"
                >
                  <ClipboardCheck className="h-4 w-4 text-crimson-600" aria-hidden="true" />
                  <span>آزمون پایلوت</span>
                </button>
              ) : null}
              {onOpenFeedback ? (
                <button
                  type="button"
                  onClick={onOpenFeedback}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-border-hairline bg-surface px-3.5 py-2 text-xs font-semibold text-ink-secondary shadow-xs transition-colors hover:bg-surface-subtle hover:text-ink-primary"
                >
                  <MessageSquareWarning className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
                  <span>بازخورد و گزارش خطا</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="منوی پایین موبایل"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-border-hairline bg-surface/95 backdrop-blur-md lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto grid h-[58px] max-w-lg grid-cols-5 items-center px-1">
          {mobileBottomNav.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 transition-colors whitespace-nowrap ${
                  isActive ? 'text-crimson-600' : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                <NavIcon
                  name={item.iconName}
                  className="h-5 w-5"
                  strokeWidth={isActive ? 2.3 : 1.75}
                />
                <span className={`text-[11px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
