# Vercel Frontend Deployment Guide

1. Import the EduSphere repository in Vercel and set **Root Directory** to `apps/frontend`.
2. **Install Command**: `npm install` (run from monorepo root if needed, or configure Vercel monorepo root).
3. **Build Command**: `npm run build`
4. **Environment Variables**:
   - `NEXT_PUBLIC_APP_NAME=EduSphere`
   - `NEXT_PUBLIC_APP_URL=https://<your-vercel-domain>`
   - `NEXT_PUBLIC_API_BASE_URL=/api/v1`
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_...`
   - `API_UPSTREAM_URL=https://<your-render-backend>.onrender.com`
5. Because `next.config.ts` proxies `/api/v1/*` to `API_UPSTREAM_URL`, `HttpOnly` authentication cookies remain same-origin on Vercel.
