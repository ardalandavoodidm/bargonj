# راهنمای استقرار Production پروژه BARGONJ روی Linux VPS

این راهنما مراحل کامل **اولین نصب**، **صدور و تمدید خودکار SSL**، **به‌روزرسانی نسخه‌ها**، **Rollback** و **پشتیبان‌گیری** پروژه **بارگُنج (BARGONJ)** روی سرور لینوکس (Ubuntu 22.04/24.04 LTS یا Debian 12) را شرح می‌دهد.

## ۱. پیش‌نیازهای سرور و Lockfileها
- **Node.js**: نسخه استاندارد `22.14.0` (ثبت‌شده در `.nvmrc` و `engines` در `package.json` و `backend/package.json`).
- **Docker Engine** `>= 26` و **Docker Compose v2**.
- **حداقل منابع پیشنهادی**: 4 vCPU، 8 GB RAM، 80 GB SSD.
- رکورد DNS نوع `A` دامنه `APP_DOMAIN` متصل به IP عمومی VPS.
- **ایجاد Lockfile معتبر (قبل از اولین Build در CI یا VPS):**
  ```bash
  npm install --package-lock-only
  (cd backend && npm install --package-lock-only)
  git add package-lock.json backend/package-lock.json
  ```

## ۲. امن‌سازی اولیه Linux VPS
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ufw fail2ban unattended-upgrades curl openssl rclone
sudo adduser --disabled-password --gecos "" bargonj
sudo usermod -aG sudo,docker bargonj

sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo systemctl enable --now fail2ban
```
> سرویس‌های `postgres` و `redis` روی شبکه داخلی `bargonj_data` (`internal: true`) اجرا می‌شوند و هیچ پورتی به Host یا اینترنت باز نمی‌کنند.

## ۳. آماده‌سازی فایل‌های محیطی و اسرار
```bash
sudo mkdir -p /opt/bargonj /var/backups/bargonj
sudo chown -R bargonj:bargonj /opt/bargonj /var/backups/bargonj
sudo chmod 700 /var/backups/bargonj
cd /opt/bargonj

cp .env.example .env
cp backend/.env.production.example backend/.env.production
chmod 600 .env backend/.env.production
```
برای تولید اسرار تصادفی امن (بدون کاراکترهای رزروشده URL برای پسورد PostgreSQL و Redis):
```bash
openssl rand -hex 32   # برای JWT_SECRET، AUTH_ENCRYPTION_KEY، STORAGE_SIGNING_SECRET و BACKUP_ENCRYPTION_KEY
openssl rand -hex 24   # برای POSTGRES_PASSWORD و REDIS_PASSWORD (URL-safe)
openssl rand -hex 24   # برای SUPER_ADMIN_BOOTSTRAP_TOKEN (موقت برای ساخت مدیر اول)
```

## ۴. اولین نصب (جدا از به‌روزرسانی‌های بعدی)
```bash
chmod +x scripts/*.sh
bash scripts/ops.sh install
```
اسکریپت `install.sh` به‌ترتیب:
1. نبود مقدار Placeholder در `.env` و `backend/.env.production` را بررسی می‌کند.
2. ایمیج‌های `frontend`، `api` (runtime بدون Root) و `migrator` (آفلاین با Prisma CLI و `scripts/`) را می‌سازد.
3. `postgres` و `redis` را بالا آورده و منتظر `healthy` شدن آن‌ها می‌ماند.
4. `prisma migrate deploy` را با کانتینر آفلاین `migrator` اجرا می‌کند.
5. `api` و `frontend` را راه‌اندازی می‌کند.
6. از طریق `scripts/ssl-init.sh` ابتدا Nginx را با قالب موقت HTTP بالا آورده، گواهی Let's Encrypt را با روش webroot صادر می‌کند و سپس قالب HTTPS را فعال می‌کند.

## ۵. ساخت امن اولین Super Admin
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile ops \
  run --rm migrator npm run bootstrap:super-admin
```
پس از ساخت مدیر ارشد اول، مقدار `SUPER_ADMIN_BOOTSTRAP_TOKEN` را از `backend/.env.production` پاک کرده و `api` را ری‌استارت کنید.

## ۶. به‌روزرسانی نسخه‌های بعدی (Rolling Update)
```bash
cd /opt/bargonj
git fetch origin main && git checkout <APPROVED_COMMIT_SHA>
bash scripts/ops.sh deploy
```
این اسکریپت قبل از بیلد جدید، بکاپ رمزنگاری‌شده و تأییدشده می‌گیرد، ایمیج‌های قبلی را با تگ `:prev` برای Rollback نگه می‌دارد، Migrationها را با `migrator` آفلاین اجرا می‌کند و در پایان سلامت کانتینرها و HTTPS را بررسی می‌کند.

## ۷. زمان‌بندی Cron برای SSL، Backup و پایش سلامت
```cron
# تمدید خودکار SSL + Reload ایمن Nginx (دو بار در روز)
17 3,15 * * * cd /opt/bargonj && bash scripts/ops.sh ssl-renew >> /var/log/bargonj-ssl.log 2>&1

# بکاپ روزانه رمزنگاری‌شده (PostgreSQL + Storage + تأیید SHA-256) ساعت ۰۲:۳۰ UTC
30 2 * * * cd /opt/bargonj && bash scripts/ops.sh backup >> /var/log/bargonj-backup.log 2>&1

# بررسی سلامت کانتینرها، Ready/Live، انقضای SSL و دیسک هر ۵ دقیقه
*/5 * * * * cd /opt/bargonj && bash scripts/ops.sh health --quiet
```

## ۸. یادداشت درباره CI/CD و رازهای موردنیاز GitHub
در `.github/workflows/ci-cd.yml`:
- شاخه `staging` از رازهای `STAGING_SSH_HOST`, `STAGING_SSH_USER`, `STAGING_SSH_KEY` (و اختیاری `STAGING_DEPLOY_PATH`) استفاده می‌کند.
- شاخه `main` علاوه بر گیت تأیید دستی (`environment: production`) از رازهای `PROD_SSH_HOST`, `PROD_SSH_USER`, `PROD_SSH_KEY` استفاده می‌کند.
- اگر رازهای SSH تنظیم نشده باشند، جاب Deploy با خطای صریح متوقف می‌شود و گزارش موفقیت کاذب نمی‌دهد.

> **یادداشت صادقانه اعتبارسنجی:** ابزار Docker و دسترسی به Registry در محیط ساخت حاضر موجود نبوده‌اند؛ بنابراین اجرای نهایی `npm install --package-lock-only`، `docker compose build`، صدور گواهی SSL و استقرار زنده باید روی CI/Linux VPS واقعی انجام شود.
