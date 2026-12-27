import { useCallback, useEffect, useState } from 'react';
import { Laptop, LogOut, MessageSquare, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth, type ActiveSessionItem } from '../../context/AuthContext';
import { ApiClientError } from '../../services/api/apiClient';
import { qaPilotClient, type ServerFeedbackReportDto } from '../../services/api/qaPilotClient';

const FEEDBACK_STATUS_META: Record<
  ServerFeedbackReportDto['status'],
  { label: string; className: string }
> = {
  new: { label: 'ثبت‌شده', className: 'bg-surface-subtle text-ink-secondary' },
  triaged: { label: 'تریاژ‌شده', className: 'bg-amber-warm-50 text-amber-warm-700' },
  in_progress: { label: 'در حال بررسی', className: 'bg-amber-warm-50 text-amber-warm-700' },
  resolved: { label: 'حل‌شده', className: 'bg-success-50 text-success-700' },
  closed: { label: 'بسته‌شده', className: 'bg-surface-subtle text-ink-muted' },
};

/**
 * Employee Self-Service panels connected strictly to real NestJS APIs:
 * - Active session management (list, revoke single session, logout all devices)
 * - Personal support ticket tracking (status + admin response)
 */
export function AccountSelfServicePanels() {
  const { user, isApiAuthMode, listSessions, revokeSession, logoutAll } = useAuth();
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [tickets, setTickets] = useState<ServerFeedbackReportDto[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsError, setTicketsError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isApiAuthMode || !user) return;
    setSessionsLoading(true);
    setTicketsLoading(true);
    setSessionsError(null);
    setTicketsError(null);

    const [sessRes, tickRes] = await Promise.allSettled([
      listSessions(),
      qaPilotClient.listMyFeedback(),
    ]);

    if (sessRes.status === 'fulfilled') {
      setSessions(sessRes.value);
    } else {
      setSessionsError(
        sessRes.reason instanceof ApiClientError
          ? sessRes.reason.message
          : 'دریافت فهرست نشست‌های فعال انجام نشد.'
      );
    }
    setSessionsLoading(false);

    if (tickRes.status === 'fulfilled') {
      setTickets(Array.isArray(tickRes.value.data) ? tickRes.value.data : []);
    } else {
      setTicketsError(
        tickRes.reason instanceof ApiClientError
          ? tickRes.reason.message
          : 'دریافت وضعیت درخواست‌های پشتیبانی انجام نشد.'
      );
    }
    setTicketsLoading(false);
  }, [isApiAuthMode, listSessions, user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!isApiAuthMode || !user) return null;

  const handleRevoke = async (sessionId: string) => {
    setSessionNotice(null);
    setSessionsError(null);
    const res = await revokeSession(sessionId);
    if (res.ok) {
      setSessionNotice('نشست انتخاب‌شده با موفقیت لغو شد.');
      await loadData();
    } else {
      setSessionsError(res.message ?? 'لغو نشست ناموفق بود.');
    }
  };

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Active Sessions */}
      <div className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink-primary">نشست‌های فعال من</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={sessionsLoading}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-surface-subtle px-2.5 text-[11px] font-semibold text-ink-primary hover:bg-[#ECE7DF]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${sessionsLoading ? 'animate-spin' : ''}`} />
              <span>بروزرسانی</span>
            </button>
            <button
              type="button"
              onClick={() => void logoutAll()}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-crimson-50 px-2.5 text-[11px] font-bold text-crimson-700 hover:bg-crimson-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج از همه دستگاه‌ها</span>
            </button>
          </div>
        </div>

        {sessionNotice ? (
          <div className="mt-3 rounded-xl bg-success-50 p-2.5 text-xs font-medium text-success-700">
            {sessionNotice}
          </div>
        ) : null}
        {sessionsError ? (
          <div className="mt-3 rounded-xl bg-crimson-50 p-2.5 text-xs font-medium text-crimson-700">
            {sessionsError}
          </div>
        ) : null}

        <div className="mt-4 space-y-2.5">
          {sessionsLoading ? (
            <p className="text-xs text-ink-muted">در حال دریافت نشست‌های فعال...</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-ink-muted">نشست فعالی یافت نشد.</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border-hairline bg-surface-subtle/50 p-3 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Laptop className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink-primary">
                      {s.userAgent?.slice(0, 48) || 'مرورگر سازمانی'}
                    </p>
                    <p className="text-[11px] text-ink-muted" dir="ltr">
                      {s.ipAddress ?? 'IP'} · {s.lastRotatedAt.slice(0, 10)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRevoke(s.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-crimson-50 px-2 py-1 text-[11px] font-bold text-crimson-700 hover:bg-crimson-100"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>لغو</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* My Support Requests */}
      <div className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink-primary">درخواست‌های پشتیبانی من</h3>
        </div>

        {ticketsError ? (
          <div className="mt-3 rounded-xl bg-crimson-50 p-2.5 text-xs font-medium text-crimson-700">
            {ticketsError}
          </div>
        ) : null}

        <div className="mt-4 space-y-2.5">
          {ticketsLoading ? (
            <p className="text-xs text-ink-muted">در حال دریافت وضعیت درخواست‌ها...</p>
          ) : tickets.length === 0 ? (
            <p className="text-xs text-ink-muted">
              هنوز هیچ درخواست پشتیبانی یا گزارش خطایی ثبت نکرده‌اید.
            </p>
          ) : (
            tickets.map((t) => {
              const badge = FEEDBACK_STATUS_META[t.status] ?? FEEDBACK_STATUS_META.new;
              return (
                <div
                  key={t.id}
                  className="rounded-2xl border border-border-hairline bg-surface-subtle/50 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-ink-primary">{t.title}</p>
                    <span className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-ink-secondary">{t.description}</p>
                  {t.adminResponse ? (
                    <div className="mt-2 rounded-xl border border-success-200 bg-success-50 p-2 text-[11px] text-success-800">
                      <strong>پاسخ پشتیبانی:</strong> {t.adminResponse}
                    </div>
                  ) : null}
                  <p className="mt-1.5 text-[11px] text-ink-muted">{t.createdAt.slice(0, 10)}</p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
