# EduSphere Incident Simulations & Root Cause Analyses (Assessment 15)

## Incident 1: Incorrect Assessment Grades (Floating-Point Drift & Negative Marking)
- **Impact**: Binary float arithmetic in JS/Python can cause rounding drift on fractional marks and negative marking.
- **Reproduction**: Grade a 3-question MCQ with negative marking enabled and multi-select mismatch (`services/python/tests/test_python_service.py::test_mcq_grading_deterministic_with_negative_marking`).
- **Root Cause**: Non-deterministic float division and client-side score calculation.
- **Corrective Action**: All MCQ and rubric grading is executed server-side in Python using `decimal.Decimal` with `ROUND_HALF_UP` and frozen `AssessmentVersion` keys.
- **Regression Test**: `pytest` `test_mcq_grading_deterministic_with_negative_marking` (PASSED).

## Incident 2: Duplicate / Concurrent Assessment Attempts
- **Impact**: Rapid double-clicks or parallel API calls could exceed `maxAttempts`.
- **Reproduction**: Simultaneous `POST /assessments/:id/attempts` requests.
- **Root Cause**: Non-atomic read-then-write without transaction isolation.
- **Corrective Action**: Wrapped attempt creation in `prisma.$transaction(..., { isolationLevel: 'Serializable' })` plus `@@unique([enrollmentId, assessmentVersionId, attemptNumber])`.

## Incident 3: Progress Desynchronization
- **Impact**: Repeated lesson completion requests or stale UI cache showing outdated progress %.
- **Reproduction**: Repeated `POST /progress/lessons/:id/complete`.
- **Root Cause**: Non-idempotent progress increments.
- **Corrective Action**: Upsert on `@@unique([enrollmentId, lessonId])`, recalculate percentage from total non-deleted lessons, and invalidate `['course-player', courseId]` + `['my-enrollments']` in TanStack Query.

## Incident 4: Broken Video / Unauthorized Asset Access
- **Impact**: Expired signed URLs or unauthorized users attempting to fetch private storage assets.
- **Reproduction**: Request `/uploads/:assetId/signed-url` as another learner.
- **Root Cause**: Missing ownership/enrollment verification before signing URLs.
- **Corrective Action**: Enforce ownership/staff check before `createSignedDownloadUrl(..., 300)` and return safe `STORAGE_UNAVAILABLE` if storage fails.

## Incident 5: Incorrect Certificate Issuance
- **Impact**: Learner attempting to claim a certificate before completing mandatory lessons, assessments, or assignments.
- **Reproduction**: `POST /certificates/claim/:enrollmentId` on an incomplete enrollment.
- **Root Cause**: Missing centralized completion policy check.
- **Corrective Action**: `checkCertificateEligibility` validates all mandatory lessons, assessments, and assignments; issuance is atomic & idempotent (`@@unique([enrollmentId])`).
