# BARGONJ — فاز ۳ از ۸: اتصال کامل CMS، ساختار سازمانی چندشرکتی و ذخیره‌سازی مستقل فایل

این مستند تغییرات واقعی فاز ۳ را روی معماری مستقل فاز ۱ و احراز هویت/RBAC فاز ۲ ثبت می‌کند. **فاز ۴ آغاز نشده است.**

---

## ۱. ساختار سازمانی کامل و جداسازی Multi-Tenant
- **طرحواره و مهاجرت افزودنی PostgreSQL** (`backend/prisma/schema.prisma` و `backend/prisma/migrations/20261227000000_phase3_cms_org_storage/migration.sql`):
  - افزودن مدل‌های `Brand`، `Region`، `Department` (سلسله‌مراتبی با `parentId`)، `JobPosition` و `EmployeeTransferHistory`.
  - افزودن `companyId` به‌عنوان ستون جداسازی شرکت (Tenant) روی تمام موجودیت‌های CMS (`ProductCategory`، `Product`، `Question`، `LearningMaterial`، `LearningPath`، `ContentVersion`، `MediaAsset`، `SystemSetting`، `ActivityLog` و `ImportExportJob`).
  - افزودن ارتباط `managerUserId` (مدیر مستقیم) و `positionId` روی مدل `User`.
- **ماژول `OrganizationModule`** (`backend/src/modules/organization/organization.module.ts`):
  - CRUD کامل `/api/v1/org/*` برای شرکت‌ها، برندها، مناطق، شعب، دپارتمان‌ها، واحدها و سمت‌ها.
  - جابه‌جایی اتمیک کارمند (`POST /api/v1/org/transfers`) با ثبت هم‌زمان تاریخچه در `EmployeeTransferHistory` و `ActivityLog` و جلوگیری از انتخاب خود کاربر به‌عنوان مدیر مستقیم یا ارجاع بین‌شرکتی غیرمجاز.
  - درخت کامل سازمانی (`GET /api/v1/org/tree`) محدود به شرکت کاربر (به‌جز `super_admin`).

## ۲. سیستم مدیریت محتوا (CMS)، Workflow سخت‌گیرانه و تاریخچه نسخه‌ها
- **ابزارهای خالص حاکمیت محتوا** (`backend/src/common/cms/content-workflow.utils.ts`):
  - ماشین وضعیت `Draft → PendingReview → Approved → Published` به‌همراه `NeedsRevision` و `Archived`.
  - مسدودسازی انتشار مستقیم محتوای تأییدنشده (`Draft/PendingReview/NeedsRevision → Published`).
  - الزام توضیح اصلاحی هنگام بازگشت محتوا برای اصلاح (`NeedsRevision`).
  - الزام تأیید منبع محتوا پیش از تأیید/انتشار هنگام فعال بودن تنظیم `requireSourceVerification`.
  - بازگشت خودکار محتوای `Published/Approved` به `PendingReview` هنگام ویرایش.
  - کنترل هم‌زمانی خوش‌بینانه (`expectedVersion`) برای جلوگیری از بازنویسی هم‌زمان اطلاعات (`409 Conflict`).
  - Allowlist مرتب‌سازی (`sortBy`/`sortOrder`) و Pagination/Search/Filter سمت سرور.
- **ماژول‌های ارتقایافته**:
  - `CatalogModule` (`/api/v1/catalog/*`): CRUD کامل دسته‌بندی‌ها و محصولات، Workflow، تاریخچه نسخه و بازیابی (`restore`).
  - `QuestionsModule` (`/api/v1/questions/*`): CRUD کامل، کپی، اعتبارسنجی اجباری اتصال به محصول معتبر و فعال همان شرکت، `ON DELETE RESTRICT` در دیتابیس، Workflow، تاریخچه نسخه و بازیابی.
  - `LearningModule` (`/api/v1/learning/*`): CRUD درسنامه‌ها و مسیرهای یادگیری، Workflow و بازیابی نسخه.
  - `SettingsModule` (`/api/v1/settings/*`): تنظیمات شرکت‌محور (`companyId` + `scopeKey`) با ثبت Audit Log اتمیک.
  - `AuditModule` (`/api/v1/audit/*`): فیلتر و صفحه‌بندی گزارش فعالیت‌ها محدود به شرکت و مشاهده نسخه‌ها.
