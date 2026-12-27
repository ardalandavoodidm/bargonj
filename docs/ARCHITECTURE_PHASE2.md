# BARGONJ — فاز ۲ از ۸: احراز هویت مستقل، RBAC سازمانی و جداسازی کامل Demo/Production

این مستند تغییرات واقعی فاز ۲ را براساس معماری مستقل فاز ۱ ثبت می‌کند. **فاز ۳ آغاز نشده است.**

---

## ۱. احراز هویت مستقل سمت سرور (بدون Firebase Auth)
- **طرحواره و مهاجرت PostgreSQL** (`backend/prisma/schema.prisma`, `backend/prisma/migrations/20261226010000_phase2_auth_rbac/migration.sql`):
  - ارتقای `UserRole` به ۶ نقش سازمانی: `super_admin`، `org_admin`، `content_manager`، `approver`، `training_manager` و `employee`.
  - افزودن `EmploymentStatus` (`active`, `on_leave`, `suspended`, `terminated`)، فیلد یکتای `employeeCode`، سلسله‌مراتب `Company → Branch → OrgUnit` (محدودسازی براساس شرکت، شعبه، واحد و دپارتمان)، `UserSession` (با Refresh Token هش‌شده و `familyId` برای کشف Reuse)، `PasswordResetToken` (یک‌بارمصرف و هش‌شده)، `EmployeeInvite` (دعوت‌نامه سازمانی) و `SsoIdentity` (آمادگی اتصال آینده به OIDC / SAML).
- **ابزارهای رمزنگاری بدون وابستگی بومی** (`backend/src/common/crypto/security.utils.ts`):
  - هش رمز عبور با `scrypt` + نمک تصادفی + مقایسه امن (`timingSafeEqual`).
  - تولید و تأیید TOTP (RFC 6238) + کدهای بازیابی یک‌بارمصرف هش‌شده + رمزگذاری AES-256-GCM کلید 2FA در دیتابیس.
  - امضا و تأیید JWT HS256 کوتاه‌عمر با بررسی `exp/nbf/iss/aud`.
- **ماژول `AuthModule`** (`backend/src/modules/auth/`):
  - `POST /api/v1/auth/login` (ورود با ایمیل سازمانی یا کد پرسنلی، قفل موقت پس از تلاش‌های ناموفق متوالی، مرحله دوم 2FA، کوکی `HttpOnly` + `SameSite=Strict` برای Refresh Token و Access Token کوتاه‌عمر).
  - `POST /api/v1/auth/refresh` (چرخش Refresh Token و لغو کل خانواده نشست در صورت استفاده مجدد).
  - `POST /api/v1/auth/logout`، `POST /api/v1/auth/logout-all`، `GET /api/v1/auth/sessions`، `DELETE /api/v1/auth/sessions/:sessionId` (لغو فوری در دیتابیس و Redis).
  - `POST /api/v1/auth/password/forgot`، `POST /api/v1/auth/password/reset` و `POST /api/v1/auth/password/change` (بدون افشای وجود حساب؛ لغو خودکار تمام نشست‌ها پس از تغییر/بازیابی رمز).
  - `POST /api/v1/auth/2fa/setup`، `POST /api/v1/auth/2fa/enable`، `POST /api/v1/auth/2fa/disable` (قفل اجباری 2FA برای `super_admin` و `org_admin` در Production).
  - `POST /api/v1/auth/invite/accept` (فعال‌سازی صرفاً با دعوت‌نامه سازمانی — ثبت‌نام آزاد غیرفعال است).
  - `GET /api/v1/auth/sso/providers` (آمادگی اتصال آینده به OIDC/SAML بدون ورود نمایشی).
  - `POST /api/v1/auth/bootstrap` + اسکریپت CLI `backend/scripts/bootstrap-super-admin.ts` (ایجاد اولین `super_admin` فقط با متغیر محیطی و قفل دائمی پس از ایجاد).

## ۲. حذف ایمیل هاردکدشده مدیر اولیه
- مقدار `davoodi.samyar@gmail.com` به‌طور کامل از `src/services/firebase/authService.ts`، `firestore.rules` و `storage.rules` حذف شد.

