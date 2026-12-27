import { useState } from 'react';
import { BookOpen, CheckCircle2, Gamepad2, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface OnboardingModalProps {
  open: boolean;
  displayName: string;
  onCompleted: () => void;
}

const STEPS = [
  {
    icon: BookOpen,
    title: 'مطالعه واقعی محصولات گروه سولیکو',
    body: 'در کتابخانه محصولات، مشخصات فنی، ویژگی‌ها و نکات فروش هر محصول را مطالعه کنید و پس از تکمیل، تسلط خود را در سرور ثبت کنید.',
  },
  {
    icon: Gamepad2,
    title: 'آزمون و بازی‌های دانش‌محور',
    body: 'با آزمون سریع، چالش روزانه و مرور هوشمند، دانش خود را بسنجید. تمام نمره‌ها و امتیازها به‌صورت امن سمت سرور محاسبه می‌شوند.',
  },
  {
    icon: Trophy,
    title: 'رقابت سالم، نشان‌ها و پیگیری پیشرفت',
    body: 'پیشرفت آموزشی، تاریخچه بازی‌ها، نشست‌های فعال و وضعیت تیکت‌های پشتیبانی خود را همیشه از بخش پروفایل پیگیری کنید.',
  },
] as const;

export function OnboardingModal({ open, displayName, onCompleted }: OnboardingModalProps) {
  const { completeOnboarding } = useAuth();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  const handleFinish = async () => {
    setSaving(true);
    setError(null);
    const res = await completeOnboarding();
    setSaving(false);
    if (res.ok) {
      onCompleted();
    } else {
      setError(res.message ?? 'ثبت تکمیل آشنایی اولیه انجام نشد.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="خوش‌آمدگویی و آشنایی با بارگُنج"
    >
      <div className="w-full max-w-md rounded-3xl border border-border-hairline bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span>خوش آمدید، {displayName}</span>
          <span className="tabular-nums">
            گام {step + 1} از {STEPS.length}
          </span>
        </div>

        <div className="mt-5 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
            <Icon className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-extrabold text-ink-primary">{current.title}</h2>
          <p className="mt-2 text-sm leading-7 text-ink-secondary">{current.body}</p>
        </div>

        <div className="mt-5 flex justify-center gap-1.5">
          {STEPS.map((item, idx) => (
            <span
              key={item.title}
              className={`h-1.5 rounded-full transition-all ${
                idx === step ? 'w-7 bg-crimson-600' : 'w-2 bg-border-hairline'
              }`}
            />
          ))}
        </div>

        {error ? (
          <div className="mt-4 rounded-xl bg-crimson-50 p-3 text-xs font-medium text-crimson-700">
            {error}
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 0 || saving}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="min-h-[42px] rounded-xl bg-surface-subtle px-4 text-xs font-semibold text-ink-primary hover:bg-[#ECE7DF] disabled:opacity-40"
          >
            قبلی
          </button>

          {isLast ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'در حال ثبت...' : 'شروع استفاده از بارگُنج'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="min-h-[42px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700"
            >
              ادامه
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