- **تراکنش‌های اتمیک**: در تمام عملیات ایجاد/ویرایش/تغییر وضعیت/بازیابی، خود رکورد، رکورد `ContentVersion` و `ActivityLog` در یک `prisma.$transaction` ثبت می‌شوند.

## ۳. ورود و خروج گروهی Excel و CSV
- **ابزار امن CSV** (`backend/src/common/transfer/csv-transfer.utils.ts`):
  - پارس RFC-4180 با حذف BOM، خروجی UTF-8 همراه با BOM برای نمایش درست فارسی در Excel و خنثی‌سازی Injection فرمول‌ها (`=`, `+`, `-`, `@`).
- **ماژول `ImportExportModule`** (`backend/src/modules/import-export/import-export.module.ts`):
  - ورود گروهی محصولات و سؤالات با CSV و XLSX (`exceljs`) همراه با اعتبارسنجی ردیف‌به‌ردیف، ثبت گزارش خطا در `ImportExportJob` و قرارگیری خودکار رکوردهای جدید در وضعیت `Draft`.
  - خروجی CSV/XLSX با هدر امن `X-Content-Type-Options: nosniff`.

## ۴. جایگزینی Firebase Storage با File Storage مستقل
- **امنیت فایل** (`backend/src/common/storage/file-security.utils.ts`):
  - تشخیص نوع واقعی فایل با بررسی Magic Bytes (JPEG, PNG, WebP, GIF, PDF, MP4, WebM, CSV, XLSX) و مسدودسازی صریح SVG، HTML، XML، JS، PHP و فایل‌های اجرایی.
  - نام‌گذاری امن UUID-محور، محدودسازی مسیر با `path.resolve` + `path.sep` (مسدودسازی Path Traversal) و لینک دانلود موقت امضاشده با HMAC-SHA256 (`timingSafeEqual`).
- **ماژول `StorageModule`** (`backend/src/modules/storage/storage.module.ts`):
  - معماری `StorageDriverAdapter` با درایور واقعی دیسک VPS (`local_vps`) و آماده اتصال به Object Storage خودمیزبان (`s3_compatible` / MinIO) از طریق متغیرهای محیطی.
  - بهینه‌سازی تصاویر به WebP و تولید Thumbnail ۴۰۰پیکسلی با `sharp` (با fallback صادقانه در صورت نبود باینری بومی).
  - استریم ویدئو با پشتیبانی HTTP `Range` (`206 Partial Content`)، کنترل دسترسی فایل‌های محرمانه و پاک‌سازی فایل‌های بلااستفاده (`POST /api/v1/storage/orphans/cleanup`).

## ۵. اتصال فرانت‌اند و حذف آپلود Firebase Storage
- `src/services/api/storageUploadClient.ts`: کلاینت مستقل آپلود XHR با درصد پیشرفت واقعی (`onProgress`) و ارسال توکن دسترسی فقط از حافظه رم.
- جایگزینی Firebase Storage در `src/components/admin/AdminProductDrawer.tsx` و `src/components/admin/AdminLearningDrawer.tsx`.
- افزودن بخش‌های `AdminOrganizationSection`، `AdminMediaSection` و `AdminCmsImportExportSection` به `src/pages/AdminPage.tsx`.
- به‌روزرسانی `src/hooks/app/useCmsDomainActions.ts` و `src/contracts/api.ts` برای نمایش موفقیت فقط پس از تأیید قطعی سرور در حالت `VITE_DATA_SOURCE=api`.

## ۶. محدودیت‌های واقعی محیط AI Studio
- سرویس‌های **PostgreSQL 16**، **Redis 7** و نصب باینری‌های بومی بک‌اند (`sharp`، `exceljs`، `prisma generate`) در کانتینر پیش‌نمایش AI Studio در دسترس نیستند؛ بنابراین تست‌های منطق Workflow، کنترل هم‌زمانی، جداسازی Multi-Tenant، بررسی Magic Bytes، Path Traversal، لینک امضاشده HMAC و پارس/خروجی CSV به‌صورت آفلاین با `npx tsx --test` اجرا شدند.
- پیش از اجرای زنده روی VPS، اجرای مراحل زیر الزامی است:
  `cd backend && npm install && npx prisma generate && npx prisma migrate deploy && npm run build`
