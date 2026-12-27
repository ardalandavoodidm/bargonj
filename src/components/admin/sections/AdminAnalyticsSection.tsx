import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  Download,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
  Users,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { ApiClientError } from '../../../services/api/apiClient';
import {
  socialAnalyticsClient,
  type AnalyticsDashboardDto,
  type AnalyticsEmployeeRowDto,
  type WeakTopicRowDto,
} from '../../../services/api/socialAnalyticsClient';

/**
 * Phase 5 Enterprise Analytics & Scheduled Operations Panel.
 * Displays real PostgreSQL KPIs, weak product topics, paginated employee learning reports,
 * RBAC-scoped CSV/Excel export, and manual BullMQ maintenance trigger.
 */
export function AdminAnalyticsSection() {
  const { isApiAuthMode } = useAuth();
  const [dashboard, setDashboard] = useState<AnalyticsDashboardDto | null>(null);
  const [employees, setEmployees] = useState<AnalyticsEmployeeRowDto[]>([]);
  const [weakTopics, setWeakTopics] = useState<WeakTopicRowDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [department, setDepartment] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!isApiAuthMode) return;
    setBusy(true);
    setError(null);
    try {
      const filters = {
        department: department.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: search.trim() || undefined,
      };
      const [dashRes, empRes, weakRes] = await Promise.all([
        socialAnalyticsClient.getDashboard(filters),
        socialAnalyticsClient.getEmployees({ ...filters, page, pageSize: 10 }),
        socialAnalyticsClient.getWeakTopics(filters),
      ]);
      setDashboard(dashRes.data);
      setEmployees(empRes.data.items);
      setTotalPages(Math.max(1, empRes.data.pagination.totalPages));
      setWeakTopics(Array.isArray(weakRes.data) ? weakRes.data : []);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'دریافت گزارش تحلیلی ناموفق بود.',
      );
    } finally {
      setBusy(false);
    }
  }, [isApiAuthMode, department, dateFrom, dateTo, search, page]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await socialAnalyticsClient.downloadAnalyticsExport(format, {
        department: department.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: search.trim() || undefined,
      });
      setNotice(`فایل گزارش تحلیلی با فرمت ${format.toUpperCase()} آماده و دانلود شد.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در خروجی گرفتن از گزارش.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunScheduler = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await socialAnalyticsClient.triggerMaintenanceCycle();
      setNotice(
        `چرخه زمان‌بند اجرا شد: ${res.data.expiredDuelsCount} دوئل منقضی، ${res.data.leaguesSettledCount} لیگ تسویه، ${res.data.reviewRemindersSent} یادآوری مرور ارسال شد.`,
      );
      await loadAnalytics();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'اجرای دستی کارهای زمان‌بندی‌شده ناموفق بود.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (!isApiAuthMode) {
    return (
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-ink-primary">
              تحلیل یادگیری، رقابت‌ها و گزارش‌های سازمانی (فاز ۵)
            </h3>
            <p className="mt-1 text-xs leading-6 text-ink-muted">
              این بخش در محیط استقرار واقعی به بک‌اند NestJS و PostgreSQL متصل می‌شود و آمار واقعی
              کارکنان، نقاط ضعف محصولی، گردش سولی‌کوین، خروجی CSV/Excel و اجرای زمان‌بندها را نمایش
              می‌دهد. در حالت پیش‌نمایش آفلاین داده ساختگی نمایش داده نمی‌شود.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-ink-primary">
              داشبورد تحلیلی یادگیری و گزارش‌های سازمانی
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              آمار واقعی کارکنان با تفکیک مشاهده از تسلط، نقاط ضعف محصولی و خروجی امن اکسل/CSV
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRunScheduler()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-hairline bg-surface-subtle px-3 py-2 text-xs font-bold text-ink-primary hover:bg-border-hairline disabled:opacity-60"
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            اجرای زمان‌بند
          </button>
          <button
            type="button"
            onClick={() => void handleExport('csv')}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-hairline bg-surface px-3 py-2 text-xs font-bold text-ink-primary hover:bg-surface-subtle disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => void handleExport('xlsx')}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-crimson-600 px-3 py-2 text-xs font-bold text-white hover:bg-crimson-700 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={busy}
            aria-label="بروزرسانی گزارش تحلیلی"
            className="inline-flex items-center justify-center rounded-xl border border-border-hairline bg-surface p-2 text-ink-secondary hover:bg-surface-subtle disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder="جستجوی نام یا کد پرسنلی..."
          className="rounded-xl border border-border-hairline bg-surface px-3 py-2 text-xs text-ink-primary outline-none focus:border-crimson-500"
        />
        <input
          type="text"
          value={department}
          onChange={(e) => {
            setPage(1);
            setDepartment(e.target.value);
          }}
          placeholder="فیلتر دپارتمان..."
          className="rounded-xl border border-border-hairline bg-surface px-3 py-2 text-xs text-ink-primary outline-none focus:border-crimson-500"
        />
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="از تاریخ"
          className="rounded-xl border border-border-hairline bg-surface px-3 py-2 text-xs text-ink-primary outline-none focus:border-crimson-500"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="تا تاریخ"
          className="rounded-xl border border-border-hairline bg-surface px-3 py-2 text-xs text-ink-primary outline-none focus:border-crimson-500"
        />
      </div>

      {error ? (
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-crimson-50 px-3.5 py-2.5 text-xs font-semibold text-crimson-700">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div className="mt-4 rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
          {notice}
        </div>
      ) : null}

      {/* KPI Cards */}
      {dashboard ? (
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-border-hairline bg-surface-subtle p-3">
            <div className="text-[11px] font-semibold text-ink-muted">نرخ مشارکت</div>
            <div className="mt-1 text-lg font-extrabold text-ink-primary">
              {dashboard.kpis.participationRatePercent}%
            </div>
          </div>
          <div className="rounded-2xl border border-border-hairline bg-surface-subtle p-3">
            <div className="text-[11px] font-semibold text-ink-muted">نرخ تسلط واقعی</div>
            <div className="mt-1 text-lg font-extrabold text-emerald-700">
              {dashboard.kpis.masteryRatePercent}%
            </div>
          </div>
          <div className="rounded-2xl border border-border-hairline bg-surface-subtle p-3">
            <div className="text-[11px] font-semibold text-ink-muted">قبولی آزمون</div>
            <div className="mt-1 text-lg font-extrabold text-ink-primary">
              {dashboard.kpis.quizPassRatePercent}%
            </div>
          </div>
          <div className="rounded-2xl border border-border-hairline bg-surface-subtle p-3">
            <div className="text-[11px] font-semibold text-ink-muted">دقت میانگین</div>
            <div className="mt-1 text-lg font-extrabold text-sky-700">
              {dashboard.kpis.averageAccuracyPercent}%
            </div>
          </div>
          <div className="rounded-2xl border border-border-hairline bg-surface-subtle p-3">
            <div className="text-[11px] font-semibold text-ink-muted">موضوعات ضعیف</div>
            <div className="mt-1 text-lg font-extrabold text-amber-700">
              {dashboard.kpis.weakTopicsCount}
            </div>
          </div>
          <div className="rounded-2xl border border-border-hairline bg-surface-subtle p-3">
            <div className="text-[11px] font-semibold text-ink-muted">گردش خالص سکه</div>
            <div className="mt-1 text-lg font-extrabold text-ink-primary">
              {dashboard.kpis.netCoinCirculation}
            </div>
          </div>
        </div>
      ) : null}

      {/* Weak Topics */}
      {weakTopics.length > 0 ? (
        <div className="mt-5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-ink-primary">
            <TrendingDown className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span>محصولات نیازمند تقویت (دقت زیر ۷۰٪)</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {weakTopics.slice(0, 6).map((topic) => (
              <div
                key={topic.productId}
                className="flex items-center justify-between rounded-2xl border border-border-hairline bg-surface-subtle px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-ink-primary">{topic.nameFa}</div>
                  <div className="text-[11px] text-ink-muted">
                    {topic.weakLearnersCount} کارمند · {topic.totalAttempts} پاسخ
                  </div>
                </div>
                <span className="shrink-0 font-extrabold text-amber-700">
                  {topic.avgAccuracyPercent}%
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Paginated Employee Table */}
      <div className="mt-5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-ink-primary">
          <Users className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          <span>گزارش یادگیری کارکنان</span>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-border-hairline">
          <table className="w-full min-w-[680px] text-right text-xs">
            <thead className="bg-surface-subtle text-ink-muted">
              <tr>
                <th className="px-3 py-2.5 font-bold">کد پرسنلی</th>
                <th className="px-3 py-2.5 font-bold">نام</th>
                <th className="px-3 py-2.5 font-bold">دپارتمان</th>
                <th className="px-3 py-2.5 font-bold">سطح / XP</th>
                <th className="px-3 py-2.5 font-bold">دقت</th>
                <th className="px-3 py-2.5 font-bold">تسلط</th>
                <th className="px-3 py-2.5 font-bold">Streak</th>
                <th className="px-3 py-2.5 font-bold">سولی‌کوین</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline bg-surface">
              {employees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-ink-muted">
                    {busy ? 'در حال بارگذاری...' : 'رکوردی در این بازه یافت نشد.'}
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.userId} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2 font-mono text-[11px] text-ink-muted">
                      {emp.employeeCode || '—'}
                    </td>
                    <td className="px-3 py-2 font-bold text-ink-primary">{emp.displayName}</td>
                    <td className="px-3 py-2 text-ink-secondary">{emp.department}</td>
                    <td className="px-3 py-2 text-ink-primary">
                      L{emp.level} · {emp.totalXp}
                    </td>
                    <td className="px-3 py-2 font-bold text-sky-700">{emp.accuracyPercent}%</td>
                    <td className="px-3 py-2 text-emerald-700">{emp.masteredProductsCount}</td>
                    <td className="px-3 py-2 text-ink-primary">{emp.currentStreak}</td>
                    <td className="px-3 py-2 font-bold text-ink-primary">{emp.coinBalance}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
          <span>
            صفحه {page} از {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || busy}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-xl border border-border-hairline px-3 py-1.5 font-bold text-ink-primary disabled:opacity-40"
            >
              قبلی
            </button>
            <button
              type="button"
              disabled={page >= totalPages || busy}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-xl border border-border-hairline px-3 py-1.5 font-bold text-ink-primary disabled:opacity-40"
            >
              بعدی
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
