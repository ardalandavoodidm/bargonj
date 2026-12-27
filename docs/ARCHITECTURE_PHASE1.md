# BARGONJ — معماری آماده‌سازی Production (فاز ۱ از ۸)

این سند معماری مستقل و قابل استقرار روی **Linux VPS** پروژه **BARGONJ (بارگُنج)** را بدون وابستگی اجرایی به Google AI Studio و Firebase مستند می‌کند. **فاز ۲ هنوز آغاز نشده است.**

---

## ۱. نمای کلی معماری

```
[ Browser (React 19 + Vite + Tailwind v4, RTL) ]
                     │
               HTTPS / REST v1
                     ▼
            [ Nginx Reverse Proxy ]  (/deploy/nginx.conf)
          ┌──────────┴──────────┐
          ▼                     ▼
  [ Static dist/ ]      [ NestJS API v1 (/backend) ]
                        │   ├── Global Guards (Throttler, JWT HS256, Roles)
                        │   ├── Global Interceptors (X-Request-Id, Envelope)
                        │   ├── Global Exception Filter (Prisma + HTTP)
                        │   └── Swagger Docs (/api/docs — غیرفعال در Production)
                        │
              ┌─────────┴─────────┐
              ▼                   ▼
   [ PostgreSQL 16 ]         [ Redis 7 + BullMQ ]
   (Prisma ORM + UUID +      (Cache، Distributed Lock،
    Migrations + Indexes)     Queue و Background Jobs)
```

---

## ۲. ساختار پوشه‌های جدید و بازسازی‌شده

### فرانت‌اند (حفظ کامل طراحی، RTL و قابلیت‌ها)
- `src/config/environment.ts` — تفکیک محیط‌های `development`، `staging` و `production` و جلوگیری از فعال‌شدن `demo_local` در Production.
- `src/contracts/api.ts` — قرارداد مشترک پاسخ‌های استاندارد (`ApiSuccessResponse` / `ApiErrorResponse`) و مسیرهای نسخه‌بندی‌شده `/api/v1/*`.
- `src/contracts/validators.ts` — اعتبارسنجی Runtime بدون وابستگی خارجی برای Envelope، UUID، تاریخ ISO، URL امن و مدل‌های دامنه.
- `src/services/api/apiClient.ts` — کلاینت استاندارد REST با نگه‌داری توکن فقط در حافظه رم (هرگز در `localStorage`)، هدر `X-Request-Id`، مدیریت Timeout، Retry کنترل‌شده فقط روی `GET` و `Idempotency-Key`.
- `src/services/repositories/{types,apiRepository,repositoryFactory}.ts` — لایه Repository واقعی متصل به `/api/v1/*` بدون Mock Fallback در Production.
- `src/utils/appRoute.ts` — استخراج منطق مسیریابی Hash و تولید شناسه از `src/App.tsx`.
- `src/hooks/app/useCmsDomainActions.ts` و `src/hooks/app/useQaPilotDomainActions.ts` — انتقال عملیات تجاری CMS و QA/Pilot به هوک‌های مستقل.

### بک‌اند مستقل (`backend/`)
بک‌اند در پوشه مجزا با `package.json` و `tsconfig.json` مستقل (`strict: true`) نگهداری می‌شود تا باندل مرورگر سنگین نشود:
- `src/common/env/env.schema.ts` — اعتبارسنجی متغیرهای محیطی با Zod و Fail-Fast در `staging` و `production`.
- `src/common/guards/auth.guards.ts` — `JwtAuthGuard` (تأیید امضای HS256 با `timingSafeEqual`، بررسی `exp/nbf/iss/aud`) و `RolesGuard` مبتنی بر RBAC.
- `src/common/filters/global-exception.filter.ts` — تبدیل متمرکز خطاهای HTTP، Validation و Prisma (`P2002`, `P2025`, `P2003`) به ساختار استاندارد خطا.
- `src/common/interceptors/http.interceptors.ts` — `RequestIdInterceptor` و `ResponseEnvelopeInterceptor`.
- `src/infrastructure/prisma/prisma.module.ts` — اتصال چرخه حیات و Health Check برای PostgreSQL.
- `src/infrastructure/redis/redis.module.ts` — Cache با Prefix، حذف دسته‌ای با `SCAN`، قفل توزیع‌شده و Health Check.
- `src/infrastructure/queue/{queue.constants,queue.module}.ts` — صف‌های BullMQ (`notifications`, `leaderboards`, `analytics`, `migration`, `audit`) و Workerهای پس‌زمینه.
- ماژول‌های دامنه (`src/modules/`):
  - `health` (`GET /api/v1/health`, `/live`, `/ready`)
  - `users` (`GET /api/v1/users/me`, لیست صفحه‌بندی‌شده، تغییر نقش ادمین)
  - `catalog` (دسته‌بندی‌های Cacheشده در Redis، محصولات با فیلتر حاکمیت انتشار و ثبت `ContentVersion`)
  - `questions` (بانک سؤال و انتقال وضعیت با ثبت تاریخچه نسخه)
  - `learning` (پیشرفت کاربر و `GET /api/v1/learning/weekly-summary` منطبق با هفته شنبه تا جمعه)
  - `gamification` (کیف‌پول، دفتر کل Append-Only، تبدیل جایزه اتمیک و Idempotent)
  - `competitions` (مسابقات، دوئل‌ها، کمپین‌ها و لیدربورد Cacheشده در Redis)
  - `qa-pilot` (بازخوردها، سناریوهای UAT، پیکربندی پایلوت و تصمیمات Rollout)
  - `audit` (لاگ‌های تغییرناپذیر ممیزی)
  - `migration` (گزارش‌های تغییرناپذیر مهاجرت از Firebase)

