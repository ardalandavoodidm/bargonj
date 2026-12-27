# گزارش ممیزی فاز ۶ از ۸ — امنیت، عملکرد، منابع محلی و UI/UX

این سند یافته‌های واقعی ممیزی امنیتی (OWASP)، بهینه‌سازی عملکرد، محلی‌سازی منابع (حذف کامل Google Fonts و CDN خارجی) و بهبودهای UI/UX / دسترس‌پذیری (WCAG 2.2 AA) پروژه **BARGONJ (بارگُنج)** را مستند می‌کند.

## ۱. ممیزی و سخت‌سازی امنیتی
- **سرور NestJS (`backend/src/main.ts`)**:
  - غیرفعال‌سازی `X-Powered-By` و محدودسازی سخت‌گیرانه بدنه درخواست‌ها (`express.json`/`urlencoded` با سقف `1mb`) برای جلوگیری از حملات DoS.
  - پیکربندی کامل `helmet`: سیاست سخت‌گیرانه `Content-Security-Policy` (`default-src 'none'` برای API)، فعال‌سازی `HSTS` در محیط Production، `X-Frame-Options: DENY`، `Referrer-Policy: strict-origin-when-cross-origin`، `COOP/CORP` و `Permissions-Policy`.
  - افزودن لایه دفاعی **CSRF Origin/Referer Check** روی درخواست‌های تغییردهنده (`POST/PUT/PATCH/DELETE`) دارای Cookie.
  - محدودسازی هدرهای CORS، اضافه کردن `exposedHeaders: ['X-Request-Id']` و ثبت هشدار صریح در صورت فعال ماندن `ENABLE_SWAGGER=true` در Production.
- **Nginx عملیاتی (`deploy/nginx.conf`)**:
  - افزودن `server_tokens off`، فشرده‌سازی `gzip` (شامل WOFF2 و SVG)، سیاست **CSP کاملاً محلی** (`font-src 'self' data:`, `script-src 'self'`, `frame-ancestors 'none'`)، `HSTS`، `Permissions-Policy`، `COOP` و مسدودسازی فایل‌های مخفی (`.` مانند `.env`).
  - کش `immutable` یک‌ساله برای فایل‌های `/assets/` و فونت‌های محلی WOFF2، و `Cache-Control: no-cache` برای `index.html`.
- **بررسی کد سمت کلاینت و سرور**:
  - عدم وجود `dangerouslySetInnerHTML`، `innerHTML`، `outerHTML`، `document.write`، `$queryRawUnsafe` یا `eval` ناامن در فرانت‌اند (تنها استفاده از `eval` در `redis.module.ts` اسکریپت اتمیک Lua داخل Redis برای آزادسازی امن Lock است).

## ۲. حذف وابستگی به اینترنت بین‌الملل و محلی‌سازی منابع
- **حذف کامل Google Fonts** (`fonts.googleapis.com` و `fonts.gstatic.com`) از `index.html`.
- نصب و بسته‌بندی محلی فونت‌های **WOFF2** از طریق پکیج‌های `@fontsource/vazirmatn` (وزن‌های ۴۰۰ تا ۸۰۰) و `@fontsource/plus-jakarta-sans` (وزن‌های ۵۰۰ تا ۷۰۰) در `src/main.tsx`.
- افزودن `<meta name="theme-color" content="#9e1b24" />` و `<meta http-equiv="X-Content-Type-Options" content="nosniff" />` در `index.html`.

## ۳. بهینه‌سازی عملکرد
- **Code Splitting و Lazy Loading** صفحات ثانویه در `src/App.tsx` با `React.lazy` و `Suspense` (همراه با `PageSkeleton` دسترس‌پذیر)؛ `HomePage` برای نخستین نمایش سریع بدون تأخیر باقی ماند.
- جداسازی Vendor Chunkها در `vite.config.ts` (`react-vendor`، `firebase-vendor`، `icons-vendor`) و مهاجرت از `__dirname` به `import.meta.dirname` برای سازگاری کامل با Vite 8.
- رفع نشت تایمر در `TeamsTab.tsx` با پاک‌سازی `window.clearTimeout` در زمان Unmount.
- افزودن `loading="lazy"` و `decoding="async"` به تصاویر پیش‌نمایش در `AdminProductDrawer.tsx` و `AdminLearningDrawer.tsx`.

## ۴. بازبینی و اصلاح UI/UX و دسترس‌پذیری (WCAG 2.2 AA)
- **بهبود معماری اطلاعات پنل مدیریت**: گروه‌بندی ۱۱ تب مدیریت در ۴ خوشه منطقی در `src/config/navigation.ts` و `src/pages/AdminPage.tsx` (`محتوا و انتشار`، `یادگیری و رقابت`، `سازمان و زیرساخت`، `پایش و کیفیت`) و به‌روزرسانی عنوان تب `firebase` به «سازمان، بک‌اند و مهاجرت».
- **لینک پرش به محتوای اصلی (Skip to Content)** در `AppShell.tsx` با هدف `id="main-content" tabIndex={-1}`.
- **مدیریت Focus و Escape در Drawerها** (`DrawerShell.tsx`): انتقال خودکار Focus هنگام باز شدن، بستن با کلید `Escape` و بازگرداندن Focus به دکمه بازکننده هنگام بسته شدن.
- **استایل Focus و Reduced Motion** در `src/index.css`: افزودن `textarea` به `:focus-visible` و اعمال سراسری `@media (prefers-reduced-motion: reduce)` روی انیمیشن‌ها و ترنزیشن‌ها.

## ۵. محدودیت‌ها و گام‌های بررسی‌شده روی سرور واقعی
- دستور `npm audit` در محیط فعلی به‌دلیل نبود `package-lock.json` (استفاده از `bun.lock`) قابل اجرا نبود؛ روی سرور Linux VPS قبل از Release حتماً `npm audit --omit=dev` (در روت و در `backend/`) و اسکن وابستگی‌ها اجرا شود.
- ممیزی زنده Lighthouse و تست نفوذ پویا (DAST / OWASP ZAP) روی دامنه نهایی HTTPS و سرور PostgreSQL/Redis انجام نشده و باید پس از استقرار VPS اجرا گردد.
