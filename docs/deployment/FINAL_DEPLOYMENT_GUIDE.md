# EduSphere — Final Production Deployment Guide (Render Free + Vercel Hobby)

> **Important:** EduSphere is an educational demonstration LMS using Razorpay **Test Mode** (`RAZORPAY_MODE=test`), Supabase Cloud PostgreSQL & Storage, and Upstash Redis Free. Never enable live payments or commit credentials.

---

## 1. Pre-Deployment Database & Security Checklist (Run Locally First)

1. **Apply pending Prisma migrations safely (never use `prisma migrate reset`):**
   ```bash
   cd apps/backend
   npx prisma migrate deploy
   npx prisma migrate status
   ```
2. **Rotate weak demo passwords before exposing the app publicly:**
   ```bash
   # In PowerShell (do not echo or commit passwords):
   $env:NEW_ADMIN_PASSWORD = "<strong-12+-char-admin-password>"
   $env:NEW_STAFF_PASSWORD = "<strong-12+-char-staff-password>"
   npx tsx scripts/rotate-demo-passwords.ts
   ```
3. **Verify `ENABLE_DEMO_SEED=false` in production** so startup never resets or recreates demo credentials.

---

## 2. Render Free Docker Web Service (Backend + FastAPI + Worker)

Create a **Web Service** on Render connected to `https://github.com/MayankAgrawal2005/edusphere.git` (`main` branch):

- **Runtime:** `Docker`
- **Dockerfile Path:** `./apps/backend/Dockerfile.render`
- **Docker Build Context:** `.` (repository root)
- **Plan:** `Free` (512 MB RAM; `NODE_OPTIONS=--max-old-space-size=192` + single-worker Uvicorn)
- **Health Check Path:** `/health`

### Secret File Setup (Supabase TLS Certificate)
In Render Dashboard -> **Secret Files** -> **Add Secret File**:
- **Filename:** `/etc/secrets/prod-ca-2021.crt`
- **Contents:** Paste the contents of local `apps/backend/certs/prod-ca-2021.crt`.

### Required Render Environment Variables
```env
NODE_ENV=production
APP_TIMEZONE=Asia/Kolkata
LOG_LEVEL=info
ENABLE_DEMO_SEED=false

DATABASE_URL=<supabase-session-pooler-5432-url>
DIRECT_URL=<supabase-session-pooler-5432-url>
DATABASE_CA_CERT_PATH=/etc/secrets/prod-ca-2021.crt

REDIS_URL=<upstash-rediss-url>

JWT_ACCESS_SECRET=<random-64-char-hex>
JWT_REFRESH_SECRET=<random-64-char-hex>
COOKIE_SECRET=<random-64-char-hex>
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d

SUPABASE_URL=<supabase-project-url>
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
SUPABASE_PUBLIC_BUCKET=course-thumbnails
SUPABASE_PRIVATE_BUCKET=learning-assets

BREVO_API_KEY=<brevo-api-key>
BREVO_SENDER_EMAIL=<verified-brevo-sender>
BREVO_SENDER_NAME=EduSphere
EMAIL_MODE=live

RAZORPAY_KEY_ID=<rzp_test_key_id>
RAZORPAY_KEY_SECRET=<rzp_test_key_secret>
RAZORPAY_WEBHOOK_SECRET=<edusphere-webhook-secret>
RAZORPAY_MODE=test

PYTHON_SERVICE_URL=http://127.0.0.1:8000
INTERNAL_SERVICE_TOKEN=<random-64-char-hex>

FRONTEND_URL=https://YOUR-VERCEL-PROJECT.vercel.app
BACKEND_URL=https://YOUR-RENDER-SERVICE.onrender.com
CORS_ORIGINS=https://YOUR-VERCEL-PROJECT.vercel.app
```

> **Note on Render Free Sleep:** Free-tier web services spin down after 15 minutes of inactivity. Cold starts may take 30–60 seconds, and BullMQ background jobs (e.g., queued emails) pause while the container sleeps and resume automatically on wake-up.

---

## 3. Vercel Hobby Frontend Deployment (Next.js Monorepo)

Create a **Project** on Vercel connected to `https://github.com/MayankAgrawal2005/edusphere.git`:

- **Framework Preset:** `Next.js`
- **Root Directory:** `apps/frontend`
- **Install Command:** `npm ci --prefix ../..` (or leave default if Vercel detects root workspace; if needed use `cd ../.. && npm ci`)
- **Build Command:** `cd ../.. && npm run build:shared && npm run build:frontend`
- **Output Directory:** `.next` (default for Next.js)

### Required Vercel Environment Variables
```env
API_UPSTREAM_URL=https://YOUR-RENDER-SERVICE.onrender.com
NEXT_PUBLIC_API_BASE_URL=/api/v1
NEXT_PUBLIC_APP_NAME=EduSphere
NEXT_PUBLIC_APP_URL=https://YOUR-VERCEL-PROJECT.vercel.app
```
> **Security:** Never add `RAZORPAY_KEY_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_*`, `BREVO_API_KEY`, or `REDIS_URL` to Vercel. `NEXT_PUBLIC_RAZORPAY_KEY_ID` is not required because `/api/v1/payments/razorpay/order` returns the public test `keyId` dynamically.

---

## 4. Razorpay Test Mode Webhook Setup

1. Open **Razorpay Dashboard (Test Mode)** -> **Developers -> Webhooks -> Add New Webhook**.
2. **Webhook URL:** `https://YOUR-RENDER-SERVICE.onrender.com/api/v1/webhooks/razorpay`
3. **Secret:** Generate a new EduSphere-specific secret and set it as `RAZORPAY_WEBHOOK_SECRET` on Render.
4. **Active Events:** `payment.captured`, `payment.failed`.
5. **Project Isolation:** The backend verifies `x-razorpay-signature` over the raw request body, deduplicates via `PaymentWebhookEvent.eventId`, and ignores any `order_id` not present in EduSphere's `PaymentOrder` table so shared test credentials never interfere with other projects.

---

## 5. Backup, Recovery & Rollback

- **Logical Database Backup (Trusted Local Terminal):**
  ```bash
  pg_dump "$DIRECT_URL" --format=custom --no-owner --no-acl -f edusphere_backup_$(date +%Y%m%d).dump
  ```
- **Isolated Restore Verification:** Restore only into a separate staging/local database (`pg_restore -d "$STAGING_DATABASE_URL" edusphere_backup_YYYYMMDD.dump`), **never** over the primary Supabase database.
- **Failed Outbox Job Recovery:** View dead-letter/failed jobs in `/admin/failed-jobs` and click **Retry Job** (`POST /api/v1/admin/failed-jobs/:id/retry`).
- **Production Rollback:** In Render / Vercel dashboards, promote the previous successful deployment (`Rollback`), and revert non-destructive code via `git revert <commit>`.

---

## 6. Post-Deployment Smoke Checks
1. `GET https://YOUR-RENDER-SERVICE.onrender.com/health` -> `200 OK`
2. `GET https://YOUR-RENDER-SERVICE.onrender.com/ready` -> `database: connected`, `redis: connected`, `python: ok`
3. `GET https://YOUR-VERCEL-PROJECT.vercel.app/` -> `200 OK`
4. Sign in, open `/courses`, verify `/api/v1/courses` proxies through Vercel without CORS/cookie issues.
5. Verify Razorpay Test Mode checkout modal opens and completes enrollment.
