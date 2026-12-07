const FRONTEND_URL = process.env.SMOKE_FRONTEND_URL || 'http://localhost:3000';
const BACKEND_URL = process.env.SMOKE_BACKEND_URL || 'http://localhost:4000';
const PYTHON_URL = process.env.SMOKE_PYTHON_URL || 'http://localhost:8000';

async function loginViaProxy(email: string, password: string) {
  const res = await fetch(`${FRONTEND_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json()) as {
    success: boolean;
    data?: { user: { id: string; email: string; roles: string[] } };
    error?: { code: string; message: string };
  };
  const setCookie = res.headers.getSetCookie?.() ?? [res.headers.get('set-cookie') || ''];
  const cookieHeader = setCookie
    .map((c) => c.split(';')[0])
    .filter(Boolean)
    .join('; ');
  return { status: res.status, body, cookieHeader };
}

async function main() {
  console.log('=== 1. Frontend & Backend & Python Health ===');
  const [homeRes, apiHealthRes, pyHealthRes] = await Promise.all([
    fetch(FRONTEND_URL),
    fetch(`${BACKEND_URL}/ready`),
    fetch(`${PYTHON_URL}/health`),
  ]);
  const homeHtml = await homeRes.text();
  if (homeRes.status !== 200 || !homeHtml.includes('EduSphere')) {
    throw new Error(`Frontend homepage check failed: status=${homeRes.status}`);
  }
  console.log('Frontend homepage: 200 OK');
  console.log('Backend /ready:', await apiHealthRes.json());
  console.log('Python /health:', await pyHealthRes.json());

  console.log('\n=== 2. Course Catalog via Next.js Same-Origin Proxy ===');
  const coursesRes = await fetch(`${FRONTEND_URL}/api/v1/courses`);
  const coursesJson = (await coursesRes.json()) as {
    success: boolean;
    data: { courses: Array<{ id: string; slug: string; title: string; isFree: boolean; pricePaise: number }> };
  };
  if (!coursesJson.success || coursesJson.data.courses.length < 3) {
    throw new Error('Catalog did not return expected seeded courses');
  }
  console.log(
    'Published Courses:',
    coursesJson.data.courses.map((c) => `${c.title} (${c.isFree ? 'Free' : c.pricePaise + 'p'})`)
  );

  console.log('\n=== 3. Invalid Login Meaningful Error Check ===');
  const badLogin = await loginViaProxy('rohan@edusphere.test', 'wrongpass123');
  if (badLogin.status !== 401 || badLogin.body.error?.code !== 'INVALID_CREDENTIALS') {
    throw new Error(`Expected 401 INVALID_CREDENTIALS, got ${badLogin.status}`);
  }
  console.log('Invalid login message:', badLogin.body.error.message);

  console.log('\n=== 4. All Five Role Logins ===');
  const demoAccounts = [
    'admin@edusphere.test',
    'rahul@edusphere.test',
    'neha@edusphere.test',
    'amit@edusphere.test',
    'rohan@edusphere.test',
    'priya@edusphere.test',
  ];
  const sessions: Record<string, string> = {};
  for (const email of demoAccounts) {
    const r = await loginViaProxy(email, '12345678');
    if (r.status !== 200 || !r.body.success || !r.cookieHeader) {
      throw new Error(`Login failed for ${email}: status=${r.status}`);
    }
    sessions[email] = r.cookieHeader;
    console.log(`Logged in: ${email} -> roles=${r.body.data?.user.roles.join(',')}`);
  }

  console.log('\n=== 5. Locked Sequential Lesson Rejection ===');
  const sqlCourse = coursesJson.data.courses.find((c) => c.slug === 'sql-and-database-essentials');
  if (sqlCourse) {
    const playerRes = await fetch(`${FRONTEND_URL}/api/v1/progress/courses/${sqlCourse.id}`, {
      headers: { Cookie: sessions['priya@edusphere.test'] },
    });
    const playerJson = (await playerRes.json()) as {
      data: { course: { topics: Array<{ lessons: Array<{ id: string; title: string }> }> } };
    };
    const lessons = playerJson.data.course.topics.flatMap((t) => t.lessons);
    if (lessons.length >= 2) {
      const lockedRes = await fetch(
        `${FRONTEND_URL}/api/v1/progress/courses/${sqlCourse.id}/lessons/${lessons[1].id}`,
        { headers: { Cookie: sessions['priya@edusphere.test'] } }
      );
      const lockedJson = (await lockedRes.json()) as { error?: { code: string; message: string } };
      if (lockedRes.status !== 403 || lockedJson.error?.code !== 'LESSON_LOCKED') {
        throw new Error(`Expected 403 LESSON_LOCKED, got ${lockedRes.status}`);
      }
      console.log('Locked lesson rejected as expected:', lockedJson.error.message);
    }
  }

  console.log('\n=== 6. Razorpay Test Order via Backend (No Frontend Key Required) ===');
  const paidCourse = coursesJson.data.courses.find((c) => !c.isFree);
  if (paidCourse) {
    const orderRes = await fetch(`${FRONTEND_URL}/api/v1/payments/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessions['rohan@edusphere.test'],
      },
      body: JSON.stringify({ courseId: paidCourse.id }),
    });
    const orderJson = (await orderRes.json()) as {
      success: boolean;
      data?: { order: { providerOrderId: string; amountPaise: number; currency: string }; razorpayKeyId: string };
    };
    if (orderRes.status !== 201 || !orderJson.data?.razorpayKeyId.startsWith('rzp_test_')) {
      throw new Error(`Razorpay order creation failed: status=${orderRes.status}`);
    }
    console.log('Razorpay Order Created:', {
      providerOrderId: orderJson.data.order.providerOrderId,
      amountPaise: orderJson.data.order.amountPaise,
      currency: orderJson.data.order.currency,
      keyPrefix: orderJson.data.razorpayKeyId.slice(0, 9) + '...',
    });
  }

  console.log('\n=== 7. Admin Overview Real Supabase Metrics ===');
  const adminRes = await fetch(`${FRONTEND_URL}/api/v1/admin/overview`, {
    headers: { Cookie: sessions['admin@edusphere.test'] },
  });
  const adminJson = (await adminRes.json()) as { success: boolean; data?: { metrics: Record<string, number> } };
  if (adminRes.status !== 200 || !adminJson.success) {
    throw new Error(`Admin overview failed: status=${adminRes.status}`);
  }
  console.log('Admin Metrics:', adminJson.data?.metrics);
  console.log('\nALL LIVE SMOKE TESTS PASSED.');
}

main().catch((err) => {
  console.error('Smoke test failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
