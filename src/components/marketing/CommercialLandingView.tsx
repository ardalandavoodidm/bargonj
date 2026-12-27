import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  Copy,
  Gamepad2,
  LineChart,
  LogIn,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BrandMark } from '../ui/BrandMark';
import { FieldError } from '../ui/StatePrimitives';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface CommercialLandingViewProps {
  onClose?: () => void;
  onOpenLogin: () => void;
}

const CAPABILITY_ROWS = [
  {
    area: 'مدیریت دانش محصول',
    detail: 'کتابخانه ساختاریافته محصولات، دسته‌بندی، نسخه تاریخچه و فرایند بررسی و تأیید محتوا پیش از انتشار.',
    audience: 'مدیران محتوا و محصول',
  },
  {
    area: 'یادگیری و ارزیابی واقعی',
    detail: 'مسیرهای یادگیری، مرور فاصله‌دار و پنج نوع سؤال تعاملی با نمره‌دهی سمت سرور و جلوگیری از افشای پاسخ.',
    audience: 'کارکنان فروش و عملیات',
  },
  {
    area: 'گیمیفیکیشن و انگیزش',
    detail: 'سطوح تجربه، پیوستگی یادگیری، نشان‌ها، رقابت‌های تیمی و دوئل‌های کنترل‌شده براساس فعالیت معتبر.',
    audience: 'تیم‌های منابع انسانی و آموزش',
  },
  {
    area: 'کنترل سازمانی و امنیت',
    detail: 'مدیریت ساختار چندشرکتی، نقش‌های تفکیک‌شده (RBAC)، گزارش حسابرسی (Audit Log) و استقرار مستقل روی سرور سازمانی.',
    audience: 'مدیران ارشد و فناوری اطلاعات',
  },
];

