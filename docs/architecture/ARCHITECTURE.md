# EduSphere System Architecture

## System Overview
```mermaid
flowchart LR
  User["Browser (Next.js App Router)"] -->|/api/v1/* Same-Origin Proxy| Express["Express.js API (:4000)"]
  Express -->|Prisma ORM + TLS| Supabase["Supabase PostgreSQL"]
  Express -->|Service Role| Storage["Supabase Storage"]
  Express -->|X-Internal-Token| FastAPI["Python FastAPI (:8000)"]
  Express -->|HTTPS API| Brevo["Brevo Email API"]
  Express -->|Test Mode Orders & Webhooks| Razorpay["Razorpay Test Mode"]
  Express -->|Outbox / Queue| Worker["Outbox Worker / Redis"]
  Worker --> Supabase
```

## Enrollment & Payment Verification Flow
```mermaid
sequenceDiagram
  participant L as Learner
  participant E as Express API
  participant R as Razorpay Test
  participant DB as Supabase PostgreSQL
  L->>E: POST /api/v1/payments/orders {courseId}
  E->>DB: Read Course.pricePaise & check prerequisites
  E->>R: Create INR order
  R-->>E: providerOrderId
  E-->>L: Order details + rzp_test key
  L->>R: Complete Razorpay Checkout
  L->>E: POST /api/v1/payments/verify (orderId, paymentId, signature)
  E->>E: timingSafeEqual HMAC-SHA256 verification
  E->>DB: Atomic Tx: Payment CAPTURED + Enrollment ACTIVE + Outbox EMAIL_SEND
  E-->>L: 200 Enrollment Active
```

## Assessment & Certificate Eligibility Flow
```mermaid
flowchart TD
  Start["Learner Starts Attempt"] --> Lock["Serializable Tx: Check Active Attempt & Max Attempts"]
  Lock --> Freeze["Use Immutable AssessmentVersion"]
  Freeze --> Save["Auto-save AttemptAnswer"]
  Save --> Submit["Submit Attempt -> GRADING"]
  Submit --> Py["Python FastAPI Decimal Grading"]
  Py -->|Success| Graded["Persist AssessmentResult (GRADED)"]
  Py -->|Unavailable| Retry["Keep GRADING state for retry"]
  Graded --> Elig["Check Certificate Eligibility"]
  Elig -->|All Mandatory Lessons, Assessments & Assignments Passed| Issue["Atomic Certificate Issuance + PDF + QR"]
```
