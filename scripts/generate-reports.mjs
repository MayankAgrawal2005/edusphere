import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const OUT_DIR = path.resolve(process.cwd(), 'docs/reports');
fs.mkdirSync(OUT_DIR, { recursive: true });

const COMMON_CSS = `
  @page {
    size: A4;
    margin: 22mm 18mm 20mm 18mm;
  }
  * { box-sizing: border-box; }
  body {
    font-family: Georgia, "Times New Roman", serif;
    color: #1F2937;
    font-size: 10.5pt;
    line-height: 1.55;
    margin: 0;
    padding: 0;
  }
  .kicker {
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #475569;
    text-transform: uppercase;
    margin-bottom: 6px;
  }
  h1.title {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 22pt;
    font-weight: 700;
    color: #111827;
    line-height: 1.2;
    margin: 0 0 8px 0;
  }
  .subtitle {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 10.5pt;
    color: #4B5563;
    margin: 0 0 14px 0;
    padding-bottom: 10px;
    border-bottom: 2px solid #1E3A5F;
  }
  h2 {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 14pt;
    font-weight: 700;
    color: #1E3A5F;
    margin: 18px 0 8px 0;
    padding-bottom: 4px;
    border-bottom: 1.5px solid #1E3A5F;
    page-break-after: avoid;
  }
  h3 {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 11.5pt;
    font-weight: 700;
    color: #1E3A5F;
    margin: 14px 0 6px 0;
    page-break-after: avoid;
  }
  p { margin: 0 0 8px 0; }
  ul, ol { margin: 4px 0 10px 0; padding-left: 20px; }
  li { margin-bottom: 4px; }
  code {
    font-family: Consolas, "Courier New", monospace;
    font-size: 9pt;
    background: #F1F5F9;
    color: #0F172A;
    padding: 1px 4px;
    border-radius: 3px;
    border: 1px solid #E2E8F0;
  }
  pre {
    font-family: Consolas, "Courier New", monospace;
    font-size: 8.5pt;
    background: #F8FAFC;
    border: 1px solid #CBD5E1;
    padding: 10px 12px;
    border-radius: 4px;
    white-space: pre-wrap;
    line-height: 1.45;
    margin: 6px 0 12px 0;
    page-break-inside: avoid;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 14px 0;
    font-size: 9.2pt;
  }
  th, td {
    border: 1px solid #94A3B8;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #EFF4F9;
    color: #1E3A5F;
    font-family: "Segoe UI", Arial, sans-serif;
    font-weight: 700;
    font-size: 9pt;
  }
  tr { page-break-inside: avoid; }
  .meta-table td:first-child {
    width: 22%;
    font-weight: 700;
    color: #1E3A5F;
    background: #F8FAFC;
  }
  .toc-box {
    border: 1px solid #CBD5E1;
    background: #F8FAFC;
    padding: 12px 16px;
    margin-top: 16px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 24px;
    font-size: 9.5pt;
  }
  .toc-box div { font-weight: 600; color: #1E3A5F; }
  .callout {
    border: 1px solid #CBD5E1;
    border-left: 4px solid #1E3A5F;
    background: #FFFFFF;
    padding: 12px 14px;
    margin: 10px 0 14px 0;
    page-break-inside: avoid;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin: 12px 0 16px 0;
    page-break-inside: avoid;
  }
  .kpi-card {
    border: 1px solid #94A3B8;
    background: #F8FAFC;
    padding: 10px 8px;
    text-align: center;
  }
  .kpi-label {
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 7.5pt;
    font-weight: 700;
    color: #475569;
    text-transform: uppercase;
  }
  .kpi-val {
    font-family: Georgia, serif;
    font-size: 13pt;
    font-weight: 700;
    color: #1E3A5F;
    margin: 3px 0;
  }
  .kpi-sub { font-size: 8pt; color: #64748B; }
  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin: 8px 0 12px 0;
  }
  .box-card {
    border: 1px solid #CBD5E1;
    background: #F8FAFC;
    padding: 10px 12px;
    font-size: 9pt;
    page-break-inside: avoid;
  }
  .diagram-wrap {
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    padding: 10px;
    margin: 10px 0 14px 0;
    text-align: center;
    page-break-inside: avoid;
  }
  .caption {
    font-style: italic;
    font-size: 9pt;
    color: #475569;
    text-align: center;
    margin-top: 6px;
  }
  .badge-pass {
    font-family: "Segoe UI", Arial, sans-serif;
    font-weight: 700;
    color: #166534;
    font-size: 8.5pt;
  }
  .page-break { page-break-before: always; }
`;

