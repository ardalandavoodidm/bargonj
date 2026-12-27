import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  CreditCard,
  Globe,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { ApiClientError, bargonjApiClient } from '../../../services/api/apiClient';
import { formatNumber } from '../../../utils/formatters';
import type { NumeralLocale } from '../../../types/domain';
import {
  EmptyState,
  ErrorState,
  PermissionDeniedState,
  TableSkeleton,
} from '../../ui/StatePrimitives';

interface CompanyRecord {
  id: string;
  code: string;
  nameFa: string;
  isActive?: boolean;
  createdAt?: string;
}

interface SystemSettingRecord {
  id: string;
  companyId: string | null;
  scopeKey: string;
  key: string;
  value: unknown;
  description: string | null;
  updatedAt?: string;
}

interface AdminPlatformConsoleSectionProps {
  appDataMode: 'demo' | 'production';
  numeralLocale: NumeralLocale;
}

function formatSettingValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return 'مقدار پیچیده';
  }
}

/**
 * Platform Owner Console separating global platform settings from tenant (organization) records.
 * Reads live data from /api/v1/org/companies and /api/v1/settings when connected to the backend.
 * Displays an honest pending notice for SaaS billing/subscriptions/invoices (zero fake revenue data).
 */
export function AdminPlatformConsoleSection({
  appDataMode,
  numeralLocale,
}: AdminPlatformConsoleSectionProps) {
  const { user, isApiAuthMode } = useAuth();
  const [scopeTab, setScopeTab] = useState<'tenants' | 'global_settings' | 'billing'>('tenants');
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettingRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isSuperAdmin = user?.role === 'super_admin';
  const isLiveConnected = appDataMode === 'production' && isApiAuthMode;

  const loadConsoleData = useCallback(async () => {
    if (!isLiveConnected) return;
    setLoading(true);
    setError(null);
    try {
      const [companiesRes, settingsRes] = await Promise.all([
        bargonjApiClient.get<CompanyRecord[]>('/org/companies'),
        bargonjApiClient.get<SystemSettingRecord[]>('/settings'),
      ]);
      setCompanies(Array.isArray(companiesRes.data) ? companiesRes.data : []);
      setSettings(Array.isArray(settingsRes.data) ? settingsRes.data : []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'دریافت اطلاعات کنسول پلتفرم از سرور انجام نشد.'
      );
    } finally {
      setLoading(false);
    }
  }, [isLiveConnected]);

  useEffect(() => {
    void loadConsoleData();
  }, [loadConsoleData]);

  const handleUpsertSetting = async (event: FormEvent) => {
    event.preventDefault();
    setSaveMessage(null);
    setSaveError(null);
    const trimmedKey = newKey.trim();
    if (!trimmedKey) {
      setSaveError('کلید تنظیم نمی‌تواند خالی باشد.');
      return;
    }

    let parsedValue: unknown = newValue.trim();
    if (newValue.trim() === 'true') parsedValue = true;
    else if (newValue.trim() === 'false') parsedValue = false;
    else if (newValue.trim() !== '' && !Number.isNaN(Number(newValue.trim()))) {
      parsedValue = Number(newValue.trim());
    }

    setSaving(true);
    try {
      await bargonjApiClient.put(`/settings/${encodeURIComponent(trimmedKey)}`, {
        value: parsedValue,
        description: newDescription.trim() || undefined,
      });
      setNewKey('');
      setNewValue('');
      setNewDescription('');
      setSaveMessage(`تنظیم «${trimmedKey}» در پایگاه داده ذخیره شد.`);
      await loadConsoleData();
    } catch (err) {
      setSaveError(
        err instanceof ApiClientError ? err.message : 'ذخیره تنظیم جدید ناموفق بود.'
      );
    } finally {
      setSaving(false);
    }
  };

  const globalSettings = settings.filter((item) => item.companyId === null);
  const tenantSettings = settings.filter((item) => item.companyId !== null);

  return (
    <section
      aria-label="کنسول مالک پلتفرم"
      className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-border-hairline pb-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-[11px] font-bold text-ink-muted">جداسازی سطح پلتفرم و سازمان</p>
          <h3 className="mt-0.5 text-base font-extrabold text-ink-primary">
            کنسول مالک پلتفرم (Multi-Tenant)
          </h3>
          <p className="mt-1 text-xs leading-6 text-ink-secondary">
            تنظیمات سراسری پلتفرم از تنظیمات هر سازمان (Tenant) به‌صورت مستقل مدیریت می‌شوند.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLiveConnected ? (
            <button
              type="button"
              onClick={() => void loadConsoleData()}
              disabled={loading}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border-hairline bg-surface-subtle px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-[#ECE7DF] disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>به‌روزرسانی</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Scope Tabs */}
      <div
        role="tablist"
        aria-label="بخش‌های کنسول پلتفرم"
        className="mt-4 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
      >
        {(
          [
            { id: 'tenants', label: 'سازمان‌ها (Tenantها)', icon: Building2 },
            { id: 'global_settings', label: 'تنظیمات سراسری و سازمانی', icon: SlidersHorizontal },
            { id: 'billing', label: 'اشتراک و صورت‌حساب SaaS', icon: CreditCard },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = scopeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setScopeTab(tab.id)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-ink-primary text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF] hover:text-ink-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {scopeTab === 'billing' ? (
          <EmptyState
            icon={<CreditCard className="h-5 w-5" aria-hidden="true" />}
            title="ماژول اشتراک، صورت‌حساب و درگاه پرداخت هنوز فعال نشده است"
            description="برای حفظ شفافیت مالی، هیچ عدد درآمد، MRR، پلن قیمت‌گذاری یا صورت‌حساب ساختگی نمایش داده نمی‌شود. پس از راه‌اندازی سرویس مدیریت اشتراک در بک‌اند، وضعیت واقعی قراردادها و صورت‌حساب هر سازمان در این بخش نمایش داده خواهد شد."
          />
        ) : !isLiveConnected ? (
          <EmptyState
            icon={<Globe className="h-5 w-5" aria-hidden="true" />}
            title="اتصال به سرور عملیاتی برای نمایش اطلاعات Tenantها لازم است"
            description="در محیط نمایشی (Demo) هیچ داده ساختگی از سازمان‌ها یا تنظیمات سراسری تولید نمی‌شود. پس از اتصال به API عملیاتی PostgreSQL، فهرست واقعی سازمان‌ها و تنظیمات از سرور خوانده می‌شود."
          />
        ) : loading ? (
          <TableSkeleton rows={4} columns={4} label="در حال بارگذاری اطلاعات پلتفرم" />
        ) : error ? (
          <ErrorState description={error} onRetry={() => void loadConsoleData()} compact />
        ) : scopeTab === 'tenants' ? (
          companies.length === 0 ? (
            <EmptyState
              compact
              icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
              title="هنوز سازمانی ثبت نشده است"
              description="از بخش ساختار سازمانی در همین صفحه می‌توانید اولین شرکت یا سازمان را ثبت کنید."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border-hairline">
              <table className="w-full min-w-[540px] border-collapse text-right text-xs">
                <thead className="bg-surface-subtle text-ink-muted">
                  <tr className="border-b border-border-hairline">
                    <th className="px-4 py-3 font-bold">نام سازمان</th>
                    <th className="px-4 py-3 font-bold">کد سیستمی</th>
                    <th className="px-4 py-3 font-bold">وضعیت</th>
                    <th className="px-4 py-3 font-bold">تعداد تنظیم اختصاصی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline bg-surface">
                  {companies.map((company) => {
                    const count = tenantSettings.filter((s) => s.companyId === company.id).length;
                    return (
                      <tr key={company.id} className="hover:bg-surface-subtle/60">
                        <td className="px-4 py-3 font-semibold text-ink-primary">
                          {company.nameFa}
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">
                          <span className="ltr-inline font-mono">{company.code}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                              company.isActive === false
                                ? 'bg-surface-subtle text-ink-muted'
                                : 'bg-success-50 text-success-700'
                            }`}
                          >
                            {company.isActive === false ? 'غیرفعال' : 'فعال'}
                          </span>
                        </td>
                        <td className="tabular-nums px-4 py-3 font-semibold text-ink-secondary">
                          {formatNumber(count, numeralLocale)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="space-y-5">
            {!isSuperAdmin ? (
              <div className="rounded-2xl border border-info-100 bg-info-50 p-3.5 text-xs text-info-700">
                شما با نقش مدیر سازمان متصل هستید؛ تنظیمات سراسری پلتفرم صرفاً خواندنی هستند و تغییرات شما در سطح سازمان خودتان ذخیره می‌شوند.
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-border-hairline p-4">
                <h4 className="text-xs font-extrabold text-ink-primary">
                  تنظیمات سراسری پلتفرم ({formatNumber(globalSettings.length, numeralLocale)})
                </h4>
                {globalSettings.length === 0 ? (
                  <p className="mt-3 text-xs text-ink-muted">تنظیم سراسری ثبت نشده است.</p>
                ) : (
                  <dl className="mt-3 divide-y divide-border-hairline text-xs">
                    {globalSettings.map((setting) => (
                      <div key={setting.id} className="py-2.5">
                        <dt className="flex items-center justify-between gap-2 font-semibold text-ink-primary">
                          <span className="ltr-inline font-mono text-[11px]">{setting.key}</span>
                          <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                            {formatSettingValue(setting.value)}
                          </span>
                        </dt>
                        {setting.description ? (
                          <dd className="mt-1 text-[11px] text-ink-muted">{setting.description}</dd>
                        ) : null}
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <div className="rounded-2xl border border-border-hairline p-4">
                <h4 className="text-xs font-extrabold text-ink-primary">
                  تنظیمات اختصاصی سازمان‌ها ({formatNumber(tenantSettings.length, numeralLocale)})
                </h4>
                {tenantSettings.length === 0 ? (
                  <p className="mt-3 text-xs text-ink-muted">
                    تنظیم اختصاصی برای سازمان فعلی ثبت نشده است.
                  </p>
                ) : (
                  <dl className="mt-3 divide-y divide-border-hairline text-xs">
                    {tenantSettings.map((setting) => (
                      <div key={setting.id} className="py-2.5">
                        <dt className="flex items-center justify-between gap-2 font-semibold text-ink-primary">
                          <span className="ltr-inline font-mono text-[11px]">{setting.key}</span>
                          <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                            {formatSettingValue(setting.value)}
                          </span>
                        </dt>
                        {setting.description ? (
                          <dd className="mt-1 text-[11px] text-ink-muted">{setting.description}</dd>
                        ) : null}
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </div>

            {user?.role === 'super_admin' || user?.role === 'org_admin' ? (
              <form
                onSubmit={(e) => void handleUpsertSetting(e)}
                className="rounded-2xl border border-border-hairline bg-surface-subtle/60 p-4"
              >
                <h4 className="text-xs font-extrabold text-ink-primary">
                  ثبت یا به‌روزرسانی تنظیم ({isSuperAdmin ? 'سراسری یا سازمانی' : 'سطح سازمان'})
                </h4>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="platform-setting-key"
                      className="mb-1 block text-[11px] font-semibold text-ink-secondary"
                    >
                      کلید تنظیم (انگلیسی)
                    </label>
                    <input
                      id="platform-setting-key"
                      type="text"
                      value={newKey}
                      onChange={(e) => setNewKey(e.target.value)}
                      placeholder="session.timeoutMinutes"
                      dir="ltr"
                      className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="platform-setting-value"
                      className="mb-1 block text-[11px] font-semibold text-ink-secondary"
                    >
                      مقدار
                    </label>
                    <input
                      id="platform-setting-value"
                      type="text"
                      value={newValue}
                      onChange={(e) => setNewValue(e.target.value)}
                      placeholder="30"
                      dir="ltr"
                      className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="platform-setting-desc"
                      className="mb-1 block text-[11px] font-semibold text-ink-secondary"
                    >
                      توضیح کوتاه (اختیاری)
                    </label>
                    <input
                      id="platform-setting-desc"
                      type="text"
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      placeholder="حداکثر مدت نشست کاربر"
                      className="min-h-[40px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
                    />
                  </div>
                </div>
                {saveError ? (
                  <p role="alert" className="mt-2 text-xs font-medium text-danger-700">
                    {saveError}
                  </p>
                ) : null}
                {saveMessage ? (
                  <p role="status" className="mt-2 text-xs font-medium text-success-700">
                    {saveMessage}
                  </p>
                ) : null}
                <div className="mt-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[38px] items-center rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white transition-colors hover:bg-crimson-700 disabled:opacity-60"
                  >
                    {saving ? 'در حال ذخیره...' : 'ذخیره تنظیم'}
                  </button>
                </div>
              </form>
            ) : (
              <PermissionDeniedState
                title="ثبت تنظیم محدود است"
                description="ویرایش تنظیمات پلتفرم یا سازمان فقط برای مدیر ارشد سازمان یا مالک پلتفرم مجاز است."
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
