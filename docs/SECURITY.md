# EduSphere Security Architecture

- **Authentication & Sessions**: Passwords hashed with `bcryptjs` (cost 10). Access JWTs (`15m`) and rotating Refresh tokens (`7d`, SHA-256 hashed in `RefreshSession`) are stored in `HttpOnly`, `SameSite=Lax` cookies. Refresh token reuse triggers full `familyId` revocation.
- **Role-Based & Resource-Level Authorization**: Enforced server-side in Express (`requireAuth`, `requireRoles`, ownership checks on enrollments, attempts, submissions, and assigned courses). Public registration always assigns `LEARNER`.
- **Supabase RLS Hardening**: Migration `20261207000002_rls_and_checks` enables Row Level Security on all public business tables, blocking direct anonymous PostgREST access.
- **Assessment Integrity**: Correct answer flags (`QuestionOption.isCorrect`) are never serialized to learners during `IN_PROGRESS` attempts. Grading is computed exclusively by the internal Python FastAPI service authenticated via `X-Internal-Token` (`hmac.compare_digest`).
- **Payment Security**: Razorpay Test Mode only (`rzp_test_*` enforced); prices are read from PostgreSQL, never from the client. Checkout and raw-body webhook signatures are verified with `crypto.timingSafeEqual` and deduplicated via `PaymentWebhookEvent`.
- **Input & Error Safety**: Zod validation on all write endpoints; Pino log redaction; centralized `errorHandler` never leaks stack traces, SQL, or `PrismaClientKnownRequestError` internals.