const DOC1_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>${COMMON_CSS}</style>
</head>
<body>
  <div class="kicker">TECHNICAL ENGINEERING REPORT · COMPLETE LMS PLATFORM</div>
  <h1 class="title">EduSphere — Platform Architecture &amp; Implementation Documentation</h1>
  <p class="subtitle">System Overview, Multi-Role Authentication, Course Authoring, Assessment &amp; Rubric Grading, Cloud Integrations, Database Design, and Deployment Guide</p>

  <table class="meta-table">
    <tr><td>Project</td><td>EduSphere — Learning Management, Course Authoring &amp; Assessment Platform</td></tr>
    <tr><td>Deliverable</td><td>Document 01 — Full-Stack Platform Architecture, Security &amp; Implementation</td></tr>
    <tr><td>Technology</td><td>Next.js 15, React 19, Express.js, TypeScript, Prisma ORM, Supabase PostgreSQL, FastAPI, Redis/BullMQ</td></tr>
    <tr><td>Repository</td><td>github.com/MayankAgrawal2005/edusphere</td></tr>
  </table>

  <div class="toc-box">
    <div>1. Executive Summary</div>
    <div>6. Staff Invitation &amp; Course Lifecycle Workflows</div>
    <div>2. Project Overview &amp; Scope Matrix</div>
    <div>7. Database Schema &amp; Migration History</div>
    <div>3. System Architecture &amp; Directory Structure</div>
    <div>8. API Reference &amp; Automated Test Scope</div>
    <div>4. Technology Stack</div>
    <div>9. Design Decisions, Limitations &amp; Production Readiness</div>
    <div>5. Authentication &amp; Role-Based Access Control</div>
    <div>10. Local Setup, Execution &amp; Demo Walkthrough</div>
  </div>

  <div class="page-break"></div>

  <h2>1. Executive Summary</h2>
  <div class="callout">
    <p>EduSphere is a full-stack, multi-role Learning Management System (LMS) engineered with Next.js App Router, Express.js, TypeScript, Prisma ORM, Supabase Cloud PostgreSQL &amp; Storage, Redis/BullMQ, and a Python FastAPI grading &amp; analytics microservice.</p>
    <p>The platform supports five distinct user roles: Administrator (<code>ADMIN</code>), Course Author (<code>COURSE_AUTHOR</code>), Instructor (<code>INSTRUCTOR</code>), Assessor (<code>ASSESSOR</code>), and Learner (<code>LEARNER</code>). Authentication uses short-lived JWT access tokens and rotating refresh tokens stored in <code>HttpOnly</code> cookies, backed by Redis session/user caching and role-scoped resource authorization.</p>
    <p>Core LMS workflows include a 6-step course authoring wizard with multi-topic/multi-lesson curriculum management, multi-question MCQ assessments with immutable versioning, Python decimal-based deterministic grading, rubric-evaluated assignments with private Supabase attachment authorization, Razorpay Test Mode paid enrollment with webhook idempotency, Brevo email delivery via a PostgreSQL Outbox + BullMQ worker, and A4 landscape PDF certificates with public QR verification.</p>
  </div>

  <h2>2. Project Overview &amp; Scope Matrix</h2>
  <p>Table 1 summarizes each platform capability against its verified implementation state in the EduSphere codebase.</p>
  <table>
    <thead>
      <tr>
        <th style="width:22%">Capability</th>
        <th style="width:16%">Current Status</th>
        <th>Backend Enforcement &amp; Codebase Evidence</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Authentication &amp; Rotating Sessions</strong></td>
        <td>Backend Enforced</td>
        <td><code>POST /api/v1/auth/register</code>, <code>login</code>, <code>refresh</code>, <code>logout</code>, and <code>me</code> use Zod validation, <code>bcryptjs</code> (cost 12), <code>HttpOnly</code> cookies, and <code>RefreshSession</code> rotation.</td>
      </tr>
      <tr>
        <td><strong>Five-Role RBAC &amp; Staff Allocation</strong></td>
        <td>Backend Enforced</td>
        <td><code>requireAuth</code> + <code>requireRoles</code> protect all portals. <code>POST /admin/courses/:courseId/assign-staff</code> rejects role mismatches with <code>422 STAFF_ROLE_MISMATCH</code>.</td>
      </tr>
      <tr>
        <td><strong>Curriculum, Assessment &amp; Rubric Builders</strong></td>
        <td>Full-Stack Enforced</td>
        <td>Reusable <code>CurriculumBuilderPanel</code>, <code>AssessmentBuilderPanel</code>, and <code>AssignmentBuilderPanel</code> persist topics, lessons, resources, multi-version MCQs, and rubrics to Supabase.</td>
      </tr>
      <tr>
        <td><strong>Python Deterministic Grading</strong></td>
        <td>Service Enforced</td>
        <td>FastAPI microservice (<code>services/python</code>) computes decimal MCQ &amp; rubric scores, validates CSV imports, and evaluates at-risk learners behind <code>INTERNAL_SERVICE_TOKEN</code>.</td>
      </tr>
      <tr>
        <td><strong>Private Files, Razorpay &amp; Certificates</strong></td>
        <td>Backend Enforced</td>
        <td>Signed URLs enforce course/submission ownership; Razorpay Test Mode verifies HMAC signatures; PDFKit + QRCode issue certificates only after <code>checkCertificateEligibility</code> passes.</td>
      </tr>
    </tbody>
  </table>

  <h2>3. System Architecture &amp; Directory Structure</h2>
  <p>EduSphere uses a monorepo architecture separating the Next.js frontend proxy, Express REST API, Python FastAPI grading engine, and BullMQ worker.</p>

  <div class="diagram-wrap">
    <svg width="640" height="170" viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="25" width="140" height="115" rx="4" fill="#F8FAFC" stroke="#1E3A5F" stroke-width="1.5"/>
      <text x="80" y="45" text-anchor="middle" font-family="Segoe UI, Arial" font-size="10" font-weight="bold" fill="#1E3A5F">Frontend (Next.js 15)</text>
      <text x="80" y="62" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8.5" fill="#475569">Port 3000 · App Router</text>
      <text x="80" y="80" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#334155">5 Role Portals + Public UI</text>
      <text x="80" y="95" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#334155">TanStack Query + Recharts</text>
      <text x="80" y="110" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#334155">/api/v1/* Same-Origin Proxy</text>

      <line x1="150" y1="82" x2="200" y2="82" stroke="#1E3A5F" stroke-width="1.5"/>
      <polygon points="198,78 206,82 198,86" fill="#1E3A5F"/>
      <text x="176" y="74" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">HTTP/JSON</text>
      <text x="176" y="94" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">HttpOnly Cookie</text>

      <rect x="206" y="15" width="210" height="140" rx="4" fill="#EFF4F9" stroke="#1E3A5F" stroke-width="1.5"/>
      <text x="311" y="34" text-anchor="middle" font-family="Segoe UI, Arial" font-size="10" font-weight="bold" fill="#1E3A5F">Backend API (Express + TS)</text>
      <text x="311" y="48" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#475569">Port 4000 · /api/v1/* · Helmet + CORS</text>
      <rect x="218" y="56" width="186" height="20" rx="2" fill="#FFFFFF" stroke="#94A3B8"/>
      <text x="311" y="69" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#1E293B">1. Auth, RBAC &amp; Rate Limiting</text>
      <rect x="218" y="80" width="186" height="20" rx="2" fill="#FFFFFF" stroke="#94A3B8"/>
      <text x="311" y="93" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#1E293B">2. Zod Validation &amp; Route Handlers</text>
      <rect x="218" y="104" width="186" height="20" rx="2" fill="#FFFFFF" stroke="#94A3B8"/>
      <text x="311" y="117" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#1E293B">3. Policy, Outbox &amp; Audit Services</text>
      <rect x="218" y="128" width="186" height="20" rx="2" fill="#FFFFFF" stroke="#94A3B8"/>
      <text x="311" y="141" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#1E293B">4. Prisma ORM + Redis + BullMQ</text>

      <line x1="416" y1="50" x2="466" y2="50" stroke="#1E3A5F" stroke-width="1.5"/>
      <polygon points="464,46 472,50 464,54" fill="#1E3A5F"/>
      <text x="442" y="43" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">TLS SQL</text>

      <rect x="472" y="15" width="158" height="65" rx="4" fill="#F8FAFC" stroke="#1E3A5F" stroke-width="1.5"/>
      <text x="551" y="33" text-anchor="middle" font-family="Segoe UI, Arial" font-size="9.5" font-weight="bold" fill="#1E3A5F">Supabase Cloud</text>
      <text x="551" y="48" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#334155">PostgreSQL (verify-full TLS)</text>
      <text x="551" y="62" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#334155">Storage (public/private buckets)</text>

      <line x1="416" y1="120" x2="466" y2="120" stroke="#1E3A5F" stroke-width="1.5"/>
      <polygon points="464,116 472,120 464,124" fill="#1E3A5F"/>
      <text x="442" y="113" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">HTTP/Redis</text>

      <rect x="472" y="90" width="158" height="65" rx="4" fill="#F8FAFC" stroke="#1E3A5F" stroke-width="1.5"/>
      <text x="551" y="108" text-anchor="middle" font-family="Segoe UI, Arial" font-size="9.5" font-weight="bold" fill="#1E3A5F">Python, Redis &amp; Cloud</text>
      <text x="551" y="123" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#334155">FastAPI (8000) · Decimal Grading</text>
      <text x="551" y="137" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8" fill="#334155">BullMQ · Brevo · Razorpay Test</text>
    </svg>
    <div class="caption">Figure 1. EduSphere Full-Stack Architecture and Layered Service Pipeline.</div>
  </div>

  <h3>3.1 Repository Directory Structure</h3>
  <div class="two-col">
    <div class="box-card">
      <strong>Backend &amp; Python (<code>apps/backend/</code>, <code>services/python/</code>)</strong>
      <ul>
        <li><code>prisma/schema.prisma</code> &amp; <code>migrations/</code> — Relational schema &amp; SQL history</li>
        <li><code>src/config/</code> — Zod <code>env.ts</code>, TLS <code>prisma.ts</code>, <code>redis.ts</code>, <code>logger.ts</code></li>
        <li><code>src/middleware/</code> — <code>auth.ts</code>, <code>validate.ts</code>, <code>errorHandler.ts</code></li>
        <li><code>src/modules/</code> — <code>auth</code>, <code>admin</code>, <code>courses</code>, <code>enrollments</code>, <code>assessments</code>, <code>assignments</code>, <code>certificates</code>, <code>payments</code>, <code>uploads</code>, <code>instructor</code>, <code>analytics</code>, <code>notifications</code></li>
        <li><code>src/services/</code> — <code>policy.service.ts</code>, <code>outbox.service.ts</code>, <code>audit.service.ts</code></li>
        <li><code>src/jobs/worker.ts</code> — BullMQ background email &amp; outbox processor</li>
        <li><code>services/python/app/</code> — FastAPI grading, CSV &amp; analytics endpoints</li>
      </ul>
    </div>
    <div class="box-card">
      <strong>Frontend &amp; Shared (<code>apps/frontend/</code>, <code>packages/shared/</code>)</strong>
      <ul>
        <li><code>packages/shared/</code> — Shared error codes, roles &amp; IST/INR formatters</li>
        <li><code>src/app/page.tsx</code>, <code>courses/</code>, <code>verify/</code> — Public catalog &amp; QR verify</li>
        <li><code>src/app/(auth)</code> — <code>login</code>, <code>register</code>, <code>activate-account</code>, <code>verify-email</code>, <code>forgot-password</code>, <code>reset-password</code></li>
        <li><code>src/app/admin/</code>, <code>author/</code>, <code>instructor/</code>, <code>assessor/</code>, <code>learner/</code> — 5 multi-page role portals</li>
        <li><code>src/components/author/</code> — Reusable Curriculum, Assessment &amp; Assignment builders</li>
        <li><code>src/lib/</code> — <code>api.ts</code>, <code>auth-context.tsx</code>, <code>query-keys.ts</code></li>
        <li><code>tests/e2e/smoke.spec.ts</code> — Playwright browser verification suite</li>
      </ul>
    </div>
  </div>

  <h2>4. Technology Stack</h2>
  <table>
    <thead>
      <tr>
        <th style="width:18%">Layer</th>
        <th style="width:26%">Technology</th>
        <th style="width:14%">Version</th>
        <th>Responsibility in EduSphere</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><strong>Frontend</strong></td><td>Next.js / React / TypeScript</td><td><code>15.1.7</code> / <code>19.0.0</code></td><td>App Router portals, same-origin API proxy, Suspense boundaries, strict TypeScript.</td></tr>
      <tr><td><strong>Styling &amp; UI</strong></td><td>Tailwind CSS / Lucide / Recharts</td><td><code>4.0.6</code> / <code>0.475</code></td><td>White/Teal/Charcoal design system, bundled Plus Jakarta Sans font, charts &amp; icons.</td></tr>
      <tr><td><strong>State &amp; Forms</strong></td><td>TanStack Query / React Hook Form / Zod</td><td><code>5.66.0</code> / <code>7.54</code></td><td>Centralized <code>queryKeys</code> cache sync, optimistic updates, schema validation.</td></tr>
      <tr><td><strong>Backend API</strong></td><td>Node.js / Express.js / TypeScript</td><td><code>22.18</code> / <code>4.21.2</code></td><td>Versioned <code>/api/v1</code> REST API, Pino structured logging, Helmet, rate limiting.</td></tr>
      <tr><td><strong>ORM &amp; Database</strong></td><td>Prisma ORM / Supabase PostgreSQL</td><td><code>6.4.1</code></td><td>TLS <code>verify-full</code> Session Pooler queries, transactions, SQL migrations.</td></tr>
      <tr><td><strong>Python Grading</strong></td><td>Python / FastAPI / Pydantic</td><td><code>3.11</code> / <code>0.115.8</code></td><td>Decimal-accurate MCQ &amp; rubric grading, CSV validation, at-risk learner analytics.</td></tr>
      <tr><td><strong>Async &amp; Infra</strong></td><td>Redis / BullMQ / Brevo / Razorpay</td><td><code>7-alpine</code> / <code>5.41</code></td><td>Redis caching, durable Outbox + BullMQ jobs, Brevo email, Razorpay Test Mode.</td></tr>
    </tbody>
  </table>

  <h2>5. Authentication &amp; Role-Based Access Control</h2>
  <p>Authentication pairs stateless JWT verification with Redis-cached active-user state (<code>auth:user:&lt;id&gt;</code>, 30s TTL with immediate invalidation on deactivation) and rotating refresh sessions.</p>
  <ul>
    <li><strong>Environment Validation (<code>src/config/env.ts</code>):</strong> Validates <code>DATABASE_URL</code>, <code>JWT_ACCESS_SECRET</code>, <code>JWT_REFRESH_SECRET</code>, <code>COOKIE_SECRET</code>, <code>INTERNAL_SERVICE_TOKEN</code>, Supabase, Brevo, and Razorpay configuration at startup.</li>
    <li><strong>Password Hashing &amp; Cookies:</strong> Passwords are hashed with <code>bcryptjs</code> (12 salt rounds). Access (15m) and refresh (7d) tokens are issued in <code>HttpOnly</code>, <code>SameSite=Lax</code> cookies.</li>
    <li><strong>Strict Role Allocation Enforcement:</strong> <code>CourseStaffAssignment</code> only scopes resource access within a user&apos;s already-granted <code>UserRole</code>. Assigning a <code>COURSE_AUTHOR</code> as an <code>INSTRUCTOR</code> is rejected with HTTP <code>422 STAFF_ROLE_MISMATCH</code>.</li>
  </ul>

  <table>
    <thead>
      <tr>
        <th style="width:18%">Role</th>
        <th style="width:20%">Portal Route</th>
        <th>Capabilities &amp; Authorization Boundary</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><code>ADMIN</code></td><td><code>/admin/*</code></td><td>Staff invitations, account activation/deactivation, course readiness review &amp; publishing, role-verified staff allocation, payments, audit logs, failed jobs.</td></tr>
      <tr><td><code>COURSE_AUTHOR</code></td><td><code>/author/*</code></td><td>6-step course wizard, multi-topic/multi-lesson builder, assessments, rubrics, question bank, submit for review. Denied student submission downloads (<code>403</code>).</td></tr>
      <tr><td><code>INSTRUCTOR</code></td><td><code>/instructor/*</code></td><td>Monitors assigned courses, enrolled student progress, assessment performance, and at-risk learner indicators.</td></tr>
      <tr><td><code>ASSESSOR</code></td><td><code>/assessor/*</code></td><td>Evaluates assigned course submissions, downloads private submission attachments via signed URLs, scores rubrics, publishes grades, resolves re-evaluations.</td></tr>
      <tr><td><code>LEARNER</code></td><td><code>/learner/*</code></td><td>Browses catalog, enrolls (free or Razorpay Test Mode), completes sequential lessons, takes timed assessments, submits assignments, claims QR certificates.</td></tr>
    </tbody>
  </table>

  <h2>6. Staff Invitation &amp; Course Lifecycle Workflows</h2>
  <p>Administrators invite staff via <code>POST /api/v1/staff/invitations</code>. Raw 32-byte tokens are sent in the activation URL while only SHA-256 <code>tokenHash</code> digests are persisted. Invitations are delivered asynchronously via PostgreSQL <code>OutboxEvent</code> + BullMQ + Brevo (supporting <code>sandbox | test | live</code> <code>EMAIL_MODE</code>).</p>

  <div class="diagram-wrap">
    <svg width="640" height="92" viewBox="0 0 640 92" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="14" width="140" height="62" rx="4" fill="#F8FAFC" stroke="#1E3A5F"/>
      <text x="78" y="32" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8.5" font-weight="bold" fill="#1E3A5F">1. Author Course</text>
      <text x="78" y="46" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">Topics, Lessons, MCQs,</text>
      <text x="78" y="58" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">Rubrics -&gt; Submit Review</text>

      <line x1="148" y1="45" x2="170" y2="45" stroke="#1E3A5F" stroke-width="1.3"/>
      <polygon points="168,42 174,45 168,48" fill="#1E3A5F"/>

      <rect x="174" y="14" width="145" height="62" rx="4" fill="#F8FAFC" stroke="#1E3A5F"/>
      <text x="246" y="32" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8.5" font-weight="bold" fill="#1E3A5F">2. Admin Readiness Gate</text>
      <text x="246" y="46" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">Allocate Eligible Staff</text>
      <text x="246" y="58" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">Verify Checklist -&gt; Publish</text>

      <line x1="319" y1="45" x2="341" y2="45" stroke="#1E3A5F" stroke-width="1.3"/>
      <polygon points="339,42 345,45 339,48" fill="#1E3A5F"/>

      <rect x="345" y="14" width="140" height="62" rx="4" fill="#F8FAFC" stroke="#1E3A5F"/>
      <text x="415" y="32" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8.5" font-weight="bold" fill="#1E3A5F">3. Learn &amp; Evaluate</text>
      <text x="415" y="46" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">Enroll (Free / Razorpay)</text>
      <text x="415" y="58" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">MCQ + Rubric Grading</text>

      <line x1="485" y1="45" x2="507" y2="45" stroke="#1E3A5F" stroke-width="1.3"/>
      <polygon points="505,42 511,45 505,48" fill="#1E3A5F"/>

      <rect x="511" y="14" width="121" height="62" rx="4" fill="#EFF4F9" stroke="#1E3A5F"/>
      <text x="571" y="32" text-anchor="middle" font-family="Segoe UI, Arial" font-size="8.5" font-weight="bold" fill="#1E3A5F">4. Certificate</text>
      <text x="571" y="46" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">Central Policy Pass</text>
      <text x="571" y="58" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" fill="#475569">A4 PDF + QR Verify</text>
    </svg>
    <div class="caption">Figure 2. End-to-End EduSphere Course Authoring, Governance, Evaluation, and Certificate Lifecycle.</div>
  </div>

  <h2>7. Database Schema &amp; Migration History</h2>
  <p>Defined in <code>apps/backend/prisma/schema.prisma</code> across 30+ models using CUID primary keys and strict PostgreSQL foreign-key integrity on Supabase Cloud.</p>
  <table>
    <thead>
      <tr>
        <th style="width:36%">Prisma Migration</th>
        <th>Applied Schema Changes</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><code>20261207000001_init_edusphere</code></td><td>Created core tables for auth, roles, staff invitations, courses, topics, lessons, assessments, versions, attempts, assignments, rubrics, payments, certificates, outbox events, and audit logs.</td></tr>
      <tr><td><code>20261207000002_rls_and_checks</code></td><td>Added PostgreSQL check constraints and Supabase row-level security hardening policies.</td></tr>
      <tr><td><code>20261207000002_perf_indexes</code></td><td>Added additive composite indexes on <code>CourseStaffAssignment(courseId, roleCode)</code>, <code>AssessmentAttempt(userId, assessmentVersionId)</code>, and <code>AssignmentSubmission(assignmentId, status)</code>.</td></tr>
    </tbody>
  </table>

  <h2>8. API Reference &amp; Automated Test Scope</h2>
  <table>
    <thead>
      <tr>
        <th style="width:12%">Method</th>
        <th style="width:36%">Route (<code>/api/v1</code>)</th>
        <th style="width:18%">Access</th>
        <th>Behavior &amp; HTTP Status Codes</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><code>GET</code></td><td><code>/health</code>, <code>/ready</code></td><td>Public</td><td>Service health and DB/Redis/Python readiness checks (<code>200</code>, <code>503</code>).</td></tr>
      <tr><td><code>POST</code></td><td><code>/auth/register</code>, <code>/auth/login</code>, <code>/auth/refresh</code></td><td>Public</td><td>User registration, credential login, and rotating <code>HttpOnly</code> cookie refresh (<code>200</code>, <code>201</code>, <code>400</code>, <code>401</code>).</td></tr>
      <tr><td><code>GET/POST</code></td><td><code>/courses</code>, <code>/topics</code>, <code>/lessons</code></td><td>Public / Author</td><td>Redis-cached catalog &amp; detail reads; multi-topic &amp; multi-lesson authoring mutations.</td></tr>
      <tr><td><code>POST/PATCH</code></td><td><code>/assessments</code>, <code>/assessments/:id</code></td><td>Author / Admin</td><td>Creates &amp; versions assessments; never exposes <code>isCorrect</code> to learners during active attempts.</td></tr>
      <tr><td><code>POST</code></td><td><code>/assignments</code>, <code>/grading/submissions/:id</code></td><td>Author / Assessor</td><td>Creates rubric assignments; grades via Python service and syncs enrollment completion.</td></tr>
      <tr><td><code>POST</code></td><td><code>/admin/courses/:id/assign-staff</code>, <code>/review</code></td><td>Admin</td><td>Role-verified staff allocation (<code>422 STAFF_ROLE_MISMATCH</code>) and readiness-gated publishing.</td></tr>
      <tr><td><code>GET</code></td><td><code>/uploads/:assetId/signed-url</code></td><td>Scoped Auth</td><td>Generates short-lived Supabase signed URLs for authorized submitters, assigned assessors/instructors, or admins (<code>403 ACCESS_DENIED</code> otherwise).</td></tr>
      <tr><td><code>POST</code></td><td><code>/payments/razorpay/order</code>, <code>/webhooks/razorpay</code></td><td>Learner / HMAC</td><td>Test Mode order creation, HMAC verification, and idempotent webhook capture.</td></tr>
      <tr><td><code>POST/GET</code></td><td><code>/certificates/claim/:enrollmentId</code>, <code>/verify/:no</code></td><td>Learner / Public</td><td>Atomic eligibility check, PDFKit A4 landscape generation, and public QR verification.</td></tr>
    </tbody>
  </table>

  <h2>9. Design Decisions, Limitations &amp; Production Readiness</h2>
  <ul>
    <li><strong>Cloud Latency &amp; Caching:</strong> Supabase Session Pooler (<code>ap-southeast-2</code>) introduces ~250–350ms network RTT per uncached query. Redis caching for auth checks, categories, and public courses reduces warm catalog/detail reads to 13–33ms, while batched Prisma queries eliminate N+1 bottlenecks.</li>
    <li><strong>Demo Seed Safety:</strong> <code>ENABLE_DEMO_SEED=false</code> is enforced for production; <code>scripts/rotate-demo-passwords.ts</code> rotates privileged account passwords prior to public launch.</li>
    <li><strong>Free-Tier Deployment Notes:</strong> Render Free spins down after 15 minutes of inactivity (causing 30–60s cold starts and pausing BullMQ background jobs while asleep). Combined backend + FastAPI + worker memory measured ~143.1 MiB locally via <code>docker stats</code>, fitting within Render Free&apos;s 512 MiB limit.</li>
  </ul>

  <h2>10. Local Setup, Execution &amp; Demo Walkthrough</h2>
  <div class="two-col">
    <div class="box-card">
      <strong><code>apps/backend/.env</code> Template (Sanitized)</strong>
      <pre>NODE_ENV=development
PORT=4000
DATABASE_URL=&lt;supabase-session-pooler-5432&gt;
DIRECT_URL=&lt;supabase-session-pooler-5432&gt;
DATABASE_CA_CERT_PATH=./certs/prod-ca-2021.crt
REDIS_URL=redis://localhost:6379
PYTHON_SERVICE_URL=http://127.0.0.1:8000
JWT_ACCESS_SECRET=&lt;64-char-hex&gt;
JWT_REFRESH_SECRET=&lt;64-char-hex&gt;
COOKIE_SECRET=&lt;64-char-hex&gt;
INTERNAL_SERVICE_TOKEN=&lt;64-char-hex&gt;
EMAIL_MODE=sandbox
RAZORPAY_MODE=test
ENABLE_DEMO_SEED=false</pre>
    </div>
    <div class="box-card">
      <strong>Execution Commands</strong>
      <pre># 1. Start full stack via Docker Compose
docker compose up --build -d

# 2. Apply safe migrations &amp; verify DB
cd apps/backend
npx prisma migrate deploy
npm run db:verify

# 3. Run quality &amp; regression gates
npm run lint:backend &amp;&amp; npm run lint:frontend
npm run test:backend &amp;&amp; npm run test:frontend
npx playwright test --reporter=list
npx tsx scripts/verify-lms-regression.ts</pre>
    </div>
  </div>
</body>
</html>`;

const DOC2_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>${COMMON_CSS}</style>
</head>
<body>
  <div class="kicker">AUTOMATED TESTING &amp; VERIFICATION REPORT · COMPLETE LMS PLATFORM</div>
  <h1 class="title">EduSphere — Full-Stack Verification, Performance &amp; Test Results</h1>
  <p class="subtitle">Test Execution Summary, Case Traceability Matrix, Cross-Role Workflow Verification, Before/After Performance Benchmarks, and Captured Evidence</p>

  <table class="meta-table">
    <tr><td>Project</td><td>EduSphere — Learning Management, Course Authoring &amp; Assessment Platform</td></tr>
    <tr><td>Report</td><td>Document 02 — Automated Testing, E2E Regression &amp; Performance Evidence</td></tr>
    <tr><td>Test Frameworks</td><td>Vitest, Supertest, React Testing Library, pytest, Playwright, Custom Regression &amp; Benchmark Suites</td></tr>
    <tr><td>Repository</td><td>github.com/MayankAgrawal2005/edusphere</td></tr>
  </table>

  <h2>1. Executive Summary</h2>
  <div class="callout">
    <p>Comprehensive verification was executed across all layers of EduSphere against the live Docker Compose stack (<code>frontend</code>, <code>backend</code>, <code>python</code>, <code>redis</code>, <code>worker</code>) connected to Supabase Cloud PostgreSQL and Storage.</p>
    <ul>
      <li>Backend security &amp; API regression suite (Vitest + Supertest): <strong>8 / 8 passed</strong>.</li>
      <li>Frontend component suite (Vitest + React Testing Library): <strong>1 / 1 passed</strong>.</li>
      <li>Python FastAPI deterministic grading &amp; analytics suite (pytest): <strong>7 / 7 passed</strong> in 1.61s.</li>
      <li>Browser end-to-end verification (Playwright Chromium): <strong>6 / 6 passed</strong> in 54.6s.</li>
      <li>15-step cross-role LMS workflow regression (<code>scripts/verify-lms-regression.ts</code>): <strong>15 / 15 passed</strong>.</li>
      <li>ESLint 9 flat config &amp; TypeScript checks: <strong>0 errors, 0 warnings</strong> across backend and frontend.</li>
    </ul>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">UNIT &amp; API TESTS</div>
      <div class="kpi-val">16 / 16</div>
      <div class="kpi-sub">Backend (8) + Py (7) + FE (1)</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">PLAYWRIGHT E2E</div>
      <div class="kpi-val">6 / 6</div>
      <div class="kpi-sub">54.6s · Chromium Live UI</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">CROSS-ROLE FLOW</div>
      <div class="kpi-val">15 / 15</div>
      <div class="kpi-sub">Author -&gt; Admin -&gt; Learner -&gt; Cert</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">LINT &amp; TYPECHECK</div>
      <div class="kpi-val">0 Errors</div>
      <div class="kpi-sub">ESLint 9 + tsc --noEmit</div>
    </div>
  </div>

  <h2>2. Environment Configuration &amp; Category Coverage</h2>
  <table>
    <thead>
      <tr>
        <th style="width:28%">Suite / Tool</th>
        <th style="width:24%">Execution Command</th>
        <th>Scope &amp; Verification Mode</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><strong>Backend API Security</strong></td><td><code>npm run test:backend</code></td><td>Vitest + Supertest invoking Express <code>app</code> directly with mocked Prisma for deterministic security &amp; HMAC assertions.</td></tr>
      <tr><td><strong>Python Grading Engine</strong></td><td><code>python -m pytest -v</code></td><td>FastAPI <code>TestClient</code> testing decimal MCQ grading, rubric validation, CSV sanitization, and at-risk learner heuristics.</td></tr>
      <tr><td><strong>Frontend Components</strong></td><td><code>npm run test:frontend</code></td><td>Vitest + React Testing Library verifying UI primitive rendering and status badges.</td></tr>
      <tr><td><strong>Playwright Browser E2E</strong></td><td><code>npx playwright test</code></td><td>Live Chromium browser against Docker <code>http://localhost:3000</code> covering responsive layout, registration, 5 role portals, and assignments.</td></tr>
      <tr><td><strong>Cross-Role LMS Regression</strong></td><td><code>npx tsx scripts/verify-lms-regression.ts</code></td><td>Live HTTP + Supabase + Python + Storage end-to-end test using a synthetic course with full cleanup afterward.</td></tr>
    </tbody>
  </table>

  <h2>3. Detailed Test Case Traceability Register</h2>
  <table>
    <thead>
      <tr>
        <th style="width:8%">ID</th>
        <th style="width:28%">Suite &amp; Target</th>
        <th>Verified Behavior &amp; Assertion</th>
        <th style="width:10%">Status</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><code>B01</code></td><td><code>api.security.test.ts</code><br/><code>GET /health</code></td><td>Returns healthy status on <code>/health</code> and <code>/api/v1/health</code>.</td><td><span class="badge-pass">PASS</span></td></tr>
      <tr><td><code>B02</code></td><td><code>POST /auth/register</code></td><td>Returns field-specific validation errors on invalid registration payloads (<code>400</code>).</td><td><span class="badge-pass">PASS</span></td></tr>
      <tr><td><code>B03</code></td><td><code>Protected Routes</code></td><td>Blocks unauthenticated requests with safe <code>SESSION_EXPIRED</code> error (<code>401</code>).</td><td><span class="badge-pass">PASS</span></td></tr>
      <tr><td><code>B04</code></td><td><code>Admin RBAC</code></td><td>Prevents <code>LEARNER</code> accounts from accessing administrator endpoints (<code>403</code>).</td><td><span class="badge-pass">PASS</span></td></tr>
      <tr><td><code>B05</code></td><td><code>Deactivated User Guard</code></td><td>Prevents deactivated accounts from accessing protected resources.</td><td><span class="badge-pass">PASS</span></td></tr>
      <tr><td><code>B06</code></td><td><code>Sequential Lesson Lock</code></td><td>Prevents learner from unlocking sequential lesson without completing prerequisite (<code>403 LESSON_LOCKED</code>).</td><td><span class="badge-pass">PASS</span></td></tr>
      <tr><td><code>B07</code></td><td><code>Attempt Ownership</code></td><td>Prevents learner from accessing another learner&apos;s assessment attempt (<code>403</code>).</td><td><span class="badge-pass">PASS</span></td></tr>
      <tr><td><code>B08</code></td><td><code>Razorpay HMAC</code></td><td>Verifies Razorpay webhook HMAC-SHA256 signature deterministically.</td><td><span class="badge-pass">PASS</span></td></tr>
      <tr><td><code>P01-07</code></td><td><code>test_python_service.py</code></td><td>Health/ready, <code>INTERNAL_SERVICE_TOKEN</code> guard, decimal MCQ grading with negative marking, rubric validation, CSV validation, at-risk analytics, and benchmark.</td><td><span class="badge-pass">PASS (7/7)</span></td></tr>
      <tr><td><code>E01-06</code></td><td><code>tests/e2e/smoke.spec.ts</code></td><td>Desktop/mobile homepage layout, login validation, <code>/activate-account</code> route, live learner registration, all 5 role sidebars, and live assignments loading.</td><td><span class="badge-pass">PASS (6/6)</span></td></tr>
      <tr><td><code>R01-15</code></td><td><code>verify-lms-regression.ts</code></td><td>Course creation, 2 topics/4 lessons, 2 multi-question assessments, 2 rubric assignments, <code>422 STAFF_ROLE_MISMATCH</code>, staff remove/reassign, publish readiness, sequential lock, Python grading, private file auth (Assessor <code>200</code> / Author <code>403</code>), certificate gating, PDF &amp; QR verification.</td><td><span class="badge-pass">PASS (15/15)</span></td></tr>
    </tbody>
  </table>

  <h2>4. Before-and-After Performance Verification</h2>
  <p>Measured using <code>scripts/benchmark-perf.ts</code> against the live Docker backend connected to Supabase Cloud (<code>ap-southeast-2</code>).</p>
  <table>
    <thead>
      <tr>
        <th style="width:32%">Endpoint</th>
        <th style="width:18%">Baseline Median</th>
        <th style="width:24%">Post-Optimization Median</th>
        <th>Optimization Applied</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><code>GET /api/v1/courses</code></td><td>1,612 ms</td><td><strong>104 ms</strong> (13 ms warm)</td><td>Redis <code>courses:public:*</code> cache + SCAN invalidation</td></tr>
      <tr><td><code>GET /api/v1/courses/:slug</code></td><td>3,300 ms</td><td><strong>120 ms</strong> (33 ms warm)</td><td>Redis public detail cache + selective fields</td></tr>
      <tr><td><code>GET /api/v1/enrollments</code></td><td>11,570 ms</td><td><strong>4,399 ms</strong></td><td>Eliminated N+1 queries via batched completion summary</td></tr>
      <tr><td><code>GET /api/v1/attempts</code></td><td>2,139 ms</td><td><strong>1,429 ms</strong></td><td>Redis <code>auth:user:*</code> cache + composite index</td></tr>
      <tr><td><code>GET /api/v1/admin/overview</code></td><td>3,462 ms</td><td><strong>2,650 ms</strong> (1,082 ms warm)</td><td>Redis auth cache + <code>connection_limit=10</code></td></tr>
      <tr><td><code>GET /api/v1/admin/staff</code></td><td>3,460 ms</td><td><strong>2,659 ms</strong> (1,335 ms warm)</td><td>Redis auth cache + parallel Prisma queries</td></tr>
      <tr><td><code>GET /api/v1/instructor/students</code></td><td>3,454 ms</td><td><strong>2,432 ms</strong></td><td>Redis auth cache + <code>CourseStaffAssignment</code> index</td></tr>
    </tbody>
  </table>

  <h2>5. Captured Terminal Execution Evidence</h2>
  <pre>=== Node Lint, Typecheck &amp; Unit Tests (Exit Code 0) ===
&gt; edusphere@1.0.0 lint:backend &amp;&amp; lint:frontend   -&gt; 0 errors, 0 warnings
&gt; edusphere@1.0.0 typecheck:backend &amp;&amp; frontend   -&gt; 0 errors
&gt; tests/api.security.test.ts                      -&gt; 8 passed (8) in 187ms
&gt; tests/components.test.tsx                       -&gt; 1 passed (1) in 148ms

=== Python FastAPI Suite ===
services/python$ python -m pytest -v
7 passed in 1.61s

=== Playwright Browser E2E (http://localhost:3000) ===
6 passed (54.6s)

=== 15-Step Cross-Role LMS Regression ===
ALL 15 CROSS-ROLE LMS WORKFLOW REGRESSION STEPS PASSED!
Cleaning up synthetic test course...</pre>
</body>
</html>`;

async function main() {
  const browser = await chromium.launch();
  try {
    const page1 = await browser.newPage();
    await page1.setContent(DOC1_HTML, { waitUntil: 'load' });
    await page1.pdf({
      path: path.join(OUT_DIR, 'EduSphere_Platform_Architecture_and_Implementation_Documentation.pdf'),
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate:
        '<div style="width:100%;font-family:Georgia,serif;font-size:8pt;color:#64748B;padding:0 18mm;display:flex;justify-content:space-between;"><span>EduSphere — Technical Report</span><span>Platform Architecture | Document 01</span></div>',
      footerTemplate:
        '<div style="width:100%;font-family:Georgia,serif;font-size:8pt;color:#64748B;padding:0 18mm;border-top:0.5pt solid #CBD5E1;padding-top:4px;display:flex;justify-content:space-between;"><span>Repository: github.com/MayankAgrawal2005/edusphere</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>',
      margin: { top: '22mm', bottom: '20mm', left: '18mm', right: '18mm' },
    });

    const page2 = await browser.newPage();
    await page2.setContent(DOC2_HTML, { waitUntil: 'load' });
    await page2.pdf({
      path: path.join(OUT_DIR, 'EduSphere_Testing_Evidence_and_Verification_Report.pdf'),
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate:
        '<div style="width:100%;font-family:Georgia,serif;font-size:8pt;color:#64748B;padding:0 18mm;display:flex;justify-content:space-between;"><span>EduSphere — Testing Evidence Report</span><span>Verification &amp; Benchmarks | Document 02</span></div>',
      footerTemplate:
        '<div style="width:100%;font-family:Georgia,serif;font-size:8pt;color:#64748B;padding:0 18mm;border-top:0.5pt solid #CBD5E1;padding-top:4px;display:flex;justify-content:space-between;"><span>Repository: github.com/MayankAgrawal2005/edusphere</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>',
      margin: { top: '22mm', bottom: '20mm', left: '18mm', right: '18mm' },
    });

    console.log('Generated both PDFs in docs/reports/');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
