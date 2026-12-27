import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Edit3,
  Mail,
  RefreshCw,
  Search,
  ShieldBan,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  EMPLOYMENT_STATUS_LABELS,
  ENTERPRISE_ROLE_META,
  ENTERPRISE_ROLE_OPTIONS,
  canAssignRole,
  type EmploymentStatus,
  type EnterpriseRole,
} from '../../../config/rbac';
import { useAuth } from '../../../context/AuthContext';
import { API_V1_ROUTES } from '../../../contracts/api';
import { ApiClientError, bargonjApiClient } from '../../../services/api/apiClient';

interface ManagedEmployee {
  id: string;
  employeeCode: string | null;
  displayName: string;
  department: string;
  jobTitle: string | null;
  role: EnterpriseRole;
  employmentStatus: EmploymentStatus;
  isActive: boolean;
}

interface RegistrationRequestItem {
  id: string;
  email: string;
  employeeCode: string;
  displayName: string;
  phone: string | null;
  department: string;
  status: 'pending_review' | 'approved' | 'rejected';
  rejectionReason: string | null;
  createdAt: string;
}

interface EmployeeInviteItem {
  id: string;
  email: string;
  employeeCode: string;
  displayName: string;
  role: EnterpriseRole;
  department: string;
  expiresAt: string;
  acceptedAt: string | null;
  status: 'pending' | 'expired' | 'accepted';
}

interface ParsedCsvEmployee {
  employeeCode: string;
  displayName: string;
  email?: string;
  department?: string;
  jobTitle?: string;
  role?: EnterpriseRole;
}

function parseBulkEmployeeCsv(raw: string): ParsedCsvEmployee[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const startIdx = /employee|code|پرسنلی/i.test(lines[0]) ? 1 : 0;
  const rows: ParsedCsvEmployee[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = lines[i].split(/[,\t;]/).map((c) => c.trim().replace(/^"|"$/g, ''));
    const [employeeCode, displayName, email, department, jobTitle] = cols;
    if (!employeeCode || !displayName) continue;
    rows.push({
      employeeCode,
      displayName,
      email: email || undefined,
      department: department || 'general',
      jobTitle: jobTitle || undefined,
      role: 'employee',
    });
  }
  return rows;
}

/**
 * Real server-backed Employee, Registration Requests, Invites & RBAC Management Section.
 * All writes are strictly validated and audited by NestJS /api/v1/users/*.
 */