---

## ۳. مدل داده PostgreSQL و Prisma

- فایل طرحواره: `backend/prisma/schema.prisma`
- مهاجرت اولیه نسخه‌بندی‌شده: `backend/prisma/migrations/20261226000000_init_bargonj/migration.sql`
- تمام کلیدهای اصلی **UUID** (`@db.Uuid`) هستند و فیلد **`legacyId`** منحصربه‌فرد برای مهاجرت بدون تکرار از Firebase قرار دارد.
- اطلاعات حساس کاربر (ایمیل، موبایل، کد پرسنلی، هش رمز) در جدول مجزای `UserPrivateInfo` (رابطه ۱ به ۱) جدا شده است.
- جداول `CoinTransaction`، `XpEventLedger`، `ContentVersion`، `ActivityLog` و `MigrationReport` به‌صورت **Append-Only** طراحی شده‌اند و کلیدهای `referenceId` یکتا برای Idempotency دارند.
- ایندکس‌های ترکیبی روی الگوهای پرتکرار (`contentStatus + isArchived + updatedAt`, `userId + nextReviewAt`, `userId + createdAt`, `competitionId + score`, `userId + isRead + createdAt`) تعریف شده‌اند.

---

## ۴. مسیر امن مهاجرت از Firebase به PostgreSQL

اسکریپت `backend/scripts/migrate-firebase-to-postgres.ts`:
1. روی Firestore **فقط عملیات خواندن (`.get()`)** انجام می‌دهد و هیچ داده‌ای را تغییر یا حذف نمی‌کند.
2. به‌صورت پیش‌فرض در حالت **`--dry-run`** اجرا می‌شود و برای نوشتن در PostgreSQL نیازمند پرچم صریح **`--confirm`** است.
3. از فایل Export آفلاین هم پشتیبانی می‌کند (`--source-export export.json`).
4. بر پایه `legacyId` به‌صورت **Upsert** اجرا می‌شود تا در اجرای مجدد رکورد تکراری ساخته نشود.
5. چک‌سام **SHA-256** ورودی و گزارش نهایی را در جدول `MigrationReport` ثبت می‌کند.

نمونه اجرا روی Linux VPS:
```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
# پیش‌بررسی امن (بدون نوشتن در دیتابیس)
npm run migrate:firebase -- --dry-run --firestore-db ai-studio-remixmaziarbazi-1d94dc0a-ab8c-4e0e-a480-cc41372310fd
# اجرای واقعی پس از تأیید پیش‌بررسی
npm run migrate:firebase -- --confirm --firestore-db ai-studio-remixmaziarbazi-1d94dc0a-ab8c-4e0e-a480-cc41372310fd
```

---

## ۵. تفکیک محیط‌ها و استقرار روی Linux VPS

فایل‌های الگو:
- فرانت‌اند: `.env.example` (متغیرهای `VITE_APP_ENV`, `VITE_DATA_SOURCE`, `VITE_API_BASE_URL`, `VITE_API_TIMEOUT_MS`, `VITE_ALLOW_DEMO_FALLBACK`)
- بک‌اند: `backend/.env.development.example`، `backend/.env.staging.example`، `backend/.env.production.example`
- کانتینرها: `docker-compose.yml` (PostgreSQL 16 + Redis 7 + NestJS API غیرروت + Nginx)
- پراکسی معکوس و کش فایل‌های استاتیک: `deploy/nginx.conf`

---

## ۶. محدودیت‌های واقعی محیط Google AI Studio

- در کانتینر **Google AI Studio** امکان اجرای سرویس‌های پس‌زمینه **PostgreSQL 16** و **Redis 7** وجود ندارد؛ بنابراین پیش‌نمایش توسعه در پورت `3000` همچنان با حالت `development / demo_local` کار می‌کند تا طراحی و قابلیت‌های قبلی حفظ شوند.
- نصب پکیج‌های مستقل `backend/node_modules`، اجرای `prisma generate`، اجرای `prisma migrate deploy`، بیلد و اجرای NestJS روی **Linux VPS** یا CI/CD واقعی انجام می‌شود.
- سرویس‌های قدیمی `src/services/firebase/` تا پایان مهاجرت کامل و تأیید Cutover دست‌نخورده باقی مانده‌اند تا سازگاری پیش‌نمایش حفظ شود.

---

## ۷. مرز فازها
این پیاده‌سازی دقیقاً در محدوده **فاز ۱ از ۸** متوقف شده است. قابلیت‌های فاز ۲ (مانند پیاده‌سازی کامل Auth/SSO اختصاصی، Refresh Token Rotation، آپلود Object Storage/MinIO و اتصال نهایی تمام صفحات فرانت‌اند به اندپوینت‌های NestJS پس از Cutover) در فازهای بعدی انجام خواهد شد.
