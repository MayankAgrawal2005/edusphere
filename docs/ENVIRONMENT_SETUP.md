# Environment Setup & External Credentials Guide

Never commit `.env` files or real credentials to Git.

## 1. Supabase Cloud (PostgreSQL + Storage)
1. Create a project at https://supabase.com/dashboard.
2. Go to **Project Settings → Database → Connection string**:
   - **`DATABASE_URL`**: Select **Transaction pooler** (port `6543`, append `?pgbouncer=true&sslmode=require&connection_limit=5`).
   - **`DIRECT_URL`**: Select **Session pooler** or **Direct connection** (port `5432`, append `?sslmode=require`).
   - Optional CA cert: Download the Supabase SSL Root Certificate and set `DATABASE_CA_CERT_PATH` if using `sslmode=verify-full`.
3. Go to **Project Settings → API**:
   - **`SUPABASE_URL`**: Project URL (`https://<ref>.supabase.co`).
   - **`SUPABASE_SERVICE_ROLE_KEY`**: `service_role` secret key (backend only; never expose to frontend).
4. Go to **Storage → Buckets**:
   - Create public bucket `course-thumbnails` (`SUPABASE_PUBLIC_BUCKET`).
   - Create private bucket `learning-assets` (`SUPABASE_PRIVATE_BUCKET`).

## 2. Razorpay Test Mode (INR Payments)
1. Sign in to https://dashboard.razorpay.com and switch to **Test Mode**.
2. Go to **Account & Settings → API Keys → Generate Test Key**:
   - **`RAZORPAY_KEY_ID`** (`rzp_test_...`) — also set `NEXT_PUBLIC_RAZORPAY_KEY_ID` in `apps/frontend/.env.local`.
   - **`RAZORPAY_KEY_SECRET`** (backend only).
3. Go to **Webhooks → Add New Webhook** (`<BACKEND_URL>/api/v1/webhooks/razorpay`) and set **`RAZORPAY_WEBHOOK_SECRET`**.

## 3. Brevo Email Delivery (Optional)
1. Sign up at https://www.brevo.com (Free tier).
2. Go to **SMTP & API → API Keys → Generate a new API key** → **`BREVO_API_KEY`**.
3. Keep `EMAIL_MODE=sandbox` for safe local/demo testing; set `EMAIL_MODE=live` and `EMAIL_TEST_RECIPIENT` to test real delivery to your own inbox.

## 4. Upstash Redis (Optional for Cloud Queueing)
1. Create a free Redis database at https://console.upstash.com.
2. Copy the `rediss://...` connection string into **`REDIS_URL`**.
3. If omitted, EduSphere safely persists background jobs in PostgreSQL `OutboxEvent` and drains them periodically.

## 5. Internal Secrets
Generate strong random 32+ character strings for:
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `COOKIE_SECRET`
- `INTERNAL_SERVICE_TOKEN` (must match between `apps/backend/.env` and `services/python/.env`)
