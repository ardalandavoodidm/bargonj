# معماری فاز ۴ از ۸ — موتور بازی و گیمیفیکیشن سمت سرور (BARGONJ)

این سند معماری انتقال کامل منطق بازی‌ها، زمان‌بندی، نمره‌دهی، سولی‌کوین، XP، نشان‌ها، مأموریت‌ها، پیوستگی (Streak) و پاداش‌ها به بک‌اند NestJS و PostgreSQL را تشریح می‌کند.

## ۱. اهداف محقق‌شده

- **موتور بازی سمت سرور (`GamesModule`):**
  - انتخاب سؤالات واجد شرایط (`Published`، تأیید منبع، غیرآرشیو و هم‌شرکت) روی سرور.
  - ایجاد `GameSession` همراه با `Idempotency-Key` و قفل کردن اسنپ‌شات نسخه سؤال‌ها در `GameSessionQuestion` تا ویرایش هم‌زمان CMS باعث اختلال در آزمون فعال نشود.
  - **عدم افشای پاسخ قبل از ثبت:** تابع `sanitizeQuestionForClient` فیلدهای `correctAnswer`، `correctOptionIds`، `matchingPairs[].match` و `explanation` را پیش از ارسال به کلاینت کاملاً حذف می‌کند و گزینه‌های تطبیقی را به‌صورت تصادفی‌سازی‌شده ارسال می‌نماید.
  - پشتیبانی کامل از **هر ۵ نوع سؤال موجود:** `multiple_choice`، `true_false`، `select_all`، `matching` و `fill_blank` (با نرمال‌سازی حروف فارسی/عربی و نیم‌فاصله).
  - **زمان‌بندی و نمره‌دهی کاملاً مبتنی بر ساعت سرور:** زمان سپری‌شده صرفاً از تفاضل `submittedAt - servedAt` سرور محاسبه می‌شود، مهلت پاسخ با تلرانس محدود شبکه (`networkGraceSeconds`) بررسی می‌شود و امتیاز سرعت (`speedBonus`) برای پاسخ‌های نادرست یا منقضی‌شده دقیقاً صفر است.
  - **مدیریت قطع اتصال و بازی نیمه‌تمام:** مسیرهای `GET /games/sessions/active`، `GET /games/sessions/:id` و `POST /games/sessions/:id/abandon` امکان ازسرگیری یا لغو امن نشست‌های نیمه‌تمام و انقضای خودکار نشست‌های معوق را فراهم می‌کنند.

- **حاکمیت اقتصادی و دفترکل غیرقابل‌ویرایش (`GamificationModule`):**
  - **نسخه‌بندی قوانین امتیازدهی:** جدول `ScoringRuleVersion` قوانین امتیازدهی هر نشست را در لحظه شروع قفل می‌کند تا تغییر قوانین آینده روی نتایج تاریخی اثر نگذارد.
  - **دفتر تراکنش غیرقابل‌ویرایش (Append-Only):** جداول `CoinTransaction` و `XpEventLedger` علاوه بر یکتایی `referenceId`، در سطح PostgreSQL دارای تریگر `prevent_ledger_mutation` برای جلوگیری مطلق از `UPDATE` و `DELETE` هستند.
  - **جلوگیری از موجودی منفی و Race Condition:**
    - قید `CHECK ("coinBalance" >= 0)` و `CHECK ("totalXp" >= 0)` در دیتابیس.
    - کسر اتمیک شرطی (`updateMany` با شرط `coinBalance >= coinCost` و `stockRemaining > 0`) هنگام دریافت جایزه.
    - قفل اتمیک `rewardGrantedAt IS NULL` هنگام اتمام نشست بازی برای جلوگیری از ثبت چندباره XP/سولی‌کوین در درخواست‌های هم‌زمان.
  - **گردش‌کار کامل دریافت جایزه:** وضعیت‌های `PENDING_FULFILLMENT` → `APPROVED` → `FULFILLED` و مسیر `REJECTED`/`CANCELLED` با اجبار ثبت علت، بازگشت اتمیک سولی‌کوین (`REDEMPTION_REFUND`) و بازیابی موجودی انبار.
  - **گزارش تطبیق کیف پول:** مسیر `POST /gamification/reconcile` جمع جبری دفتر تراکنش‌ها و رویدادهای XP را با موجودی ذخیره‌شده تمام کاربران مقایسه کرده و گزارش `WalletReconciliationReport` ثبت می‌کند.
  - **غیرفعال‌سازی پاداش‌های واقعی:** فلگ محیطی `REAL_REWARDS_ENABLED=false` و فیلد `ScoringRuleVersion.realRewardsEnabled=false` به‌صورت پیش‌فرض هر دو پاداش‌های واقعی را تا تأیید نهایی امنیت و مالی مسدود نگه می‌دارند.

## ۲. تغییرات ضروری ناشی از رفع نقص امنیتی

1. **حذف اعتماد به زمان و نمره کلاینت:** در نسخه پیش‌نمایش محلی، نمره و زمان پاسخ روی مرورگر محاسبه می‌شد؛ در حالت عملیاتی (`api`)، محاسبه نمره، زمان و تخصیص پاداش صرفاً روی سرور انجام می‌شود و ارسال نتیجه دستی از کلاینت مسدود است.
2. **افزودن کلید یکتایی در تمام عملیات حساس:** `GameSession.idempotencyKey`، یکتایی `(userId, dailyChallengeKey)`، یکتایی `(sessionId, questionId)` در `GameAnswer` و `referenceId` یکتا در `CoinTransaction` و `XpEventLedger`.
3. **جلوگیری از تغییر قوانین تاریخی:** ذخیره شناسه `scoringRuleVersionId` روی هر نشست و هر تراکنش.

## ۳. استقرار روی Linux VPS

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run build
```

> **محدودیت محیط پیش‌نمایش AI Studio:** PostgreSQL 16، Redis 7 و `prisma generate` در کانتینر پیش‌نمایش اجرا نمی‌شوند؛ بنابراین تست‌های واحد موتور بازی، امن‌سازی داده، زمان‌بندی، Idempotency و تطبیق دفترکل به‌صورت آفلاین روی توابع خالص اجرا و تأیید شده‌اند.
