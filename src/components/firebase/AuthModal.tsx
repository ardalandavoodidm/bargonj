import { useState, type FormEvent } from 'react';
import { CheckCircle2, Info, LogIn, LogOut, Mail, ShieldCheck, X } from 'lucide-react';
import { useFirebase } from '../../context/FirebaseContext';
import { getRoleMeta } from '../../config/navigation';

type AuthTab = 'login' | 'register' | 'reset';

export function AuthModal() {
  const {
    isAuthModalOpen,
    closeAuthModal,
    configured,
    authUser,
    userProfile,
    authError,
    clearAuthError,
    loginWithGoogle,
    loginWithEmail,
    signUpWithEmail,
    sendResetPasswordEmail,
    logout,
  } = useFirebase();

  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isAuthModalOpen) return null;

  const activeError = localError || authError;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await loginWithEmail(email, password);
      } else if (tab === 'register') {
        await signUpWithEmail(email, password, displayName);
      } else {
        await sendResetPasswordEmail(email);
        setInfoMessage('در صورت ثبت بودن این ایمیل، لینک بازیابی رمز عبور ارسال شد.');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'عملیات ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'ورود با گوگل ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="auth-modal-title" className="text-base font-extrabold text-ink-primary">
              {authUser ? 'حساب کاربری سازمانی' : 'ورود به حساب کاربری (Firebase)'}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {authUser
                ? 'اطلاعات نشست احراز هویت‌شده فعلی شما'
                : 'احراز هویت واقعی برای دسترسی به داده‌های Production'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              setLocalError(null);
              closeAuthModal();
            }}
            aria-label="بستن پنجره حساب کاربری"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!configured ? (
          <div className="mt-4 rounded-2xl border border-amber-warm-100 bg-amber-warm-50 p-4 text-xs leading-6 text-amber-warm-700">
            پیکربندی Firebase هنوز تنظیم نشده است. می‌توانید در حالت نمایشی ادامه دهید یا راهنمای راه‌اندازی را در بخش مدیریت بررسی کنید.
          </div>
        ) : authUser ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl bg-surface-subtle p-4">
              {authUser.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={userProfile?.displayName || authUser.email || 'کاربر'}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-2xl object-cover ring-1 ring-border-hairline"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-700">
                  <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-ink-primary">
                  {userProfile?.displayName || authUser.displayName || 'کاربر سولیکو'}
                </p>
                <p className="ltr-inline truncate text-xs text-ink-muted">{authUser.email}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-success-700">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  نقش تأییدشده در Firestore: {getRoleMeta(userProfile?.role ?? 'employee').shortLabelFa}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  closeAuthModal();
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-crimson-600 px-4 text-xs font-bold text-white hover:bg-crimson-700"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>خروج از حساب</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleClick}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-bold text-ink-primary transition-colors hover:bg-surface-subtle disabled:opacity-60"
            >
              <LogIn className="h-4 w-4 text-crimson-600" aria-hidden="true" />
              <span>ورود سریع با حساب گوگل</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-ink-muted">
              <span className="h-px flex-1 bg-border-hairline" />
              <span>یا با ایمیل سازمانی</span>
              <span className="h-px flex-1 bg-border-hairline" />
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-subtle p-1 text-xs">
              {(
                [
                  ['login', 'ورود'],
                  ['register', 'ثبت‌نام'],
                  ['reset', 'بازیابی رمز'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    setLocalError(null);
                    setInfoMessage(null);
                  }}
                  className={`min-h-[34px] rounded-lg font-semibold transition-colors ${
                    tab === id
                      ? 'bg-surface text-ink-primary shadow-xs'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {tab === 'register' ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-primary">
                    نام و نام خانوادگی
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="مثلاً: سارا محمدی"
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-sm outline-none focus:border-crimson-500"
                  />
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-primary">ایمیل</label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-left text-sm outline-none focus:border-crimson-500"
                />
              </div>

              {tab !== 'reset' ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-primary">رمز عبور</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface-subtle px-3 text-left text-sm outline-none focus:border-crimson-500"
                  />
                </div>
              ) : null}

              {activeError ? (
                <div className="rounded-xl border border-crimson-200 bg-crimson-50 p-3 text-xs leading-6 text-crimson-700">
                  {activeError}
                </div>
              ) : null}

              {infoMessage ? (
                <div className="rounded-xl border border-success-100 bg-success-50 p-3 text-xs leading-6 text-success-700">
                  {infoMessage}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-crimson-600 px-4 text-sm font-bold text-white transition-colors hover:bg-crimson-700 disabled:opacity-60"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>
                  {tab === 'login'
                    ? 'ورود با ایمیل'
                    : tab === 'register'
                      ? 'ایجاد حساب کاربری'
                      : 'ارسال لینک بازیابی'}
                </span>
              </button>
            </form>

            <div className="flex items-start gap-2 rounded-2xl bg-surface-subtle p-3 text-[11px] leading-5 text-ink-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-warm-600" aria-hidden="true" />
              <span>
                ورود با گوگل به‌صورت پیش‌فرض فعال است. برای فعال‌سازی ورود با ایمیل و رمز عبور، این روش را در کنسول Firebase Authentication روشن کنید.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