export function CommercialLandingView({ onClose, onOpenLogin }: CommercialLandingViewProps) {
  useBodyScrollLock(Boolean(onClose));
  const [orgName, setOrgName] = useState('');
  const [contactName, setContactName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [draftPrepared, setDraftPrepared] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!orgName.trim()) errors.orgName = 'نام سازمان یا شرکت را وارد کنید.';
    if (!contactName.trim()) errors.contactName = 'نام و نام خانوادگی مسئول را وارد کنید.';
    if (!workEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail.trim())) {
      errors.workEmail = 'یک نشانی ایمیل سازمانی معتبر وارد کنید.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const summary = [
      `درخواست معرفی و دمو سازمانی بارگُنج (BARGONJ)`,
      `نام سازمان: ${orgName.trim()}`,
      `نام رابط: ${contactName.trim()}`,
      `ایمیل سازمانی: ${workEmail.trim()}`,
      teamSize.trim() ? `تعداد تقریبی کاربران: ${teamSize.trim()}` : null,
      note.trim() ? `توضیحات: ${note.trim()}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    setDraftPrepared(summary);
    setCopied(false);
  };

  const handleCopyDraft = async () => {
    if (!draftPrepared || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(draftPrepared);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className={
        onClose
          ? 'fixed inset-0 z-50 overflow-y-auto bg-canvas'
          : 'min-h-dvh bg-canvas text-ink-primary'
      }
      role={onClose ? 'dialog' : undefined}
      aria-modal={onClose ? true : undefined}
      aria-label="معرفی سازمانی بارگُنج"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-border-hairline bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark size={34} />
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-extrabold text-ink-primary">بارگُنج</span>
                <span className="ltr-inline text-[11px] font-semibold tracking-wider text-ink-muted">
                  BARGONJ
                </span>
              </div>
              <p className="hidden truncate text-[11px] text-ink-muted sm:block">
                سامانه سازمانی دانش محصول و یادگیری تعاملی
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>ورود مشتریان</span>
            </button>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="بازگشت به محیط کار"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border-hairline bg-surface text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        {/* Hero Section */}
        <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-bold text-crimson-700">
              راهکار B2B برای تیم‌های منابع انسانی، فروش و آموزش سازمانی
            </p>
            <h1 className="mt-3 text-3xl font-extrabold leading-tight text-ink-primary sm:text-4xl">
              دانش محصول سازمان را به تسلط واقعی و قابل‌سنجش تبدیل کنید
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-8 text-ink-secondary sm:text-base">
              بارگُنج اطلاعات پراکنده محصولات را در قالب یک کتابخانه تأییدشده، چالش‌های کوتاه یادگیری و گزارش‌های مدیریتی یکپارچه در اختیار کارکنان و مدیران قرار می‌دهد.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#demo-request"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-crimson-600 px-5 text-sm font-bold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
              >
                <span>درخواست دمو سازمانی</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle whitespace-nowrap"
              >
                <span>ورود به حساب سازمانی</span>
              </button>
            </div>
          </div>

          <div className="rounded-3xl border border-border-hairline bg-surface p-6 shadow-[var(--shadow-card)] lg:col-span-5">
            <p className="text-xs font-bold text-ink-muted">چرخه یادگیری بارگُنج</p>
            <ol className="mt-4 space-y-5">
              {[
                {
                  step: '۱',
                  title: 'یادگیری ساختاریافته محصول',
                  desc: 'ثبت ترکیبات، ویژگی‌ها و نکات فروش با گردش کار بررسی و تأیید محتوا پیش از انتشار.',
                  icon: BookOpenCheck,
                },
                {
                  step: '۲',
                  title: 'سنجش فعال و سرورمحور',
                  desc: 'پنج قالب سؤال تعاملی و مرور فاصله‌دار با اعتبارسنجی کامل نشست و نمره در سرور.',
                  icon: Gamepad2,
                },
                {
                  step: '۳',
                  title: 'گزارش‌دهی و تصمیم مدیریتی',
                  desc: 'تفکیک مطالعه سطحی از تسلط واقعی، شناسایی نقاط ضعف و رصد پیشرفت به تفکیک واحد.',
                  icon: LineChart,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.step} className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-crimson-50 text-crimson-700">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-ink-primary">{item.title}</h2>
                      <p className="mt-1 text-xs leading-6 text-ink-secondary">{item.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Capabilities Table (no fake pricing or fabricated metrics) */}
        <section>
          <div className="mb-5">
            <h2 className="text-xl font-extrabold text-ink-primary">قابلیت‌های کلیدی سامانه</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              طراحی‌شده برای استقرار اختصاصی روی زیرساخت سازمان یا بهره‌برداری چندشرکتی (Multi-Tenant).
            </p>
          </div>
          <div className="overflow-x-auto rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]">
            <table className="w-full min-w-[600px] border-collapse text-right text-sm">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-subtle text-xs text-ink-muted">
                  <th className="px-5 py-3.5 font-bold">حوزه</th>
                  <th className="px-5 py-3.5 font-bold">شرح عملکرد</th>
                  <th className="px-5 py-3.5 font-bold">مخاطب اصلی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {CAPABILITY_ROWS.map((row) => (
                  <tr key={row.area} className="align-top">
                    <td className="px-5 py-4 font-bold text-ink-primary whitespace-nowrap">
                      {row.area}
                    </td>
                    <td className="px-5 py-4 text-xs leading-6 text-ink-secondary sm:text-sm">
                      {row.detail}
                    </td>
                    <td className="px-5 py-4 text-xs font-medium text-ink-muted whitespace-nowrap">
                      {row.audience}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Demo Request & Sales Contact */}
        <section
          id="demo-request"
          className="grid grid-cols-1 gap-6 rounded-3xl border border-border-hairline bg-surface p-6 shadow-[var(--shadow-card)] lg:grid-cols-12 lg:p-8"
        >
          <div className="lg:col-span-5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-success-50 text-success-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-ink-primary">
              درخواست جلسه معرفی و دمو
            </h2>
            <p className="mt-2 text-sm leading-7 text-ink-secondary">
              مشخصات اولیه سازمان خود را وارد کنید تا متن استاندارد درخواست جهت هماهنگی با تیم فروش سازمانی آماده شود.
            </p>
            <p className="mt-4 rounded-2xl border border-border-hairline bg-surface-subtle p-3.5 text-xs leading-6 text-ink-muted">
              شفافیت فنی: در این نسخه، فرم درخواست دمو به سرویس دریافت سرنخ (CRM) متصل نیست و پس از ثبت، پیش‌نویس آماده کپی برای ارسال به تیم فروش سازمان شما تولید می‌شود.
            </p>
          </div>

          <div className="lg:col-span-7">
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="demo-org"
                    className="mb-1.5 block text-xs font-semibold text-ink-primary"
                  >
                    نام سازمان یا شرکت
                  </label>
                  <input
                    id="demo-org"
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="مثال: گروه صنایع غذایی..."
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3.5 text-sm text-ink-primary"
                  />
                  <FieldError message={fieldErrors.orgName} />
                </div>
                <div>
                  <label
                    htmlFor="demo-contact"
                    className="mb-1.5 block text-xs font-semibold text-ink-primary"
                  >
                    نام و نام خانوادگی مسئول
                  </label>
                  <input
                    id="demo-contact"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="نام و سمت سازمانی"
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3.5 text-sm text-ink-primary"
                  />
                  <FieldError message={fieldErrors.contactName} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="demo-email"
                    className="mb-1.5 block text-xs font-semibold text-ink-primary"
                  >
                    ایمیل سازمانی
                  </label>
                  <input
                    id="demo-email"
                    type="email"
                    dir="ltr"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="name@company.ir"
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3.5 text-sm text-ink-primary"
                  />
                  <FieldError message={fieldErrors.workEmail} />
                </div>
                <div>
                  <label
                    htmlFor="demo-size"
                    className="mb-1.5 block text-xs font-semibold text-ink-primary"
                  >
                    تعداد تقریبی کاربران (اختیاری)
                  </label>
                  <input
                    id="demo-size"
                    type="text"
                    value={teamSize}
                    onChange={(e) => setTeamSize(e.target.value)}
                    placeholder="مثال: ۲۰۰ نفر"
                    className="min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3.5 text-sm text-ink-primary"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="demo-note"
                  className="mb-1.5 block text-xs font-semibold text-ink-primary"
                >
                  نیاز اصلی سازمان (اختیاری)
                </label>
                <textarea
                  id="demo-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="آموزش تیم فروش، آنبوردینگ کارکنان جدید، ارزیابی دانش محصول..."
                  className="w-full rounded-xl border border-border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink-primary"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center rounded-xl bg-ink-primary px-5 text-xs font-bold text-white transition-colors hover:bg-ink-primary/90"
                >
                  آماده‌سازی پیش‌نویس درخواست
                </button>
                {onClose ? (
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-[42px] items-center rounded-xl border border-border-hairline bg-surface-subtle px-4 text-xs font-semibold text-ink-secondary hover:bg-[#ECE7DF] hover:text-ink-primary"
                  >
                    بازگشت به برنامه
                  </button>
                ) : null}
              </div>
            </form>

            {draftPrepared ? (
              <div
                role="status"
                className="mt-5 rounded-2xl border border-success-100 bg-success-50 p-4 text-xs text-success-700"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-bold">پیش‌نویس درخواست آماده شد (ارسال خودکار انجام نشد):</strong>
                  <button
                    type="button"
                    onClick={() => void handleCopyDraft()}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-success-100 bg-surface px-3 font-semibold text-success-700 hover:bg-success-50"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>کپی متن درخواست</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-2.5 whitespace-pre-wrap rounded-xl border border-success-100/80 bg-surface p-3 font-sans text-xs leading-6 text-ink-primary">
                  {draftPrepared}
                </pre>
              </div>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
