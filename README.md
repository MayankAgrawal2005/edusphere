# EduSphere — Learning Management, Course Authoring & Assessment Platform

EduSphere is a full-stack, multi-role Learning Management System built with **Next.js (App Router)**, **Express.js + Prisma + Supabase PostgreSQL**, and a **Python FastAPI** deterministic grading and learning analytics service.

## Five User Roles
1. **LEARNER**: Browse catalog, enroll in free or Razorpay test-mode paid courses, complete sequential/prerequisite-gated lessons, take timed assessments, submit assignments, view rubric feedback, download QR-verified PDF certificates, and export `.ics` calendar deadlines.
2. **INSTRUCTOR**: Monitor assigned courses, view cohort progress charts and transparent rule-based at-risk learner indicators, and review/grade submissions.
3. **COURSE_AUTHOR**: Create draft courses, build topic/lesson curricula, validate question-bank CSVs, and submit courses for administrator review.
4. **ASSESSOR**: Evaluate pending assignment submissions using weighted rubrics (calculated via Python FastAPI) and resolve re-evaluation requests with full grading history.
5. **ADMIN**: Manage users, invite staff, assign course staff, approve/request-changes/archive courses, inspect integration activity, retry failed outbox jobs, and review audit logs.

## Architecture
- `apps/frontend`: Next.js 15 App Router, React 19, TypeScript strict mode, Tailwind CSS, TanStack Query, React Hook Form + Zod, Sonner, Recharts. Same-origin `/api/v1/*` proxy rewrite to Express.
- `apps/backend`: Express.js, TypeScript, Prisma ORM (Supabase Cloud PostgreSQL), Pino structured logging, centralized business error handler, PDFKit + QRCode, Razorpay Test Mode, Brevo HTTPS API, Supabase Storage, PostgreSQL Outbox worker.
- `services/python`: FastAPI, Pydantic, `Decimal`-based deterministic MCQ & rubric grading, CSV validation & formula-injection sanitization, and deterministic learning analytics.
- `packages/shared`: Shared error codes, role types, INR paise formatting, and `Asia/Kolkata` (IST) date helpers.

## Quick Local Setup
1. Copy environment templates:
   - `apps/backend/.env.example` → `apps/backend/.env`
   - `apps/frontend/.env.example` → `apps/frontend/.env.local`
   - `services/python/.env.example` → `services/python/.env`
2. Fill in Supabase Cloud `DATABASE_URL` and `DIRECT_URL` (see `docs/ENVIRONMENT_SETUP.md`).
3. Install dependencies & generate Prisma Client:
   ```bash
   npm install
   npm run build:shared
   npm run prisma:generate
   ```
4. Apply migrations & seed demo data into Supabase:
   ```bash
   npm run prisma:migrate
   # Set ENABLE_DEMO_SEED=true and DEMO_PASSWORD=12345678 in apps/backend/.env
   npm run prisma:seed
   npm run db:verify --workspace=apps/backend
   ```
5. Start all three services:
   ```bash
   # Terminal 1: Python FastAPI
   uvicorn app.main:app --app-dir services/python --port 8000

   # Terminal 2: Express Backend
   npm run dev:backend

   # Terminal 3: Next.js Frontend
   npm run dev:frontend
   ```
6. Open `http://localhost:3000` (API Swagger docs at `http://localhost:4000/api/docs`).

## Demo Accounts (when `ENABLE_DEMO_SEED=true`)
| Role | Name | Email | Password |
|---|---|---|---|
| Admin | Admin | `admin@edusphere.test` | `12345678` |
| Instructor | Rahul | `rahul@edusphere.test` | `12345678` |
| Course Author | Neha | `neha@edusphere.test` | `12345678` |
| Assessor | Amit | `amit@edusphere.test` | `12345678` |
| Learner | Rohan | `rohan@edusphere.test` | `12345678` |
| Learner | Priya | `priya@edusphere.test` | `12345678` |

## Docker Execution
- Default runtime (connects to Supabase Cloud via `apps/backend/.env`):
  ```bash
  docker compose up --build
  ```
- Optional local PostgreSQL profile (Assessment 09 reproducibility only):
  ```bash
  docker compose --profile local-db up --build
  ```

## Known Limitations
- Free-tier Render hosting sleeps on inactivity; pending outbox jobs are persisted in PostgreSQL (`OutboxEvent`) and drained when the service wakes.
- Public/unlisted YouTube embeds are used for sample lessons and are not DRM-protected streams.
- Calendar integration provides RFC 5545 `.ics` export and a documented `CALENDAR_SANDBOX` adapter rather than live Google Calendar OAuth sync.
