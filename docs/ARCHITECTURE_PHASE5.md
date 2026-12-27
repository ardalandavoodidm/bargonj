# معماری فاز ۵ از ۸ — یادگیری، قابلیت‌های اجتماعی، اعلان‌ها، زمان‌بند و تحلیل داده

این سند معماری پیاده‌سازی‌شده برای عملیاتی‌سازی کامل ماژول‌های آموزشی، رقابتی، اعلان‌ها، صف‌های زمان‌بندی‌شده (BullMQ) و داشبورد تحلیلی **BARGONJ (بارگُنج)** بر بستر **NestJS + PostgreSQL (Prisma) + Redis** را مستند می‌کند.

## ۱. مدل‌های جدید و توسعه‌یافته دیتابیس
Migration افزوده: `backend/prisma/migrations/20261227020000_phase5_learning_social_analytics/migration.sql`

- **`UserProductKnowledge`**: نگهداری پروفایل دانشی واقعی هر کارمند به ازای هر محصول (`studied`، `viewCount`، `questionsAnswered`، `correctAnswers`، `attempts`، `accuracyPercent`، `masteryLevel`).
- **`LearningPathAssignment`**: تخصیص مسیر یادگیری براساس شرکت، شعبه، واحد، دپارتمان و سمت شغلی همراه با پیش‌نیاز، حدنصاب قبولی، سقف تلاش، مهلت و پرچم صدور گواهی.
- **`UserLearningPathEnrollment`**: ثبت وضعیت ثبت‌نام، بهترین نمره، تعداد تلاش و کد گواهی یکتا (`CERT-...`).
- **`LeaderboardSnapshot`**: ذخیره اسنپ‌شات ماندگار رتبه‌بندی‌های نهایی مسابقات و فصول لیگ.
- **`UserNotificationPreference`** و **`NotificationDeliveryLog`**: ترجیحات کانال اعلان، ساعات سکوت (`HH:MM`)، دسته‌بندی‌های غیرفعال و لاگ تحویل هر کانال.
- توسعه مدل‌های **`Competition` / `CompetitionParticipant` / `Duel` / `Team` / `LeagueSeason` / `LeagueMember` / `Campaign`** برای ایزوله‌سازی چندشرکتی (`companyId`)، تسویه اتمیک، قانون ارتقا/سقوط لیگ و جلوگیری از پرداخت تکراری جوایز (`prizeDistributedAt`، `rewardGrantedAt`، `prizeGrantedAt`، `settledAt`).

## ۲. قوانین دامنه‌ای و امنیتی سمت سرور
- **تفکیک قطعی مشاهده از تسلط واقعی** (`backend/src/common/phase5/learning-social.utils.ts`):
  - ثبت بازدید (`POST /learning/products/:productId/view`) صرفاً `viewCount` را افزایش می‌دهد.
  - سطح `mastered` فقط زمانی ثبت می‌شود که: `studied === true`، حداقل **۴ سؤال** پاسخ داده شده، دقت **۸۵٪ یا بالاتر** و حداقل **۲ تلاش** ثبت شده باشد.
- **مرور دوره‌ای (Spaced Repetition)** سمت سرور با فواصل `[1, 3, 7, 14, 30]` روز و بازنشانی به مرحله `0` در صورت پاسخ نادرست. خروجی `GET /learning/review-queue` از `sanitizeQuestionForClient` عبور می‌کند تا هیچ پاسخ صحیحی به فرانت‌اند نشت نکند.
- **مسابقات، دوئل‌ها و لیگ‌های واقعی**:
  - بدون هیچ رقیب یا همکار ساختگی در حالت Production/API.
  - ممنوعیت دوئل با خود و دوئل بین شرکت‌های مختلف.
  - رتبه‌بندی قطعی با قانون تساوی‌شکن: `score DESC` ← `accuracyPercent DESC` ← `totalTimeSeconds ASC` ← `joinedAt ASC`.
  - امتیاز دوئل فقط از `GameSession` تکمیل‌شده و متعلق به همان کاربر روی سرور خوانده می‌شود.
  - پرداخت جوایز با قفل اتمیک (`updateMany ... WHERE settledAt IS NULL`) و `referenceId` یکتا در `CoinTransaction` / `XpEventLedger` (جلوگیری از پرداخت تکراری).
- **اعلان‌ها و اتصال اختیاری به SMS / Email**:
  - کنترل کانال (`in_app`، `sms`، `email`)، دسته‌بندی‌های خاموش و ساعات سکوت با پشتیبانی از عبور از نیمه‌شب.
  - وب‌هوک‌های داخلی SMS/Email صرفاً از طریق متغیرهای محیطی فعال می‌شوند (`INTERNAL_SMS_WEBHOOK_URL` / `INTERNAL_EMAIL_WEBHOOK_URL`) و با `validateInternalWebhookUrl` در برابر SSRF (پروتکل‌های غیرمجاز، اعتبارنامه در URL و آدرس‌های متادیتای ابری) محافظت می‌شوند.
- **زمان‌بند BullMQ** (`SchedulerModule`):
  - با `ENABLE_SCHEDULED_JOBS=true` فعال می‌شود و کارهای یادآوری مرور، انقضای دوئل‌های بی‌پاسخ، تسویه لیگ‌های پایان‌یافته و غیرفعال‌سازی کمپین‌های منقضی‌شده را اجرا می‌کند.
- **تحلیل داده و خروجی گزارش** (`AnalyticsModule`):
  - محافظت‌شده با RBAC (`super_admin`, `org_admin`, `training_manager`, `approver`) و فیلتر مستأجر (`companyId`).
  - خروجی CSV و Excel (XLSX) با خنثی‌سازی Formula Injection و هدر `X-Content-Type-Options: nosniff`.

## ۳. راه‌اندازی روی سرور Linux VPS
پس از تنظیم `.env` براساس `backend/.env.production.example`:

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run build
```

> توجه: در محیط پیش‌نمایش AI Studio سرور PostgreSQL، Redis و BullMQ اجرا نمی‌شوند؛ منطق خالص فاز ۵ با آزمون‌های واحد آفلاین (`npx tsx --test`) تأیید شده است.