## ۳. RBAC واقعی، محدودیت سازمانی و مدیریت کارکنان
- `backend/src/common/rbac/rbac.constants.ts` و `backend/src/common/guards/auth.guards.ts`:
  - ماتریس مجوز ۶ نقش، جلوگیری از ارتقای غیرمجاز نقش (`org_admin` مجاز به تخصیص `super_admin` یا `org_admin` نیست)، بررسی محدوده شرکت/شعبه/واحد/دپارتمان و بررسی لحظه‌ای لغو نشست در Redis.
- `backend/src/modules/users/users.module.ts`:
  - فهرست کارکنان محدود به Scope، دریافت پروفایل با محافظت در برابر دسترسی مستقیم به سایر کاربران، تغییر نقش با لغو نشست قبلی، تغییر وضعیت همکاری و غیرفعال‌سازی فوری حساب، جلوگیری از حذف/تعلیق/تنزل **آخرین `super_admin` فعال**، دعوت‌نامه سازمانی، ورود گروهی (`bulk-import` حداکثر ۲۰۰ رکورد در هر دسته) و ثبت Audit Log برای تمام تغییرات.

## ۴. جداسازی کامل Demo از Production در فرانت‌اند
- `src/config/rbac.ts`: ماتریس ۶ نقش و `resolveIsolationFlags` (در `production` یا `dataSource=api` تمام امکانات Demo، `RoleSwitcher`، `Reset Demo`، `localStorage` و fallback نمایشی غیرفعال می‌شوند).
- `src/context/AuthContext.tsx`: نگه‌داری توکن دسترسی صرفاً در حافظه رم (هرگز در `localStorage`)، دریافت هویت واقعی از `/api/v1/auth/me`، پاک‌سازی کامل State و کش پس از خروج یا تغییر حساب، و نمایش خطای صریح هنگام قطعی سرور بدون Fallback به Demo.
- `src/components/auth/RouteGuard.tsx` و `src/components/auth/EnterpriseAuthModal.tsx`: محافظت مسیر و ورود/2FA/فراموشی رمز/فعال‌سازی دعوت‌نامه.
- `src/components/admin/RoleSwitcher.tsx`: در حالت Production یا API هیچ‌چیز رندر نمی‌کند.
- `src/components/admin/sections/AdminEmployeesSection.tsx`: رابط مدیریت واقعی کارکنان متصل به `/api/v1/users/*`.
- به‌روزرسانی `src/main.tsx`، `src/components/layout/AppShell.tsx`، `src/pages/AdminPage.tsx`، `src/pages/ProfilePage.tsx` و `src/App.tsx` (حذف وابستگی به `contentStore.activeRole` و حذف دکمه «بازگشت دستی به دمو» در حالت عملیاتی/API).

## ۵. نکات امنیتی و دفاع در برابر CSRF
- پراکسی معکوس Nginx مسیر `/api/` را هم‌دامنه (`same-origin`) ارائه می‌دهد و کوکی Refresh با پرچم‌های `HttpOnly; SameSite=Strict` ارسال می‌شود؛ درخواست‌های API نیز از هدر اختصاصی `X-Request-Id` استفاده می‌کنند.
- تمام تغییر نقش‌ها، دعوت‌نامه‌ها، ورودهای موفق/ناموفق، قفل حساب و تغییر وضعیت همکاری در `ActivityLog` (Append-Only) ثبت می‌شوند.

## ۶. محدودیت‌های واقعی محیط AI Studio
- کانتینر پیش‌نمایش AI Studio سرویس‌های **PostgreSQL 16** و **Redis 7** را اجرا نمی‌کند؛ بنابراین تست‌های واحد رمزنگاری، TOTP 2FA، RBAC، جداسازی Demo/Production، ورود/خروج/نشست و قطعی سرور با `npx tsx --test` به‌صورت آفلاین اجرا و تأیید شدند، اما اجرای End-to-End با دیتابیس واقعی و `prisma migrate deploy` نیازمند استقرار روی Linux VPS یا محیط CI دارای PostgreSQL/Redis است.
- ایجاد اولین `super_admin` در محیط واقعی باید یک‌بار از طریق `npm run bootstrap:super-admin` انجام و بلافاصله احراز هویت دومرحله‌ای (TOTP) فعال شود.
