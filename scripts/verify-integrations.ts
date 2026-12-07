import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../apps/backend/.env') });

import { prisma } from '../apps/backend/src/config/prisma';
import { createClient } from '@supabase/supabase-js';
import {
  uploadToSupabaseStorage,
  createSignedDownloadUrl,
  deleteFromSupabaseStorage,
} from '../apps/backend/src/integrations/supabase.storage';
import { getRazorpayClient } from '../apps/backend/src/integrations/razorpay.client';
import { deliverTransactionalEmail } from '../apps/backend/src/integrations/brevo.email';
import { pingRedis, setCache, getCache, delCache, closeRedis } from '../apps/backend/src/config/redis';

async function main() {
  console.log('=== 1. Supabase Seeded Record Verification ===');
  const [
    users,
    roles,
    courses,
    topics,
    lessons,
    assessments,
    assignments,
    enrollments,
    progress,
    notifications,
    rubrics,
    certificates,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.role.count(),
    prisma.course.count(),
    prisma.courseTopic.count(),
    prisma.lesson.count(),
    prisma.assessment.count(),
    prisma.assignment.count(),
    prisma.enrollment.count(),
    prisma.lessonProgress.count(),
    prisma.notification.count(),
    prisma.rubric.count(),
    prisma.certificate.count(),
  ]);
  console.log({
    users,
    roles,
    courses,
    topics,
    lessons,
    assessments,
    assignments,
    enrollments,
    progress,
    notifications,
    rubrics,
    certificates,
  });

  console.log('\n=== 2. Supabase Storage Verification ===');
  const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const { data: buckets, error: bucketErr } = await sb.storage.listBuckets();
  if (bucketErr) throw new Error(`Bucket list failed: ${bucketErr.message}`);
  console.log(
    'Buckets:',
    buckets.map((b) => ({ name: b.name, public: b.public }))
  );

  const pubUpload = await uploadToSupabaseStorage({
    buffer: Buffer.from('edusphere-public-test'),
    originalName: 'verify-public.txt',
    mimeType: 'text/plain',
    folder: 'verify-smoke',
    isPublic: true,
  });
  const privUpload = await uploadToSupabaseStorage({
    buffer: Buffer.from('edusphere-private-test'),
    originalName: 'verify-private.txt',
    mimeType: 'text/plain',
    folder: 'verify-smoke',
    isPublic: false,
  });
  const signedUrl = await createSignedDownloadUrl(privUpload.bucket, privUpload.storagePath, 60);
  const signedFetch = await fetch(signedUrl);
  console.log('Public URL status:', pubUpload.publicUrl ? 'GENERATED' : 'MISSING');
  console.log('Private signed URL fetch status:', signedFetch.status);
  await deleteFromSupabaseStorage(pubUpload.bucket, pubUpload.storagePath);
  await deleteFromSupabaseStorage(privUpload.bucket, privUpload.storagePath);
  console.log('Storage cleanup: DONE');

  console.log('\n=== 3. Razorpay Test Mode Verification ===');
  const rp = getRazorpayClient();
  const rpOrder = await rp.orders.create({
    amount: 49900,
    currency: 'INR',
    receipt: `verify_${Date.now()}`,
  });
  console.log('Razorpay Test Order Created:', {
    id: rpOrder.id,
    amount: rpOrder.amount,
    currency: rpOrder.currency,
    status: rpOrder.status,
  });

  console.log('\n=== 4. Brevo Email Verification ===');
  const recipient = process.env.EMAIL_TEST_RECIPIENT;
  if (!recipient) {
    console.log('EMAIL_TEST_RECIPIENT not set; skipping live send.');
  } else {
    const emailRes = await deliverTransactionalEmail({
      template: 'CUSTOM',
      toEmail: recipient,
      toName: 'EduSphere Test Recipient',
      subject: 'EduSphere Controlled Integration Verification',
      htmlContent: '<p>This is a controlled verification email from EduSphere local backend.</p>',
    });
    console.log('Brevo Result:', emailRes);
  }

  console.log('\n=== 5. Redis Verification ===');
  const ping = await pingRedis();
  console.log('Redis Ping:', ping);
  if (ping.connected) {
    await setCache('verify:smoke', { ok: true }, 30);
    const cached = await getCache<{ ok: boolean }>('verify:smoke');
    await delCache('verify:smoke');
    console.log('Redis Cache Roundtrip:', cached);
  }

  await closeRedis();
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('Verification failed:', err instanceof Error ? err.message : err);
  await closeRedis();
  await prisma.$disconnect();
  process.exit(1);
});
