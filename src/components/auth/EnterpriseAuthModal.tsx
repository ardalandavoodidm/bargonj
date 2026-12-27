import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

type ModalMode = 'login' | 'forgot' | 'reset' | 'invite' | 'register_request';

interface EnterpriseAuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated?: () => void;
}

/**
 * Standalone Enterprise Sign-In Modal (NestJS /api/v1/auth/*).
 * Supports login (+2FA), password reset, invite activation, and admin-gated registration requests.
 */
export function EnterpriseAuthModal({
  open,
  onClose,
  onAuthenticated,
}: EnterpriseAuthModalProps) {
  const {
    login,
    requestPasswordReset,
    resetPassword,
    acceptInvite,
    getRegistrationPolicy,
    submitRegistrationRequest,
    serverError,
  } = useAuth();
  const [mode, setMode] = useState<ModalMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [inviteToken, setInviteToken] = useState('');

  // Registration request fields
  const [allowDirectReg, setAllowDirectReg] = useState<boolean | null>(null);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regCode, setRegCode] = useState('');
  const [regDept, setRegDept] = useState('sales');
  const [regPhone, setRegPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void getRegistrationPolicy().then((policy) => {
      if (active) setAllowDirectReg(policy.allowDirectRegistration);
    });
    return () => {
      active = false;
    };
  }, [getRegistrationPolicy, open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      if (mode === 'login') {
        const res = await login(identifier, password, requiresTwoFactor ? totpCode : undefined);
        if (res.requiresTwoFactor) {
          setRequiresTwoFactor(true);
          setFeedback({ type: 'success', text: 'کد تأیید دومرحله‌ای را وارد کنید.' });
        } else if (res.ok) {
          setPassword('');
          setTotpCode('');
          setRequiresTwoFactor(false);
          onAuthenticated?.();
          onClose();
        } else {
          setFeedback({ type: 'error', text: res.error ?? 'ورود ناموفق بود.' });
        }
      } else if (mode === 'forgot') {
        const res = await requestPasswordReset(identifier);
        setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
        if (res.ok) {
          if (res.devResetToken) {
            setResetToken(res.devResetToken);
          }
          setMode('reset');
        }
      } else if (mode === 'reset') {
        const res = await resetPassword(resetToken, password);
        if (res.ok) {
          setFeedback({ type: 'success', text: res.message });
          setResetToken('');
          setPassword('');
          setMode('login');
        } else {
          setFeedback({ type: 'error', text: res.message });
        }
      } else if (mode === 'register_request') {
        const res = await submitRegistrationRequest({
          displayName: regName.trim(),
          email: regEmail.trim(),
          employeeCode: regCode.trim(),
          department: regDept.trim() || 'general',
          phone: regPhone.trim() || undefined,
        });
        setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
        if (res.ok) {
          setRegName('');
          setRegEmail('');
          setRegCode('');
          setRegPhone('');
        }
      } else {
        const res = await acceptInvite(inviteToken, password);
        if (res.ok) {
          setFeedback({ type: 'success', text: res.message });
          setInviteToken('');
          setPassword('');
          setMode('login');
        } else {
          setFeedback({ type: 'error', text: res.message });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="ورود به حساب سازمانی بارگُنج"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-border-hairline bg-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
              {requiresTwoFactor ? (
                <ShieldCheck className="h-5 w-5" />
              ) : mode === 'register_request' ? (
                <UserPlus className="h-5 w-5" />
              ) : (
                <KeyRound className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-ink-primary">
                {mode === 'login'
                  ? requiresTwoFactor
                    ? 'تأیید دومرحله‌ای مدیران'
                    : 'ورود به حساب سازمانی'
                  : mode === 'forgot'
                    ? 'درخواست بازیابی رمز عبور'
                    : mode === 'reset'
                      ? 'تنظیم رمز عبور جدید'
                      : mode === 'register_request'
                        ? 'درخواست عضویت سازمانی'
                        : 'فعال‌سازی دعوت‌نامه سازمانی'}
              </h2>
              <p className="text-xs text-ink-muted">
                {mode === 'register_request'
                  ? 'پس از بررسی مدیر سازمان، دعوت‌نامه فعال‌سازی صادر می‌شود.'
                  : 'دسترسی فقط برای کارکنان مجاز سازمان فعال است.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره ورود"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {serverError ? (
          <div className="mt-4 rounded-xl bg-crimson-50 p-3 text-xs font-medium text-crimson-700">
            {serverError}
          </div>
        ) : null}

        {feedback ? (
          <div
            className={`mt-4 rounded-xl p-3 text-xs font-medium ${
              feedback.type === 'error'
                ? 'bg-crimson-50 text-crimson-700'
                : 'bg-success-50 text-success-700'
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        {mode === 'register_request' && allowDirectReg === false ? (
          <div className="mt-5 space-y-3 rounded-2xl border border-amber-warm-200 bg-amber-warm-50 p-4 text-xs text-ink-primary">
            <p className="font-bold">ثبت درخواست عضویت مستقیم غیرفعال است</p>
            <p className="leading-6 text-ink-secondary">
              مدیر سازمان در حال حاضر فقط از طریق دعوت‌نامه سازمانی یا ورود گروهی کارکنان عضویت جدید می‌پذیرد. اگر توکن دعوت‌نامه دارید، آن را فعال کنید.
            </p>
            <button
              type="button"
              onClick={() => {
                setMode('invite');
                setFeedback(null);
              }}
              className="inline-flex min-h-[38px] items-center rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700"
            >
              رفتن به فعال‌سازی دعوت‌نامه
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register_request' ? (
              <>
                <div>
                  <label htmlFor="ent-reg-name" className="mb-1 block text-xs font-bold text-ink-primary">
                    نام و نام خانوادگی
                  </label>
                  <input
                    id="ent-reg-name"
                    type="text"
                    required
                    minLength={2}
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                    placeholder="مثال: مریم رضایی"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ent-reg-code" className="mb-1 block text-xs font-bold text-ink-primary">
                      کد پرسنلی
                    </label>
                    <input
                      id="ent-reg-code"
                      type="text"
                      required
                      dir="ltr"
                      value={regCode}
                      onChange={(e) => setRegCode(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-left text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                      placeholder="EMP-2040"
                    />
                  </div>
                  <div>
                    <label htmlFor="ent-reg-dept" className="mb-1 block text-xs font-bold text-ink-primary">
                      واحد / دپارتمان
                    </label>
                    <input
                      id="ent-reg-dept"
                      type="text"
                      value={regDept}
                      onChange={(e) => setRegDept(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                      placeholder="sales"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="ent-reg-email" className="mb-1 block text-xs font-bold text-ink-primary">
                    ایمیل سازمانی
                  </label>
                  <input
                    id="ent-reg-email"
                    type="email"
                    required
                    dir="ltr"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-left text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                    placeholder="name@company.com"
                  />
                </div>
                <div>
                  <label htmlFor="ent-reg-phone" className="mb-1 block text-xs font-bold text-ink-primary">
                    شماره تماس (اختیاری)
                  </label>
                  <input
                    id="ent-reg-phone"
                    type="tel"
                    dir="ltr"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-left text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                    placeholder="09120000000"
                  />
                </div>
              </>
            ) : mode === 'invite' ? (
              <div>
                <label htmlFor="ent-invite-token" className="mb-1 block text-xs font-bold text-ink-primary">
                  توکن دعوت‌نامه سازمانی
                </label>
                <input
                  id="ent-invite-token"
                  type="text"
                  required
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                  placeholder="توکن ارسال‌شده از سوی مدیر سازمان"
                />
              </div>
            ) : mode === 'reset' ? (
              <div>
                <label htmlFor="ent-reset-token" className="mb-1 block text-xs font-bold text-ink-primary">
                  کد / توکن بازیابی رمز عبور
                </label>
                <input
                  id="ent-reset-token"
                  type="text"
                  required
                  dir="ltr"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-left text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                  placeholder="توکن ارسال‌شده به ایمیل سازمانی"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="ent-identifier" className="mb-1 block text-xs font-bold text-ink-primary">
                  {mode === 'forgot' ? 'ایمیل سازمانی' : 'ایمیل سازمانی یا کد پرسنلی'}
                </label>
                <input
                  id="ent-identifier"
                  type={mode === 'forgot' ? 'email' : 'text'}
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                  placeholder="name@company.com یا EMP-1042"
                />
              </div>
            )}

            {mode !== 'forgot' && mode !== 'register_request' ? (
              <div>
                <label htmlFor="ent-password" className="mb-1 block text-xs font-bold text-ink-primary">
                  {mode === 'invite' || mode === 'reset' ? 'تعیین رمز عبور جدید' : 'رمز عبور'}
                </label>
                <input
                  id="ent-password"
                  type="password"
                  required
                  minLength={mode === 'login' ? 1 : 10}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-sm text-ink-primary focus:border-crimson-600 focus:outline-none"
                />
              </div>
            ) : null}

            {mode === 'login' && requiresTwoFactor ? (
              <div>
                <label htmlFor="ent-totp" className="mb-1 block text-xs font-bold text-ink-primary">
                  کد ۶ رقمی Authenticator یا کد بازیابی
                </label>
                <input
                  id="ent-totp"
                  type="text"
                  inputMode="numeric"
                  required
                  autoComplete="one-time-code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-center text-sm font-bold tracking-widest text-ink-primary focus:border-crimson-600 focus:outline-none"
                  placeholder="000000"
                />
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-crimson-600 px-4 text-sm font-bold text-white transition-colors hover:bg-crimson-700 disabled:opacity-60"
            >
              {submitting
                ? 'در حال بررسی...'
                : mode === 'login'
                  ? 'ورود به سیستم'
                  : mode === 'forgot'
                    ? 'ارسال درخواست بازیابی'
                    : mode === 'reset'
                      ? 'ثبت رمز عبور جدید'
                      : mode === 'register_request'
                        ? 'ثبت درخواست عضویت'
                        : 'فعال‌سازی حساب کاربری'}
            </button>
          </form>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-4 text-xs">
          {mode !== 'login' ? (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setFeedback(null);
              }}
              className="font-semibold text-crimson-700 hover:underline"
            >
              بازگشت به فرم ورود
            </button>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setFeedback(null);
                  }}
                  className="font-semibold text-ink-secondary hover:text-ink-primary"
                >
                  فراموشی رمز عبور
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setFeedback(null);
                  }}
                  className="font-semibold text-ink-secondary hover:text-ink-primary"
                >
                  دارای توکن بازیابی
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMode('invite');
                    setFeedback(null);
                  }}
                  className="font-semibold text-crimson-700 hover:underline"
                >
                  فعال‌سازی با دعوت‌نامه
                </button>
                {allowDirectReg ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register_request');
                      setFeedback(null);
                    }}
                    className="font-semibold text-crimson-700 hover:underline"
                  >
                    درخواست عضویت
                  </button>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
