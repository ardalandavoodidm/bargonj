import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert, Scale, XCircle } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { ApiClientError } from '../../../services/api/apiClient';
import {
  gameApiClient,
  type ReconciliationReportDto,
  type RedemptionRecordDto,
} from '../../../services/api/gameApiClient';

const STATUS_LABELS: Record<RedemptionRecordDto['status'], string> = {
  PENDING_FULFILLMENT: 'در انتظار بررسی',
  APPROVED: 'تأیید شده',
  REJECTED: 'رد شده (بازگشت وجه)',
  FULFILLED: 'تحویل شده',
  CANCELLED: 'لغو شده (بازگشت وجه)',
};

/**
 * Phase 4 Backend Operations Panel for Reward Redemption Workflow
 * and Append-Only SoliCoin Wallet Reconciliation.
 */
export function AdminGamificationOpsSection() {
  const { isApiAuthMode } = useAuth();
  const [redemptions, setRedemptions] = useState<RedemptionRecordDto[]>([]);
  const [reports, setReports] = useState<ReconciliationReportDto[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState('');

  const loadData = useCallback(async () => {
    if (!isApiAuthMode) return;
    setBusy(true);
    setError(null);
    try {
      const [rdmRes, repRes] = await Promise.all([
        gameApiClient.listAllRedemptions(),
        gameApiClient.listReconciliationReports(),
      ]);
      setRedemptions(Array.isArray(rdmRes.data) ? rdmRes.data : []);
      setReports(Array.isArray(repRes.data) ? repRes.data : []);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'دریافت گزارش‌های گیمیفیکیشن ناموفق بود.',
      );
    } finally {
      setBusy(false);
    }
  }, [isApiAuthMode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleTransition = async (id: string, nextStatus: RedemptionRecordDto['status']) => {
    setError(null);
    setMessage(null);
    if ((nextStatus === 'REJECTED' || nextStatus === 'CANCELLED') && actionNote.trim().length < 3) {
      setError('برای رد یا لغو درخواست جایزه، وارد کردن علت (حداقل ۳ کاراکتر) الزامی است.');
      return;
    }
    setBusy(true);
    try {
      await gameApiClient.transitionRedemption(id, nextStatus, actionNote.trim() || undefined);
      setActionNote('');
      setMessage(`وضعیت درخواست با موفقیت به «${STATUS_LABELS[nextStatus]}» تغییر یافت.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'تغییر وضعیت درخواست ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunReconcile = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await gameApiClient.runReconciliation();
      setMessage(
        res.data.status === 'BALANCED'
          ? `تطبیق انجام شد: تمام ${res.data.usersScanned} کیف پول با دفتر تراکنش‌ها هم‌خوان هستند.`
          : `هشدار: ${res.data.discrepanciesCnt} مغایرت در میان ${res.data.usersScanned} کاربر شناسایی شد.`,
      );
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'اجرای تطبیق کیف پول ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  if (!isApiAuthMode) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 text-slate-800">
          <Scale className="h-5 w-5 text-red-700" />
          <h3 className="text-sm font-bold">تطبیق کیف پول و گردش‌کار جوایز (سرور مستقل)</h3>
        </div>
        <p className="mt-2 text-xs leading-6 text-slate-500">
          در حالت پیش‌نمایش محلی، عملیات واقعی کیف پول و بررسی جوایز غیرفعال است. پس از اتصال به
          بک‌اند NestJS و PostgreSQL، تطبیق دفتر تراکنش‌ها و تأیید/رد/تحویل جوایز از اینجا مدیریت
          می‌شود. پاداش‌های واقعی تا تأیید نهایی امنیت و مالی مسدود باقی می‌مانند.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-red-700" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">تطبیق کیف پول و مدیریت جوایز</h3>
            <p className="text-xs text-slate-500">
              دفتر تراکنش غیرقابل‌ویرایش، بازگشت خودکار وجه در صورت رد/لغو، و مسدودسازی پاداش واقعی
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRunReconcile()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
          >
            <Scale className="h-3.5 w-3.5" />
            اجرای تطبیق کیف پول
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            بروزرسانی
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-600">
          یادداشت / علت رد یا لغو درخواست (برای رد و لغو الزامی)
        </label>
        <input
          type="text"
          value={actionNote}
          onChange={(e) => setActionNote(e.target.value)}
          placeholder="مثال: عدم تطابق کد پرسنلی یا اتمام موجودی واقعی"
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-red-400"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200">
        <table className="w-full min-w-[600px] text-right text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">کاربر</th>
              <th className="px-3 py-2 font-medium">پاداش</th>
              <th className="px-3 py-2 font-medium">هزینه</th>
              <th className="px-3 py-2 font-medium">وضعیت</th>
              <th className="px-3 py-2 font-medium">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {redemptions.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                  درخواست دریافت جایزه‌ای ثبت نشده است.
                </td>
              </tr>
            ) : (
              redemptions.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2 text-slate-800">
                    {item.user?.displayName ?? item.userId.slice(0, 8)}
                  </td>
                  <td className="px-3 py-2 text-slate-700">{item.reward?.title ?? '-'}</td>
                  <td className="px-3 py-2 tabular-nums text-slate-700">{item.coinCost}</td>
                  <td className="px-3 py-2 text-slate-700">{STATUS_LABELS[item.status]}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {item.status === 'PENDING_FULFILLMENT' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTransition(item.id, 'APPROVED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            تأیید
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTransition(item.id, 'REJECTED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                          >
                            <XCircle className="h-3 w-3" />
                            رد و بازگشت وجه
                          </button>
                        </>
                      )}
                      {item.status === 'APPROVED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTransition(item.id, 'FULFILLED')}
                          className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-900"
                        >
                          ثبت تحویل
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {reports.length > 0 && (
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
          <div className="mb-1 text-[11px] font-bold text-slate-700">آخرین گزارش‌های تطبیق دفتر</div>
          <div className="space-y-1 text-[11px] text-slate-600">
            {reports.slice(0, 5).map((r) => (
              <div key={r.id} className="flex items-center justify-between">
                <span>
                  {r.status === 'BALANCED' ? 'متوازن' : `دارای ${r.discrepanciesCnt} مغایرت`} —{' '}
                  {r.usersScanned} کاربر
                </span>
                <span className="tabular-nums text-slate-400">
                  {new Date(r.createdAt).toLocaleString('fa-IR')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
