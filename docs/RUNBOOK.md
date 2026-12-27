# دفترچه عملیاتی، بازیابی بحران و رفع خطا (BARGONJ Runbook)

## ۱. اهداف بازیابی (RPO و RTO)
| معیار | هدف پیشنهادی | روش تحقق |
| --- | --- | --- |
| **RPO (حداکثر اتلاف داده قابل قبول)** | حداکثر **۲۴ ساعت** (قابل کاهش با افزایش فرکانس cron) | بکاپ روزانه رمزنگاری‌شده `scripts/backup.sh` با تأیید خودکار decrypt + همگام‌سازی خارج از VPS (`OFFSITE_BACKUP_TARGET`) |
| **RTO (حداکثر زمان بازیابی سرویس)** | حداکثر **۶۰ دقیقه** | بازیابی ایمیج با `scripts/rollback.sh` یا بازیابی دیتابیس و Storage با `scripts/restore.sh` |

## ۲. لاگ‌برداری و پایش سلامت
- **Nginx JSON Logging**: در `/var/log/nginx/bargonj.access.json.log` همراه با `request_id` (متصل به `X-Request-Id` بک‌اند).
- **Log Rotation**: سقف `max-size: 20m` و `max-file: 5` برای تمام سرویس‌ها.
- **Healthcheck جامع**:
  ```bash
  bash scripts/ops.sh health
  ```
  وضعیت سلامت کانتینرهای `postgres`, `redis`, `api`, `frontend`, `nginx`، پاسخ `live` و `ready` داخلی و HTTPS عمومی، روزهای باقی‌مانده از گواهی SSL و مصرف دیسک را بررسی می‌کند.

## ۳. تمرین بازیابی بحران (DR Drill) و Restore واقعی
هر ماه یک‌بار بازیابی را روی دیتابیس ایزوله آزمایش کنید:
```bash
cd /opt/bargonj
# حالت امن (بدون دست‌زدن به Production): بازیابی در bargonj_restore_verify + تست آرشیو storage.tar.gz
bash scripts/ops.sh restore /var/backups/bargonj/bargonj-backup-<TIMESTAMP>.tar.gz.enc

# تنها در بحران واقعی (بازگردانی دیتابیس و فایل‌های Storage در Production):
bash scripts/ops.sh restore /var/backups/bargonj/bargonj-backup-<TIMESTAMP>.tar.gz.enc --confirm-production-restore
```
> اسکریپت `restore.sh` در نبود فایل `.sha256` یا صفر بودن تعداد جدول‌های بازیابی‌شده با خطا متوقف می‌شود و گزارش موفقیت کاذب نمی‌دهد.

## ۴. Rollback پس از انتشار ناموفق
```bash
cd /opt/bargonj
bash scripts/ops.sh rollback
bash scripts/ops.sh health
```
اگر انتشار ناموفق شامل Migration برگشت‌ناپذیر دیتابیس بوده است، ابتدا بکاپ پیش از Deploy را طبق بند ۳ در دیتابیس ایزوله بررسی و سپس بازیابی کامل انجام دهید.

## ۵. تمدید و عیب‌یابی SSL
```bash
# صدور اولیه روی VPS جدید (Nginx با قالب bootstrap HTTP)
bash scripts/ops.sh ssl-init

# تمدید دوره‌ای و Reload ایمن Nginx
bash scripts/ops.sh ssl-renew
```

## ۶. راهنمای سریع رفع خطا (Troubleshooting)
| نشانه خطا | بررسی اولیه | راهکار |
| --- | --- | --- |
| خطای `502 Bad Gateway` در Nginx | `docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail=80 api` | بررسی سلامت `postgres` و `redis` و فایل `backend/.env.production` |
| عدم سلامت Redis (`NOAUTH`) | `docker compose -f docker-compose.yml -f docker-compose.prod.yml logs redis` | بررسی `REDIS_PASSWORD` بدون کاراکترهای رزروشده URL در `.env` |
| خطای `https_public_ready_failed` | `bash scripts/ops.sh ssl-renew` | اطمینان از صحت DNS دامنه `APP_DOMAIN` و باز بودن پورت `80/443` |
| خطای `403` روی `/api/docs` | رفتار عمدی امنیتی در Production | Swagger در Nginx عمومی مسدود است؛ برای بررسی محلی روی `ENABLE_SWAGGER=true` در محیط غیرعمومی استفاده کنید |
| پر شدن دیسک VPS | `du -sh /var/lib/docker /var/backups/bargonj` | اجرای `docker image prune -f` و بررسی `BACKUP_RETENTION_DAYS` |
| خطای `403 CSRF` روی درخواست‌های API | بررسی `CORS_ALLOWED_ORIGINS` | تطابق دقیق `https://${APP_DOMAIN}` در `backend/.env.production` |
