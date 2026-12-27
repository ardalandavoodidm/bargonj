import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  Users,
} from 'lucide-react';
import type { ContentStoreState, NumeralLocale, UserRole } from '../../../types/domain';
import { useFirebase } from '../../../context/FirebaseContext';
import { getFirebaseConfigSummary } from '../../../services/firebase/firebaseClient';
import {
  fetchLiveBackendSummary,
  fetchLiveUsersList,
  updateUserRoleByAdmin,
  type LiveBackendSummary,
  type LiveUserRow,
} from '../../../services/firebase/firestoreService';
import {
  runDemoToFirestoreMigration,
  validateDemoStoreForMigration,
  type MigrationReport,
} from '../../../services/firebase/migrationService';
import { formatNumber } from '../../../utils/formatters';

interface AdminFirebaseSectionProps {
  store: ContentStoreState;
  numeralLocale: NumeralLocale;
}

export function AdminFirebaseSection({ store, numeralLocale }: AdminFirebaseSectionProps) {
  const {
    configured,
    appMode,
    setAppMode,
    authUser,
    userProfile,
    connectionStatus,
    isCheckingConnection,
    refreshConnection,
    openAuthModal,
  } = useFirebase();

  const configSummary = getFirebaseConfigSummary();
  const isProdAdmin = Boolean(authUser && userProfile?.role === 'admin');

  const [liveSummary, setLiveSummary] = useState<LiveBackendSummary | null>(null);
  const [liveUsers, setLiveUsers] = useState<LiveUserRow[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [includeCompetitions, setIncludeCompetitions] = useState(true);
  const [includeSettings, setIncludeSettings] = useState(true);
  const [confirmMigration, setConfirmMigration] = useState(false);
  const [migrationRunning, setMigrationRunning] = useState(false);
  const [migrationProgressLabel, setMigrationProgressLabel] = useState('');
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);
  const [migrationError, setMigrationError] = useState<string | null>(null);

  const preflightIssues = validateDemoStoreForMigration(store);

  const loadLiveStats = useCallback(async () => {
    if (!configured || !authUser) return;
    setLoadingLive(true);
    setLiveError(null);
    try {
      const summary = await fetchLiveBackendSummary();
      setLiveSummary(summary);
      if (isProdAdmin) {
        const users = await fetchLiveUsersList(50);
        setLiveUsers(users);
      }
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : 'دریافت آمار زنده از Firestore ناموفق بود. حالت Production به‌صورت خودکار به دمو تغییر نمی‌کند.'
      );
    } finally {
      setLoadingLive(false);
    }
  }, [configured, authUser, isProdAdmin]);

  useEffect(() => {
    if (appMode === 'production' && authUser) {
      void loadLiveStats();
    }
  }, [appMode, authUser, loadLiveStats]);

  const handleDryRun = async () => {
    setMigrationError(null);
    setMigrationRunning(true);
    try {
      const report = await runDemoToFirestoreMigration(store, {
        dryRun: true,
        overwriteExisting,
        includeCompetitions,
        includeSettings,
        actorUid: authUser?.uid || 'dry-run',
      });
      setMigrationReport(report);
    } finally {
      setMigrationRunning(false);
    }
  };

  const handleExecuteMigration = async () => {
    if (!authUser || !isProdAdmin) {
      setMigrationError('برای اجرای انتقال واقعی، باید با حساب مدیر ارشد (Admin) وارد شوید.');
      return;
    }
    if (!confirmMigration) {
      setMigrationError('ابتدا گزینه تأیید انتقال داده‌های نمایشی را فعال کنید.');
      return;
    }
    setMigrationError(null);
    setMigrationRunning(true);
    try {
      const report = await runDemoToFirestoreMigration(store, {
        dryRun: false,
        overwriteExisting,
        includeCompetitions,
        includeSettings,
        actorUid: authUser.uid,
        onProgress: setMigrationProgressLabel,
      });
      setMigrationReport(report);
      setConfirmMigration(false);
      await loadLiveStats();
    } catch (err) {
      setMigrationError(err instanceof Error ? err.message : 'انتقال داده ناموفق بود.');
    } finally {
      setMigrationRunning(false);
      setMigrationProgressLabel('');
    }
  };

  const handleRoleUpdate = async (targetUid: string, nextRole: UserRole) => {
    if (!authUser || !isProdAdmin) return;
    setLiveError(null);
    try {
      await updateUserRoleByAdmin({ actorUid: authUser.uid, targetUid, nextRole });
      setLiveUsers((prev) =>
        prev.map((u) => (u.uid === targetUid ? { ...u, role: nextRole } : u))
      );
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'به‌روزرسانی نقش ناموفق بود.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Connection Status & Explicit Mode Switch */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                appMode === 'production'
                  ? 'bg-success-50 text-success-700'
                  : 'bg-amber-warm-50 text-amber-warm-700'
              }`}
            >
              <Cloud className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-ink-primary">
                وضعیت اتصال Firebase و تفکیک محیط
              </h3>
              <p className="mt-1 text-xs leading-6 text-ink-secondary">
                محیط فعلی:{' '}
                <strong>{appMode === 'production' ? 'عملیاتی (Production / Firestore)' : 'نمایشی (Demo / LocalStorage)'}</strong>
                . در حالت عملیاتی، در صورت بروز خطا هرگز بازگشت بی‌صدا به داده نمایشی انجام نمی‌شود.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap">
            <div className="inline-flex shrink-0 rounded-xl bg-surface-subtle p-1" role="group" aria-label="انتخاب حالت داده">
              <button
                type="button"
                onClick={() => setAppMode('demo')}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  appMode === 'demo'
                    ? 'bg-surface text-ink-primary shadow-xs'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                حالت نمایشی (Demo)
              </button>
              <button
                type="button"
                disabled={!configured}
                onClick={() => setAppMode('production')}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-50 ${
                  appMode === 'production'
                    ? 'bg-success-600 text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                حالت عملیاتی (Live)
              </button>
            </div>

            <button
              type="button"
              disabled={isCheckingConnection || !configured}
              onClick={() => void refreshConnection()}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isCheckingConnection ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>تست اتصال</span>
            </button>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
            <dt className="text-ink-muted">شناسه پروژه</dt>
            <dd className="ltr-inline mt-1 block truncate font-bold text-ink-primary">{configSummary.projectId}</dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
            <dt className="text-ink-muted">شناسه پایگاه داده</dt>
            <dd className="ltr-inline mt-1 block truncate font-bold text-ink-primary">{configSummary.databaseId}</dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
            <dt className="text-ink-muted">منبع پیکربندی</dt>
            <dd className="mt-1 truncate font-bold text-ink-primary">
              {configSummary.source.includes('VITE_') ? 'متغیرهای محیطی (Env)' : 'پیکربندی متصل پروژه'}
            </dd>
          </div>
          <div className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
            <dt className="text-ink-muted">حساب احراز هویت‌شده</dt>
            <dd className="mt-1 flex items-center justify-between gap-2">
              <span className="truncate font-bold text-ink-primary">
                {authUser ? userProfile?.displayName || authUser.email : 'وارد نشده'}
              </span>
              <button
                type="button"
                onClick={openAuthModal}
                className="shrink-0 text-[11px] font-bold text-crimson-600 hover:underline"
              >
                {authUser ? 'مدیریت' : 'ورود'}
              </button>
            </dd>
          </div>
        </dl>

        {connectionStatus ? (
          <div
            className={`mt-4 flex items-center gap-2 rounded-2xl p-3 text-xs font-medium ${
              connectionStatus.ok
                ? 'border border-success-100 bg-success-50 text-success-700'
                : 'border border-crimson-200 bg-crimson-50 text-crimson-700'
            }`}
          >
            {connectionStatus.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{connectionStatus.message}</span>
          </div>
        ) : null}
      </section>

      {/* Live Firestore Counts (Production) */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-crimson-600" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-ink-primary">گزارش زنده Firestore</h3>
              <p className="text-xs text-ink-muted">
                شمارش مستقیم اسناد ذخیره‌شده در پایگاه داده (جدا از داده‌های محلی Demo)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!authUser || loadingLive}
            onClick={() => void loadLiveStats()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-crimson-50 px-3.5 text-xs font-bold text-crimson-700 hover:bg-crimson-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingLive ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>بروزرسانی آمار</span>
          </button>
        </div>

        {liveError ? (
          <div className="mt-4 rounded-2xl border border-crimson-200 bg-crimson-50 p-3.5 text-xs text-crimson-700">
            {liveError}
          </div>
        ) : null}

        {!authUser ? (
          <p className="mt-4 rounded-2xl bg-surface-subtle p-4 text-xs text-ink-muted">
            برای مشاهده آمار زنده Firestore و مدیریت کاربران سازمانی، ابتدا از طریق دکمه «ورود» با حساب خود احراز هویت شوید.
          </p>
        ) : liveSummary ? (
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ['دسته‌بندی‌ها', liveSummary.categoriesCount],
              ['محصولات (کل / منتشرشده)', `${formatNumber(liveSummary.productsTotal, numeralLocale)} / ${formatNumber(liveSummary.productsPublished, numeralLocale)}`],
              ['سؤالات (کل / منتشرشده)', `${formatNumber(liveSummary.questionsTotal, numeralLocale)} / ${formatNumber(liveSummary.questionsPublished, numeralLocale)}`],
              ['کاربران ثبت‌شده', liveSummary.usersCount],
              ['گزارش فعالیت‌ها', liveSummary.activityLogsCount],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl bg-surface-subtle p-3.5 text-center">
                <dt className="text-[11px] text-ink-muted">{label}</dt>
                <dd className="tabular-nums mt-1 text-lg font-extrabold text-ink-primary">
                  <span dir="ltr" className="inline-block">
                    {typeof val === 'number' ? formatNumber(val, numeralLocale) : val}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-4 rounded-2xl bg-surface-subtle p-4 text-xs text-ink-muted">
            برای دریافت تعداد اسناد واقعی، روی «بروزرسانی آمار» کلیک کنید.
          </p>
        )}
      </section>

      {/* Controlled Idempotent Migration Tool */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-start gap-2.5">
          <UploadCloud className="mt-0.5 h-5 w-5 shrink-0 text-amber-warm-600" aria-hidden="true" />
          <div>
            <h3 className="text-base font-bold text-ink-primary">
              ابزار انتقال کنترل‌شده داده‌های نمایشی به Firestore
            </h3>
            <p className="mt-0.5 text-xs leading-6 text-ink-muted">
              این ابزار هرگز به‌صورت خودکار اجرا نمی‌شود. تمام رکوردهای منتقل‌شده با برچسب{' '}
              <span className="ltr-inline font-mono">isDemoContent: true</span> نشانه‌گذاری می‌شوند و اسناد موجود بدون تأیید صریح بازنویسی نمی‌شوند.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <label className="flex items-center gap-2 rounded-xl bg-surface-subtle p-3 font-medium text-ink-primary">
            <input
              type="checkbox"
              checked={includeCompetitions}
              onChange={(e) => setIncludeCompetitions(e.target.checked)}
              className="h-4 w-4 accent-crimson-600"
            />
            شامل رقابت‌ها، کمپین‌ها و تیم‌ها
          </label>
          <label className="flex items-center gap-2 rounded-xl bg-surface-subtle p-3 font-medium text-ink-primary">
            <input
              type="checkbox"
              checked={includeSettings}
              onChange={(e) => setIncludeSettings(e.target.checked)}
              className="h-4 w-4 accent-crimson-600"
            />
            شامل تنظیمات گیمیفیکیشن و حاکمیت
          </label>
          <label className="flex items-center gap-2 rounded-xl bg-surface-subtle p-3 font-medium text-ink-primary">
            <input
              type="checkbox"
              checked={overwriteExisting}
              onChange={(e) => setOverwriteExisting(e.target.checked)}
              className="h-4 w-4 accent-amber-warm-600"
            />
            بازنویسی اسناد موجود (احتیاط)
          </label>
        </div>

        <div className="mt-3 rounded-2xl bg-surface-subtle p-3.5 text-xs text-ink-secondary">
          اعتبارسنجی اولیه داده‌های محلی:{' '}
          {preflightIssues.length === 0 ? (
            <span className="font-bold text-success-700">همه رکوردها مطابق Schema هستند (۰ خطا)</span>
          ) : (
            <span className="font-bold text-crimson-700">
              {formatNumber(preflightIssues.length, numeralLocale)} مورد نیازمند اصلاح
            </span>
          )}
        </div>

        <label className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-warm-100 bg-amber-warm-50/70 p-3 text-xs leading-6 text-amber-warm-700">
          <input
            type="checkbox"
            checked={confirmMigration}
            onChange={(e) => setConfirmMigration(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-crimson-600"
          />
          <span>
            تأیید می‌کنم که اجرای انتقال واقعی، داده‌های نمایشی را با شناسه و برچسب دمو در Firestore پروژه متصل‌شده ثبت می‌کند.
          </span>
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={migrationRunning}
            onClick={() => void handleDryRun()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-surface-subtle px-4 text-xs font-bold text-ink-primary hover:bg-[#ECE7DF] disabled:opacity-50"
          >
            <span>پیش‌بررسی بدون نوشتن (Dry Run)</span>
          </button>
          <button
            type="button"
            disabled={migrationRunning || !isProdAdmin || !confirmMigration}
            onClick={() => void handleExecuteMigration()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 disabled:opacity-50"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            <span>{migrationRunning ? migrationProgressLabel || 'در حال اجرا...' : 'اجرای انتقال به Firestore'}</span>
          </button>
          {!isProdAdmin ? (
            <span className="text-[11px] text-ink-muted">
              اجرای انتقال واقعی نیازمند ورود با نقش مدیر ارشد واقعی در Firestore است.
            </span>
          ) : null}
        </div>

        {migrationError ? (
          <div className="mt-3 rounded-xl border border-crimson-200 bg-crimson-50 p-3 text-xs text-crimson-700">
            {migrationError}
          </div>
        ) : null}

        {migrationReport ? (
          <div className="mt-4 rounded-2xl border border-border-hairline bg-surface-subtle p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-ink-primary">
                گزارش انتقال ({migrationReport.dryRun ? 'پیش‌بررسی Dry Run' : 'اجرای واقعی'}) —{' '}
                <span className="ltr-inline font-mono">{migrationReport.id}</span>
              </span>
              <span className="tabular-nums text-ink-secondary">
                بررسی‌شده: {formatNumber(migrationReport.totalAttempted, numeralLocale)} · نوشته‌شده:{' '}
                {formatNumber(migrationReport.totalWritten, numeralLocale)} · ردشده (تکراری):{' '}
                {formatNumber(migrationReport.totalSkipped, numeralLocale)} · خطا:{' '}
                {formatNumber(migrationReport.totalErrors, numeralLocale)}
              </span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-right text-[11px]">
                <thead className="border-b border-border-hairline text-ink-muted">
                  <tr>
                    <th className="py-1.5 font-semibold">کالکشن</th>
                    <th className="py-1.5 font-semibold">کل</th>
                    <th className="py-1.5 font-semibold">نوشته‌شده</th>
                    <th className="py-1.5 font-semibold">ردشده</th>
                    <th className="py-1.5 font-semibold">خطا</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {migrationReport.collections.map((row) => (
                    <tr key={row.collection}>
                      <td className="ltr-inline py-1.5 text-right font-mono text-ink-primary">{row.collection}</td>
                      <td className="tabular-nums py-1.5">{formatNumber(row.attempted, numeralLocale)}</td>
                      <td className="tabular-nums py-1.5 text-success-700">{formatNumber(row.written, numeralLocale)}</td>
                      <td className="tabular-nums py-1.5 text-ink-muted">{formatNumber(row.skipped, numeralLocale)}</td>
                      <td className="tabular-nums py-1.5 text-crimson-700">{formatNumber(row.errors, numeralLocale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>

      {/* Organizational Users & RBAC (Live Admin Only) */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-crimson-600" aria-hidden="true" />
          <div>
            <h3 className="text-base font-bold text-ink-primary">مدیریت نقش کاربران واقعی (RBAC)</h3>
            <p className="text-xs text-ink-muted">
              تغییر نقش واقعی در Firestore که توسط قوانین امنیتی و سرور کنترل می‌شود (کاملاً جدا از تغییر نقش نمایشی)
            </p>
          </div>
        </div>

        {!isProdAdmin ? (
          <p className="mt-4 rounded-2xl bg-surface-subtle p-4 text-xs text-ink-muted">
            برای مشاهده و مدیریت نقش کاربران واقعی، با حساب مدیر ارشد احراز هویت‌شده وارد شوید.
          </p>
        ) : liveUsers.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface-subtle p-4 text-xs text-ink-muted">
            هنوز کاربری در لیست زنده بارگذاری نشده است.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] text-right text-xs">
              <thead className="border-b border-border-hairline text-ink-muted">
                <tr>
                  <th className="py-2 font-semibold">نام کاربر</th>
                  <th className="py-2 font-semibold">شناسه (UID)</th>
                  <th className="py-2 font-semibold">نقش فعلی</th>
                  <th className="py-2 font-semibold">تغییر نقش</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {liveUsers.map((userRow) => (
                  <tr key={userRow.uid}>
                    <td className="py-2.5 font-semibold text-ink-primary">{userRow.displayName}</td>
                    <td className="ltr-inline py-2.5 text-right font-mono text-[11px] text-ink-muted">
                      {userRow.uid.slice(0, 12)}…
                    </td>
                    <td className="py-2.5 text-ink-secondary">{userRow.role}</td>
                    <td className="py-2.5">
                      <select
                        value={userRow.role}
                        onChange={(e) => void handleRoleUpdate(userRow.uid, e.target.value as UserRole)}
                        className="rounded-lg border border-border-hairline bg-surface-subtle px-2.5 py-1.5 text-xs font-medium"
                      >
                        <option value="employee">کارمند (employee)</option>
                        <option value="content_manager">مدیر محتوا (content_manager)</option>
                        <option value="admin">مدیر ارشد (admin)</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Readiness Checklist */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-success-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">وضعیت آمادگی تولید (Production Checklist)</h3>
        </div>
        <ul className="mt-4 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
          <li className="rounded-2xl bg-success-50 p-3 text-success-700">
            <strong>آماده و مستقر:</strong> قوانین سخت‌گیرانه Firestore Rules با پیش‌فرض Deny و بدون خطای ESLint
          </li>
          <li className="rounded-2xl bg-success-50 p-3 text-success-700">
            <strong>آماده در کد:</strong> جداسازی کامل حالت نمایشی (Demo) و عملیاتی (Production) و جداسازی PII
          </li>
          <li className="rounded-2xl bg-amber-warm-50 p-3 text-amber-warm-700">
            <strong>نیازمند اقدام در کنسول:</strong> فعال‌سازی ایمیل/رمز عبور در Firebase Auth و استقرار Storage Rules
          </li>
          <li className="rounded-2xl bg-amber-warm-50 p-3 text-amber-warm-700">
            <strong>نیازمند پلن Blaze:</strong> استقرار پوشه <span className="ltr-inline font-mono">functions/</span> برای امتیازدهی و پاداش کاملاً سمت سرور
          </li>
        </ul>
      </section>
    </div>
  );
}
