-- EduSphere PostgreSQL Check Constraints & Supabase RLS Hardening
-- Prevents anonymous direct access to business tables via Supabase Data APIs (PostgREST)

ALTER TABLE "Course" ADD CONSTRAINT "chk_course_price_non_negative" CHECK ("pricePaise" >= 0);
ALTER TABLE "Enrollment" ADD CONSTRAINT "chk_enrollment_progress_range" CHECK ("progressPercentage" >= 0 AND "progressPercentage" <= 100);
ALTER TABLE "Assessment" ADD CONSTRAINT "chk_assessment_passing_range" CHECK ("passingPercentage" >= 0 AND "passingPercentage" <= 100);
ALTER TABLE "Assessment" ADD CONSTRAINT "chk_assessment_max_attempts_pos" CHECK ("maxAttempts" > 0);
ALTER TABLE "PaymentOrder" ADD CONSTRAINT "chk_payment_order_amount_pos" CHECK ("amountPaise" > 0);
ALTER TABLE "Payment" ADD CONSTRAINT "chk_payment_amount_pos" CHECK ("amountPaise" > 0);

-- Enable Row Level Security on sensitive business tables so Supabase anon/authenticated Data API roles
-- have zero direct table access (Express connects via privileged Prisma role and enforces RBAC).
DO $$
DECLARE
  tbl text;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;