export function AdminEmployeesSection() {
  const { user, isApiAuthMode } = useAuth();
  const [employees, setEmployees] = useState<ManagedEmployee[]>([]);
  const [requests, setRequests] = useState<RegistrationRequestItem[]>([]);
  const [invites, setInvites] = useState<EmployeeInviteItem[]>([]);
  const [allowDirectReg, setAllowDirectReg] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EmploymentStatus>('all');
  const [editingEmp, setEditingEmp] = useState<ManagedEmployee | null>(null);
  const [editName, setEditName] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editTitle, setEditTitle] = useState('');

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<EnterpriseRole>('employee');
  const [inviteDept, setInviteDept] = useState('general');

  const [rejectReasonById, setRejectReasonById] = useState<Record<string, string>>({});
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);

  const parsedBulkRows = useMemo(() => parseBulkEmployeeCsv(csvText), [csvText]);

  const fetchAll = useCallback(async () => {
    if (!isApiAuthMode) return;
    setLoading(true);
    setError(null);
    const [empRes, reqRes, invRes, policyRes] = await Promise.allSettled([
      bargonjApiClient.get<ManagedEmployee[]>(API_V1_ROUTES.users.list, {
        query: { page: 1, pageSize: 100 },
      }),
      bargonjApiClient.get<RegistrationRequestItem[]>(API_V1_ROUTES.users.registrationRequests),
      bargonjApiClient.get<EmployeeInviteItem[]>(API_V1_ROUTES.users.invites),
      bargonjApiClient.get<{ allowDirectRegistration: boolean }>(
        API_V1_ROUTES.users.registrationSettings
      ),
    ]);

    if (empRes.status === 'fulfilled') setEmployees(empRes.value.data);
    else setError(empRes.reason instanceof ApiClientError ? empRes.reason.message : 'دریافت فهرست کارکنان انجام نشد.');

    if (reqRes.status === 'fulfilled') setRequests(Array.isArray(reqRes.value.data) ? reqRes.value.data : []);
    if (invRes.status === 'fulfilled') setInvites(Array.isArray(invRes.value.data) ? invRes.value.data : []);
    if (policyRes.status === 'fulfilled') {
      setAllowDirectReg(Boolean(policyRes.value.data?.allowDirectRegistration));
    }
    setLoading(false);
  }, [isApiAuthMode]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      if (statusFilter !== 'all' && emp.employmentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        emp.displayName.toLowerCase().includes(q) ||
        (emp.employeeCode ?? '').toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q)
      );
    });
  }, [employees, searchQuery, statusFilter]);

  const pendingRequestsCount = requests.filter((r) => r.status === 'pending_review').length;

  const handleToggleDirectReg = async () => {
    setError(null);
    setMessage(null);
    try {
      const next = !allowDirectReg;
      await bargonjApiClient.patch(API_V1_ROUTES.users.registrationSettings, {
        allowDirectRegistration: next,
      });
      setAllowDirectReg(next);
      setMessage(
        next
          ? 'ثبت درخواست عضویت مستقیم فعال شد (نیازمند تأیید مدیر).'
          : 'ثبت درخواست عضویت مستقیم غیرفعال شد.'
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'تغییر سیاست ثبت‌نام انجام نشد.');
    }
  };

  const handleReviewRequest = async (id: string, action: 'approve' | 'reject') => {
    setError(null);
    setMessage(null);
    try {
      const res = await bargonjApiClient.post<{
        emailDelivered?: boolean;
        inviteToken?: string;
      }>(API_V1_ROUTES.users.reviewRegistrationRequest(id), {
        action,
        reason: rejectReasonById[id]?.trim() || undefined,
        role: 'employee',
      });
      if (action === 'approve') {
        setMessage(
          res.data?.emailDelivered
            ? 'درخواست تأیید شد و دعوت‌نامه به ایمیل متقاضی ارسال گردید.'
            : `درخواست تأیید شد و دعوت‌نامه صادر گردید.${res.data?.inviteToken ? ' (ایمیل پیکربندی نشده؛ توکن صادرشده در بخش دعوت‌نامه‌ها مدیریت می‌شود.)' : ''}`
        );
      } else {
        setMessage('درخواست عضویت رد شد و دلیل آن در Audit Log ثبت گردید.');
      }
      await fetchAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'بررسی درخواست انجام نشد.');
    }
  };

  const handleRevokeInvite = async (id: string) => {
    setError(null);
    setMessage(null);
    try {
      await bargonjApiClient.delete(API_V1_ROUTES.users.inviteById(id));
      setMessage('دعوت‌نامه با موفقیت لغو شد.');
      await fetchAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'لغو دعوت‌نامه ناموفق بود.');
    }
  };

  const handleRoleChange = async (employeeId: string, nextRole: EnterpriseRole) => {
    setError(null);
    setMessage(null);
    try {
      await bargonjApiClient.patch(API_V1_ROUTES.users.updateRole(employeeId), { role: nextRole });
      setMessage('نقش کاربر با موفقیت به‌روزرسانی و در Audit Log ثبت شد.');
      await fetchAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'تغییر نقش ناموفق بود.');
    }
  };

  const handleStatusChange = async (employeeId: string, nextStatus: EmploymentStatus) => {
    setError(null);
    setMessage(null);
    try {
      await bargonjApiClient.patch(API_V1_ROUTES.users.updateStatus(employeeId), {
        employmentStatus: nextStatus,
      });
      setMessage(
        nextStatus === 'active'
          ? 'حساب کاربر مجدداً فعال شد.'
          : 'وضعیت همکاری به‌روزرسانی شد و نشست‌های فعال کاربر لغو گردید.'
      );
      await fetchAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'تغییر وضعیت همکاری ناموفق بود.');
    }
  };

  const startEditEmployee = (emp: ManagedEmployee) => {
    setEditingEmp(emp);
    setEditName(emp.displayName);
    setEditDept(emp.department);
    setEditTitle(emp.jobTitle ?? '');
  };

  const handleSaveEmployeeEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    setError(null);
    setMessage(null);
    try {
      await bargonjApiClient.patch(API_V1_ROUTES.users.byId(editingEmp.id), {
        displayName: editName.trim(),
        department: editDept.trim() || 'general',
        jobTitle: editTitle.trim() || undefined,
      });
      setEditingEmp(null);
      setMessage('مشخصات کارمند ذخیره و در Audit Log ثبت شد.');
      await fetchAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'ذخیره تغییرات کاربر ناموفق بود.');
    }
  };

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const res = await bargonjApiClient.post<{ invite: { employeeCode: string } }>(
        API_V1_ROUTES.users.invites,
        {
          email: inviteEmail.trim(),
          employeeCode: inviteCode.trim(),
          displayName: inviteName.trim(),
          role: inviteRole,
          department: inviteDept.trim() || 'general',
        }
      );
      setMessage(`دعوت‌نامه برای کد پرسنلی ${res.data.invite.employeeCode} صادر شد.`);
      setInviteEmail('');
      setInviteCode('');
      setInviteName('');
      await fetchAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'صدور دعوت‌نامه ناموفق بود.');
    }
  };

  const handleBulkImportSubmit = async () => {
    if (parsedBulkRows.length === 0) return;
    setImporting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await bargonjApiClient.post<{
        created: number;
        skipped: number;
        failed: number;
        errors: string[];
      }>(API_V1_ROUTES.users.bulkImport, {
        employees: parsedBulkRows.slice(0, 200),
      });
      setMessage(
        `ورود گروهی انجام شد: ${res.data.created} ایجادشده، ${res.data.skipped} تکراری/ردشده، ${res.data.failed} خطا.`
      );
      if (res.data.errors?.length) {
        setError(res.data.errors.slice(0, 3).join(' | '));
      }
      setCsvText('');
      await fetchAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'ورود گروهی کارکنان ناموفق بود.');
    } finally {
      setImporting(false);
    }
  };

  if (!isApiAuthMode) {
    return (
      <section className="rounded-3xl border border-border-hairline bg-surface p-6 text-sm text-ink-secondary shadow-[var(--shadow-card)]">
        مدیریت واقعی کارکنان، بررسی درخواست‌های عضویت، دعوت‌نامه‌ها و ورود گروهی فقط در حالت متصل به سرور عملیاتی (`VITE_DATA_SOURCE=api`) فعال است تا هیچ داده نمایشی جایگزین هویت واقعی نشود.
      </section>
    );
  }

  const actorRole: EnterpriseRole = user?.role ?? 'employee';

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

      {/* Direct Registration Policy Toggle */}
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-bold text-ink-primary">سیاست ثبت درخواست عضویت مستقیم</h3>
          <p className="mt-1 text-xs leading-6 text-ink-secondary">
            {allowDirectReg
              ? 'کارکنان می‌توانند فرم درخواست عضویت را ثبت کنند؛ ورود فقط پس از تأیید مدیر فعال می‌شود.'
              : 'ثبت درخواست مستقیم غیرفعال است؛ حساب‌ها فقط از طریق دعوت‌نامه یا ورود گروهی ساخته می‌شوند.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleToggleDirectReg()}
          className={`min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-bold transition-colors ${
            allowDirectReg
              ? 'bg-success-600 text-white hover:bg-success-700'
              : 'bg-surface-subtle text-ink-primary hover:bg-[#ECE7DF]'
          }`}
        >
          {allowDirectReg ? 'فعال (برای غیرفعال‌سازی بزنید)' : 'غیرفعال (برای فعال‌سازی بزنید)'}
        </button>
      </section>

      {/* Pending Registration Requests Queue */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink-primary">
              صف درخواست‌های عضویت ({pendingRequestsCount} در انتظار بررسی)
            </h3>
          </div>
        </div>
        {requests.length === 0 ? (
          <p className="mt-4 text-xs text-ink-muted">در حال حاضر هیچ درخواست عضویتی ثبت نشده است.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-border-hairline bg-surface-subtle/50 p-4 lg:flex-row lg:items-center"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink-primary">{req.displayName}</span>
                    <span className="font-mono text-[11px] text-ink-muted">{req.employeeCode}</span>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        req.status === 'pending_review'
                          ? 'bg-amber-warm-50 text-amber-warm-700'
                          : req.status === 'approved'
                            ? 'bg-success-50 text-success-700'
                            : 'bg-crimson-50 text-crimson-700'
                      }`}
                    >
                      {req.status === 'pending_review'
                        ? 'در انتظار بررسی'
                        : req.status === 'approved'
                          ? 'تأییدشده'
                          : 'ردشده'}
                    </span>
                  </div>
                  <p className="text-ink-secondary">
                    <span dir="ltr">{req.email}</span> · دپارتمان: {req.department}
                    {req.rejectionReason ? ` · دلیل رد: ${req.rejectionReason}` : ''}
                  </p>
                </div>
                {req.status === 'pending_review' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={rejectReasonById[req.id] ?? ''}
                      onChange={(e) =>
                        setRejectReasonById((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="دلیل رد (اختیاری)"
                      className="min-h-[36px] rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
                    />
                    <button
                      type="button"
                      onClick={() => void handleReviewRequest(req.id, 'approve')}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-success-600 px-3 text-xs font-bold text-white hover:bg-success-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>تأیید و صدور دعوت</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewRequest(req.id, 'reject')}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-crimson-50 px-3 text-xs font-bold text-crimson-700 hover:bg-crimson-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>رد درخواست</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Invite New Employee */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">دعوت کارمند جدید (سازمانی)</h3>
        </div>
        <form onSubmit={handleInviteSubmit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            required
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="نام و نام خانوادگی"
            className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
          />
          <input
            type="text"
            required
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            placeholder="کد پرسنلی یکتا"
            className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
          />
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="ایمیل سازمانی"
            className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as EnterpriseRole)}
            className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs font-semibold text-ink-primary"
          >
            {ENTERPRISE_ROLE_OPTIONS.filter((r) => canAssignRole(actorRole, r.id)).map((r) => (
              <option key={r.id} value={r.id}>
                {r.shortLabelFa}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="min-h-[40px] rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white transition-colors hover:bg-crimson-700"
          >
            صدور دعوت‌نامه
          </button>
          <input
            type="text"
            value={inviteDept}
            onChange={(e) => setInviteDept(e.target.value)}
            placeholder="کد دپارتمان (مثلاً sales)"
            className="min-h-[38px] rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary sm:col-span-2 lg:col-span-2"
          />
        </form>

        {/* Active & Expired Invites */}
        {invites.length > 0 ? (
          <div className="mt-5 border-t border-border-hairline pt-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink-secondary">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>دعوت‌نامه‌های صادرشده ({invites.length})</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-right text-xs">
                <thead>
                  <tr className="border-b border-border-hairline text-ink-muted">
                    <th className="py-2 font-semibold">کد</th>
                    <th className="py-2 font-semibold">نام</th>
                    <th className="py-2 font-semibold">ایمیل</th>
                    <th className="py-2 font-semibold">وضعیت</th>
                    <th className="py-2 font-semibold">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {invites.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2 font-mono text-[11px]">{inv.employeeCode}</td>
                      <td className="py-2 font-semibold text-ink-primary">{inv.displayName}</td>
                      <td className="py-2 text-ink-secondary" dir="ltr">
                        {inv.email}
                      </td>
                      <td className="py-2">
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                            inv.status === 'accepted'
                              ? 'bg-success-50 text-success-700'
                              : inv.status === 'expired'
                                ? 'bg-crimson-50 text-crimson-700'
                                : 'bg-amber-warm-50 text-amber-warm-700'
                          }`}
                        >
                          {inv.status === 'accepted'
                            ? 'فعال‌شده'
                            : inv.status === 'expired'
                              ? 'منقضی‌شده'
                              : 'در انتظار'}
                        </span>
                      </td>
                      <td className="py-2">
                        {inv.status !== 'accepted' ? (
                          <button
                            type="button"
                            onClick={() => void handleRevokeInvite(inv.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-crimson-50 px-2.5 py-1 text-[11px] font-bold text-crimson-700 hover:bg-crimson-100"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>لغو</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-ink-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>

      {/* Bulk CSV Import */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-2">
          <Upload className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">ورود گروهی کارکنان (CSV / TSV)</h3>
        </div>
        <p className="mt-1 text-xs text-ink-secondary">
          هر خط را با قالب <span className="font-mono" dir="ltr">employeeCode,displayName,email,department,jobTitle</span> وارد کنید (حداکثر ۲۰۰ نفر در هر دسته).
        </p>
        <textarea
          rows={4}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          dir="ltr"
          placeholder="EMP-2001,Ali Rezaei,ali@company.com,sales,Sales Expert"
          className="mt-3 w-full rounded-2xl border border-border-hairline bg-surface p-3 text-left font-mono text-xs text-ink-primary focus:border-crimson-600 focus:outline-none"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-ink-muted">
            ردیف‌های معتبر شناسایی‌شده: <strong>{parsedBulkRows.length}</strong>
          </span>
          <button
            type="button"
            disabled={parsedBulkRows.length === 0 || importing}
            onClick={() => void handleBulkImportSubmit()}
            className="min-h-[38px] rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700 disabled:opacity-50"
          >
            {importing ? 'در حال ثبت گروهی...' : 'اجرای ورود گروهی'}
          </button>
        </div>
      </section>

      {/* Inline Edit Employee Drawer */}
      {editingEmp ? (
        <form
          onSubmit={handleSaveEmployeeEdit}
          className="rounded-3xl border border-crimson-200 bg-crimson-50/40 p-5 shadow-[var(--shadow-card)]"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink-primary">
              ویرایش اطلاعات سازمانی: {editingEmp.displayName} ({editingEmp.employeeCode ?? '—'})
            </h3>
            <button
              type="button"
              onClick={() => setEditingEmp(null)}
              className="text-xs font-semibold text-ink-secondary hover:text-ink-primary"
            >
              انصراف
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="نام و نام خانوادگی"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
            />
            <input
              type="text"
              value={editDept}
              onChange={(e) => setEditDept(e.target.value)}
              placeholder="دپارتمان"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
            />
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="سمت شغلی"
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary"
            />
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              className="min-h-[38px] rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700"
            >
              ذخیره تغییرات
            </button>
          </div>
        </form>
      ) : null}

      {/* Employee Directory Table */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-ink-secondary" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink-primary">
              مدیریت کارکنان و سطوح دسترسی ({filteredEmployees.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو نام / کد / واحد..."
                className="min-h-[36px] rounded-xl border border-border-hairline bg-surface pr-8 pl-3 text-xs text-ink-primary"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | EmploymentStatus)}
              className="min-h-[36px] rounded-xl border border-border-hairline bg-surface px-3 text-xs font-semibold text-ink-primary"
            >
              <option value="all">همه وضعیت‌ها</option>
              {(Object.keys(EMPLOYMENT_STATUS_LABELS) as EmploymentStatus[]).map((st) => (
                <option key={st} value={st}>
                  {EMPLOYMENT_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void fetchAll()}
              disabled={loading}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-surface-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>بروزرسانی</span>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[740px] text-right text-xs">
            <thead>
              <tr className="border-b border-border-hairline text-ink-muted">
                <th className="py-2.5 font-semibold">کد پرسنلی</th>
                <th className="py-2.5 font-semibold">نام</th>
                <th className="py-2.5 font-semibold">دپارتمان / سمت</th>
                <th className="py-2.5 font-semibold">نقش سازمانی</th>
                <th className="py-2.5 font-semibold">وضعیت همکاری</th>
                <th className="py-2.5 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {filteredEmployees.map((emp) => (
                <tr key={emp.id}>
                  <td className="py-2.5 font-mono text-[11px]">{emp.employeeCode ?? '—'}</td>
                  <td className="py-2.5 font-semibold text-ink-primary">{emp.displayName}</td>
                  <td className="py-2.5 text-ink-secondary">
                    {emp.department}
                    {emp.jobTitle ? ` · ${emp.jobTitle}` : ''}
                  </td>
                  <td className="py-2.5">
                    <select
                      value={emp.role}
                      disabled={emp.id === user?.id || !canAssignRole(actorRole, emp.role)}
                      onChange={(e) => void handleRoleChange(emp.id, e.target.value as EnterpriseRole)}
                      className="rounded-lg border border-border-hairline bg-surface px-2 py-1 text-xs font-semibold text-ink-primary disabled:opacity-60"
                    >
                      {ENTERPRISE_ROLE_OPTIONS.map((r) => (
                        <option
                          key={r.id}
                          value={r.id}
                          disabled={!canAssignRole(actorRole, r.id) && r.id !== emp.role}
                        >
                          {r.shortLabelFa}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        emp.isActive
                          ? 'bg-success-50 text-success-700'
                          : 'bg-crimson-50 text-crimson-700'
                      }`}
                    >
                      {EMPLOYMENT_STATUS_LABELS[emp.employmentStatus] ?? emp.employmentStatus}
                    </span>
                  </td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditEmployee(emp)}
                        className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle px-2 py-1 text-[11px] font-semibold text-ink-primary hover:bg-[#ECE7DF]"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>ویرایش</span>
                      </button>
                      {emp.id !== user?.id ? (
                        emp.isActive ? (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(emp.id, 'suspended')}
                            className="inline-flex items-center gap-1 rounded-lg bg-crimson-50 px-2.5 py-1 text-[11px] font-bold text-crimson-700 hover:bg-crimson-100"
                          >
                            <ShieldBan className="h-3 w-3" />
                            <span>تعلیق</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(emp.id, 'active')}
                            className="inline-flex items-center gap-1 rounded-lg bg-success-50 px-2.5 py-1 text-[11px] font-bold text-success-700 hover:bg-success-100"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>فعال‌سازی</span>
                          </button>
                        )
                      ) : (
                        <span className="text-[11px] text-ink-muted">
                          {ENTERPRISE_ROLE_META[emp.role].shortLabelFa}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredEmployees.length === 0 && !loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-ink-muted">
                    هیچ کارمندی مطابق فیلتر انتخاب‌شده یافت نشد.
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
