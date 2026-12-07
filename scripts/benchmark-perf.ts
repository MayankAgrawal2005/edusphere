/**
 * Warm API performance benchmark against running Docker backend (http://localhost:4000/api/v1)
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), 'apps/backend/.env') });

const API_BASE = process.env.API_BASE_URL || 'http://localhost:4000/api/v1';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || '12345678';

async function login(email: string) {
  const start = performance.now();
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  const ms = Math.round(performance.now() - start);
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie') ?? ''].filter(Boolean);
  const cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
  return { cookie, ms, ok: res.ok };
}

async function measure(label: string, cookie: string | null, urlPath: string, runs = 3) {
  const times: number[] = [];
  let status = 0;
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    const res = await fetch(`${API_BASE}${urlPath}`, {
      headers: cookie ? { Cookie: cookie } : undefined,
    });
    await res.arrayBuffer();
    status = res.status;
    times.push(Math.round(performance.now() - start));
  }
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const max = sorted[sorted.length - 1];
  console.log(`${label.padEnd(32)} | status=${status} | median=${median}ms | max=${max}ms | samples=[${times.join(',')}]`);
}

async function main() {
  console.log(`Benchmarking ${API_BASE} ...`);
  const admin = await login('admin@edusphere.test');
  console.log(`Login (admin)                    | ok=${admin.ok} | time=${admin.ms}ms`);
  const learner = await login('rohan@edusphere.test');
  const instructor = await login('rahul@edusphere.test');
  const assessor = await login('amit@edusphere.test');
  const author = await login('neha@edusphere.test');

  await measure('Course Catalog (/courses)', null, '/courses');
  await measure('Categories (/categories)', null, '/categories');
  await measure('Course Details (/courses/...)', null, '/courses/introduction-to-python');
  await measure('Learner Enrollments (/enrollments)', learner.cookie, '/enrollments');
  await measure('Learner Attempts (/attempts)', learner.cookie, '/attempts');
  await measure('Learner Assignments (/assignments)', learner.cookie, '/assignments');
  await measure('Admin Overview (/admin/overview)', admin.cookie, '/admin/overview');
  await measure('Admin Staff (/admin/staff)', admin.cookie, '/admin/staff');
  await measure('Author Courses (/courses?scope=author)', author.cookie, '/courses?scope=author');
  await measure('Instructor Students', instructor.cookie, '/instructor/students');
  await measure('Assessor Queue (/submissions/queue)', assessor.cookie, '/submissions/queue');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
