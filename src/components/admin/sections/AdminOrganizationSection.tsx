import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, GitBranch, MapPin, RefreshCw, ArrowRightLeft } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { ApiClientError, bargonjApiClient } from '../../../services/api/apiClient';

interface OrgEntity {
  id: string;
  code: string;
  nameFa: string;
  isActive?: boolean;
}

interface OrgTreeCompany extends OrgEntity {
  brands: OrgEntity[];
  regions: Array<OrgEntity & { branches: Array<OrgEntity & { units: OrgEntity[] }> }>;
  departments: Array<OrgEntity & { positions: Array<{ id: string; code: string; titleFa: string; levelRank: number }> }>;
}

interface TransferRecord {
  id: string;
  fromDepartment: string | null;
  toDepartment: string | null;
  reason: string | null;
  effectiveDate: string;
  user: { id: string; displayName: string; employeeCode: string | null };
}

/**
 * Multi-tenant Organizational Structure Manager backed by /api/v1/org/*.
 * Displays success only after the backend confirms persistence in PostgreSQL.
 */
export function AdminOrganizationSection() {
  const { user, isApiAuthMode } = useAuth();
  const [tree, setTree] = useState<OrgTreeCompany[]>([]);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [companyCode, setCompanyCode] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [brandCode, setBrandCode] = useState('');
  const [brandName, setBrandName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [selectedCompanyId, setSelectedCompanyId] = useState('');

  const loadData = useCallback(async () => {
    if (!isApiAuthMode) return;
    setLoading(true);
    setError(null);
    try {
      const [treeRes, transferRes] = await Promise.all([
        bargonjApiClient.get<OrgTreeCompany[]>('/org/tree'),
        bargonjApiClient.get<TransferRecord[]>('/org/transfers', {
          query: { page: 1, pageSize: 20 },
        }),
      ]);
      setTree(treeRes.data);
      setTransfers(transferRes.data);
      if (!selectedCompanyId && treeRes.data.length > 0) {
        setSelectedCompanyId(treeRes.data[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'دریافت ساختار سازمانی انجام نشد.');
    } finally {
      setLoading(false);
    }
  }, [isApiAuthMode, selectedCompanyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateCompany = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await bargonjApiClient.post('/org/companies', {
        code: companyCode.trim(),
        nameFa: companyName.trim(),
      });
      setCompanyCode('');
      setCompanyName('');
      setMessage('شرکت جدید در پایگاه داده ثبت شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'ثبت شرکت ناموفق بود.');
    }
  };

  const handleCreateBrand = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId) return;
    setError(null);
    setMessage(null);
    try {
      await bargonjApiClient.post('/org/brands', {
        companyId: selectedCompanyId,
        code: brandCode.trim(),
        nameFa: brandName.trim(),
      });
      setBrandCode('');
      setBrandName('');
      setMessage('برند جدید در شرکت انتخاب‌شده ثبت شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'ثبت برند ناموفق بود.');
    }
  };

  const handleCreateDepartment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId) return;
    setError(null);
    setMessage(null);
    try {
      await bargonjApiClient.post('/org/departments', {
        companyId: selectedCompanyId,
        code: deptCode.trim(),
        nameFa: deptName.trim(),
      });
      setDeptCode('');
      setDeptName('');
      setMessage('دپارتمان جدید با موفقیت در سرور ثبت شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'ثبت دپارتمان ناموفق بود.');
    }
  };

  if (!isApiAuthMode) {
    return (
      <section className="rounded-3xl border border-border-hairline bg-surface p-6 text-sm text-ink-secondary shadow-[var(--shadow-card)]">
        مدیریت ساختار سازمانی چندشرکتی (شرکت‌ها، برندها، مناطق، شعب، دپارتمان‌ها، واحدها، سمت‌ها و تاریخچه جابه‌جایی کارکنان) در حالت متصل به سرور عملیاتی (`VITE_DATA_SOURCE=api`) فعال است.
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-2xl border border-crimson-200 bg-crimson-50 p-3.5 text-xs font-semibold text-crimson-700">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="rounded-2xl border border-success-200 bg-success-50 p-3.5 text-xs font-semibold text-success-700">
          {message}
        </div>
      ) : null}

      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink-primary">
              ساختار سازمانی و جداسازی شرکت‌ها (Multi-Tenant)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-surface-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>بروزرسانی</span>
          </button>
        </div>

        {user?.role === 'super_admin' ? (
          <form onSubmit={handleCreateCompany} className="mt-4 grid gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              required
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              placeholder="کد شرکت (مثلاً SOLICO)"
              className="min-h-[38px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
            />
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="نام شرکت (فارسی)"
              className="min-h-[38px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
            />
            <button
              type="submit"
              className="min-h-[38px] rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700"
            >
              ثبت شرکت جدید
            </button>
          </form>
        ) : null}

        {tree.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <form onSubmit={handleCreateBrand} className="rounded-2xl bg-surface-subtle p-3.5 space-y-2">
              <div className="text-xs font-bold text-ink-primary">افزودن برند به شرکت انتخابی</div>
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="min-h-[36px] w-full rounded-lg border border-border-hairline bg-surface px-2.5 text-xs"
              >
                {tree.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameFa} ({c.code})</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input value={brandCode} onChange={(e) => setBrandCode(e.target.value)} required placeholder="کد برند" className="min-h-[36px] w-1/3 rounded-lg border border-border-hairline bg-surface px-2.5 text-xs" />
                <input value={brandName} onChange={(e) => setBrandName(e.target.value)} required placeholder="نام برند" className="min-h-[36px] flex-1 rounded-lg border border-border-hairline bg-surface px-2.5 text-xs" />
              </div>
              <button type="submit" className="min-h-[36px] rounded-lg bg-ink-primary px-3 text-xs font-bold text-white">ثبت برند</button>
            </form>

            <form onSubmit={handleCreateDepartment} className="rounded-2xl bg-surface-subtle p-3.5 space-y-2">
              <div className="text-xs font-bold text-ink-primary">افزودن دپارتمان</div>
              <div className="flex gap-2">
                <input value={deptCode} onChange={(e) => setDeptCode(e.target.value)} required placeholder="کد دپارتمان" className="min-h-[36px] w-1/3 rounded-lg border border-border-hairline bg-surface px-2.5 text-xs" />
                <input value={deptName} onChange={(e) => setDeptName(e.target.value)} required placeholder="نام دپارتمان" className="min-h-[36px] flex-1 rounded-lg border border-border-hairline bg-surface px-2.5 text-xs" />
              </div>
              <button type="submit" className="min-h-[36px] rounded-lg bg-ink-primary px-3 text-xs font-bold text-white">ثبت دپارتمان</button>
            </form>
          </div>
        ) : null}

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {tree.map((company) => (
            <div key={company.id} className="rounded-2xl border border-border-hairline p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-ink-primary">{company.nameFa}</span>
                <span className="font-mono text-[11px] text-ink-muted">{company.code}</span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle px-2 py-1 text-ink-secondary">
                  <GitBranch className="h-3 w-3" /> {company.brands.length} برند
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle px-2 py-1 text-ink-secondary">
                  <MapPin className="h-3 w-3" /> {company.regions.length} منطقه
                </span>
                <span className="rounded-lg bg-surface-subtle px-2 py-1 text-ink-secondary">
                  {company.departments.length} دپارتمان
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-4.5 w-4.5 text-ink-secondary" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">تاریخچه جابه‌جایی کارکنان</h3>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[540px] text-right text-xs">
            <thead>
              <tr className="border-b border-border-hairline text-ink-muted">
                <th className="py-2 font-semibold">کارمند</th>
                <th className="py-2 font-semibold">از دپارتمان</th>
                <th className="py-2 font-semibold">به دپارتمان</th>
                <th className="py-2 font-semibold">دلیل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {transfers.map((tr) => (
                <tr key={tr.id}>
                  <td className="py-2 font-semibold text-ink-primary">{tr.user.displayName}</td>
                  <td className="py-2 text-ink-secondary">{tr.fromDepartment ?? '—'}</td>
                  <td className="py-2 text-ink-primary">{tr.toDepartment ?? '—'}</td>
                  <td className="py-2 text-ink-muted">{tr.reason ?? '—'}</td>
                </tr>
              ))}
              {transfers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-ink-muted">
                    هنوز جابه‌جایی سازمانی ثبت نشده است.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
