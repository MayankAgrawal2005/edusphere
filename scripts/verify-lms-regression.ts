/**
 * Cross-Role LMS Workflow Regression Verification
 * Runs against live running Docker backend (http://localhost:4001/api/v1)
 * Uses synthetic test course + cleans up after completion.
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), 'apps/backend/.env') });

import { PrismaClient } from '@prisma/client';

const API_BASE = process.env.API_BASE_URL || 'http://localhost:4001/api/v1';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || '12345678';
const prisma = new PrismaClient();

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function login(email: string) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    data?: { user: { id: string; fullName: string } };
    error?: { message: string };
  };
  const setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie') ?? ''].filter(Boolean);
  const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
  assert(
    res.ok && json.success && json.data?.user && cookieHeader,
    `Login failed for ${email} (status ${res.status}): ${JSON.stringify(json)}`
  );
  return { accessToken: cookieHeader, user: json.data.user };
}

async function api<T>(cookie: string, urlPath: string, init?: RequestInit): Promise<{ status: number; json: { success: boolean; data?: T; error?: { code: string; message: string } } }> {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      ...(init?.headers ?? {}),
    },
  });
  const json = (await res.json()) as { success: boolean; data?: T; error?: { code: string; message: string } };
  return { status: res.status, json };
}

async function main() {
  const runId = Date.now().toString().slice(-6);
  let createdCourseId: string | null = null;
  let uploadedAssetId: string | null = null;

  try {
    console.log('1. Logging in demo accounts...');
    const admin = await login('admin@edusphere.test');
    const author = await login('neha@edusphere.test');
    const instructor = await login('rahul@edusphere.test');
    const assessor = await login('amit@edusphere.test');
    const learner = await login('priya@edusphere.test');

    const catRes = await api<{ categories: Array<{ id: string }> }>(author.accessToken, '/categories');
    const categoryId = catRes.json.data!.categories[0].id;

    console.log('2. Course Author creates controlled test course...');
    const courseRes = await api<{ course: { id: string } }>(author.accessToken, '/courses', {
      method: 'POST',
      body: JSON.stringify({
        title: `Regression Test Course ${runId}`,
        slug: `regression-test-course-${runId}`,
        shortDescription: 'Automated cross-role LMS workflow regression course.',
        detailedDescription: 'Verifies curriculum builder, multi-question assessments, rubrics, staff allocation, file auth, completion, and certificates.',
        categoryId,
        difficulty: 'BEGINNER',
        durationMinutes: 60,
        isFree: true,
        pricePaise: 0,
        learningOutcomes: ['Verify curriculum', 'Verify grading'],
        requirements: ['None'],
        certificateEnabled: true,
      }),
    });
    assert(courseRes.status === 201 && courseRes.json.data?.course.id, 'Course creation failed');
    createdCourseId = courseRes.json.data.course.id;

    console.log('3. Author adds 2 topics and 4 lessons + resource...');
    const t1 = await api<{ topic: { id: string } }>(author.accessToken, '/topics', {
      method: 'POST',
      body: JSON.stringify({ courseId: createdCourseId, title: 'Topic 1: Foundations', orderIndex: 1 }),
    });
    const t2 = await api<{ topic: { id: string } }>(author.accessToken, '/topics', {
      method: 'POST',
      body: JSON.stringify({ courseId: createdCourseId, title: 'Topic 2: Applied Practice', orderIndex: 2 }),
    });
    assert(t1.status === 201 && t2.status === 201, 'Topics creation failed');

    const lessonIds: string[] = [];
    const lessonSpecs = [
      { topicId: t1.json.data!.topic.id, title: 'Lesson 1: Intro Video', type: 'VIDEO', videoProvider: 'youtube', videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', orderIndex: 1 },
      { topicId: t1.json.data!.topic.id, title: 'Lesson 2: Core Reading', type: 'TEXT', orderIndex: 2 },
      { topicId: t2.json.data!.topic.id, title: 'Lesson 3: SQL Guide', type: 'TEXT', orderIndex: 1 },
      { topicId: t2.json.data!.topic.id, title: 'Lesson 4: Summary', type: 'TEXT', orderIndex: 2 },
    ];
    for (const spec of lessonSpecs) {
      const lRes = await api<{ lesson: { id: string } }>(author.accessToken, '/lessons', {
        method: 'POST',
        body: JSON.stringify({
          ...spec,
          slug: `${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${runId}`,
          contentMarkdown: '# Lesson Content\n\nVerified markdown content.',
          durationSeconds: 300,
          isMandatory: true,
          isSequential: true,
        }),
      });
      assert(lRes.status === 201, `Lesson creation failed: ${spec.title}`);
      lessonIds.push(lRes.json.data!.lesson.id);
    }

    const resAttach = await api(author.accessToken, `/lessons/${lessonIds[0]}/resources`, {
      method: 'POST',
      body: JSON.stringify({ title: 'Study Cheat Sheet', externalUrl: 'https://example.com/sheet.pdf' }),
    });
    assert(resAttach.status === 201, 'Lesson resource attach failed');

    console.log('4. Author creates 2 multi-question assessments (4 questions each, varied correct answers)...');
    const makeQuestions = (prefix: string) => [
      {
        prompt: `${prefix} Q1`,
        allowMultiple: false,
        marks: 5,
        options: [
          { label: 'Wrong A', isCorrect: false },
          { label: 'Correct B', isCorrect: true },
          { label: 'Wrong C', isCorrect: false },
          { label: 'Wrong D', isCorrect: false },
        ],
      },
      {
        prompt: `${prefix} Q2`,
        allowMultiple: false,
        marks: 5,
        options: [
          { label: 'Wrong A', isCorrect: false },
          { label: 'Wrong B', isCorrect: false },
          { label: 'Correct C', isCorrect: true },
          { label: 'Wrong D', isCorrect: false },
        ],
      },
      {
        prompt: `${prefix} Q3`,
        allowMultiple: false,
        marks: 5,
        options: [
          { label: 'Wrong A', isCorrect: false },
          { label: 'Wrong B', isCorrect: false },
          { label: 'Wrong C', isCorrect: false },
          { label: 'Correct D', isCorrect: true },
        ],
      },
      {
        prompt: `${prefix} Q4`,
        allowMultiple: false,
        marks: 5,
        options: [
          { label: 'Correct A', isCorrect: true },
          { label: 'Wrong B', isCorrect: false },
          { label: 'Wrong C', isCorrect: false },
          { label: 'Wrong D', isCorrect: false },
        ],
      },
    ];

    const a1 = await api<{ assessment: { id: string } }>(author.accessToken, '/assessments', {
      method: 'POST',
      body: JSON.stringify({
        courseId: createdCourseId,
        title: 'Assessment 1: Fundamentals',
        timeLimitMinutes: 20,
        maxAttempts: 2,
        passingPercentage: 50,
        isMandatory: true,
        questions: makeQuestions('A1'),
      }),
    });
    const a2 = await api<{ assessment: { id: string } }>(author.accessToken, '/assessments', {
      method: 'POST',
      body: JSON.stringify({
        courseId: createdCourseId,
        title: 'Assessment 2: Applied',
        timeLimitMinutes: 20,
        maxAttempts: 2,
        passingPercentage: 50,
        isMandatory: true,
        questions: makeQuestions('A2'),
      }),
    });
    assert(a1.status === 201 && a2.status === 201, 'Assessments creation failed');

    console.log('5. Author creates 2 assignments with multiple rubric criteria...');
    const assign1 = await api<{ assignment: { id: string } }>(author.accessToken, '/assignments', {
      method: 'POST',
      body: JSON.stringify({
        courseId: createdCourseId,
        title: 'Assignment 1: Data Cleaning',
        description: 'Clean and document the sample dataset.',
        instructions: 'Upload your notes and file.',
        maxMarks: 50,
        passingPercentage: 50,
        isMandatory: true,
        criteria: [
          { title: 'Data Cleaning', maxMarks: 30, weight: 1 },
          { title: 'Documentation', maxMarks: 20, weight: 1 },
        ],
      }),
    });
    const assign2 = await api<{ assignment: { id: string } }>(author.accessToken, '/assignments', {
      method: 'POST',
      body: JSON.stringify({
        courseId: createdCourseId,
        title: 'Assignment 2: SQL Analysis',
        description: 'Write analytical SQL queries.',
        instructions: 'Submit your SQL summary.',
        maxMarks: 40,
        passingPercentage: 50,
        isMandatory: true,
        criteria: [
          { title: 'Query Accuracy', maxMarks: 25, weight: 1 },
          { title: 'Readability', maxMarks: 15, weight: 1 },
        ],
      }),
    });
    assert(assign1.status === 201 && assign2.status === 201, 'Assignments creation failed');

    console.log('6. Author submits course for review...');
    const subRev = await api(author.accessToken, `/courses/${createdCourseId}/submit-review`, { method: 'POST' });
    assert(subRev.status === 200, 'Submit for review failed');

    console.log('7. Admin tests role-mismatch rejection & readiness gate...');
    const pubBlocked = await api(admin.accessToken, `/admin/courses/${createdCourseId}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'PUBLISH' }),
    });
    assert(pubBlocked.status === 400 && pubBlocked.json.error?.code === 'COURSE_NOT_READY_FOR_PUBLISH', 'Expected publish readiness block');

    const mismatch = await api(admin.accessToken, `/admin/courses/${createdCourseId}/assign-staff`, {
      method: 'POST',
      body: JSON.stringify({ userId: author.user.id, roleCode: 'INSTRUCTOR' }),
    });
    assert(mismatch.status === 422 && mismatch.json.error?.code === 'STAFF_ROLE_MISMATCH', `Expected STAFF_ROLE_MISMATCH, got ${mismatch.status}`);

    console.log('8. Admin assigns Instructor & Assessor, tests removal & re-assignment, then publishes...');
    const assignInstr = await api<{ assignment: { id: string } }>(admin.accessToken, `/admin/courses/${createdCourseId}/assign-staff`, {
      method: 'POST',
      body: JSON.stringify({ userId: instructor.user.id, roleCode: 'INSTRUCTOR' }),
    });
    const assignAsses1 = await api<{ assignment: { id: string } }>(admin.accessToken, `/admin/courses/${createdCourseId}/assign-staff`, {
      method: 'POST',
      body: JSON.stringify({ userId: assessor.user.id, roleCode: 'ASSESSOR' }),
    });
    assert(assignInstr.status === 201 && assignAsses1.status === 201, 'Valid staff assignment failed');

    const removeAsses = await api(admin.accessToken, `/admin/courses/${createdCourseId}/staff/${assignAsses1.json.data!.assignment.id}`, {
      method: 'DELETE',
    });
    assert(removeAsses.status === 200, 'Staff removal failed');

    const detailAfterRemove = await api<{ course: { staffAssignments: Array<{ id: string }> } }>(
      admin.accessToken,
      `/admin/courses/${createdCourseId}/review-detail`
    );
    assert(detailAfterRemove.json.data!.course.staffAssignments.length === 1, 'Removed staff still present in DB');

    await api(admin.accessToken, `/admin/courses/${createdCourseId}/assign-staff`, {
      method: 'POST',
      body: JSON.stringify({ userId: assessor.user.id, roleCode: 'ASSESSOR' }),
    });

    const pubOk = await api(admin.accessToken, `/admin/courses/${createdCourseId}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'PUBLISH' }),
    });
    assert(pubOk.status === 200, `Course publish failed: ${pubOk.json.error?.message}`);

    console.log('9. Learner enrolls & completes lessons sequentially...');
    const enrRes = await api<{ enrollment: { id: string } }>(learner.accessToken, '/enrollments', {
      method: 'POST',
      body: JSON.stringify({ courseId: createdCourseId }),
    });
    assert(enrRes.status === 201, 'Learner enrollment failed');
    const enrollmentId = enrRes.json.data!.enrollment.id;

    // Sequential lock check on lesson 2 before lesson 1
    const lockedTry = await api(learner.accessToken, `/progress/lessons/${lessonIds[1]}/complete`, { method: 'POST' });
    assert(
      lockedTry.status === 403 && lockedTry.json.error?.code === 'LESSON_LOCKED',
      `Expected LESSON_LOCKED, got ${lockedTry.status}: ${JSON.stringify(lockedTry.json)}`
    );

    for (const lid of lessonIds) {
      const comp = await api(learner.accessToken, `/progress/lessons/${lid}/complete`, { method: 'POST' });
      assert(comp.status === 200, `Lesson complete failed for ${lid}`);
    }

    console.log('10. Learner takes both multi-question assessments & Python grades them...');
    for (const aid of [a1.json.data!.assessment.id, a2.json.data!.assessment.id]) {
      const startRes = await api<{ attempt: { id: string } }>(learner.accessToken, `/assessments/${aid}/attempts`, {
        method: 'POST',
      });
      assert(startRes.status === 201, 'Start attempt failed');
      const attemptId = startRes.json.data!.attempt.id;

      const qRes = await api<{
        attempt: {
          assessmentVersion: {
            questions: Array<{ id: string; options: Array<{ id: string; isCorrect?: boolean }> }>;
          };
        };
      }>(learner.accessToken, `/attempts/${attemptId}`);

      // Verify correct answers are NOT exposed during IN_PROGRESS
      assert(
        qRes.json.data!.attempt.assessmentVersion.questions[0].options[0].isCorrect === undefined,
        'SECURITY: isCorrect exposed during active attempt!'
      );

      // Fetch real correct option IDs from DB for test answering
      const dbQs = await prisma.question.findMany({
        where: { id: { in: qRes.json.data!.attempt.assessmentVersion.questions.map((q) => q.id) } },
        include: { options: true },
      });
      for (const dq of dbQs) {
        const correctOpt = dq.options.find((o) => o.isCorrect)!;
        await api(learner.accessToken, `/attempts/${attemptId}/answers`, {
          method: 'PUT',
          body: JSON.stringify({ questionId: dq.id, selectedOptionIds: [correctOpt.id] }),
        });
      }

      const subAtt = await api<{ result: { passed: boolean; earnedMarks: string; totalMarks: string } }>(
        learner.accessToken,
        `/attempts/${attemptId}/submit`,
        { method: 'POST' }
      );
      assert(subAtt.status === 200 && subAtt.json.data!.result.passed, 'Assessment grading failed');
    }

    console.log('11. Learner uploads private attachment & submits both assignments...');
    const form = new FormData();
    form.append('file', new Blob(['Sample assignment evidence PDF'], { type: 'application/pdf' }), 'evidence.pdf');
    form.append('purpose', 'assignment');
    const upRes = await fetch(`${API_BASE}/uploads`, {
      method: 'POST',
      headers: { Cookie: learner.accessToken },
      body: form,
    });
    const upJson = (await upRes.json()) as { success: boolean; data?: { asset: { id: string } } };
    assert(upRes.ok && upJson.data?.asset.id, 'File upload failed');
    uploadedAssetId = upJson.data.asset.id;

    const sub1 = await api<{ submission: { id: string } }>(
      learner.accessToken,
      `/assignments/${assign1.json.data!.assignment.id}/submissions`,
      {
        method: 'POST',
        body: JSON.stringify({ textContent: 'Completed data cleaning submission.', fileAssetIds: [uploadedAssetId] }),
      }
    );
    const sub2 = await api<{ submission: { id: string } }>(
      learner.accessToken,
      `/assignments/${assign2.json.data!.assignment.id}/submissions`,
      {
        method: 'POST',
        body: JSON.stringify({ textContent: 'Completed SQL analysis submission.', fileAssetIds: [] }),
      }
    );
    assert(sub1.status === 201 && sub2.status === 201, 'Assignment submission failed');

    console.log('12. Verifying private file authorization (Assigned Assessor YES, Course Author NO)...');
    const assessorDl = await api<{ signedUrl: string }>(assessor.accessToken, `/uploads/${uploadedAssetId}/signed-url`);
    assert(assessorDl.status === 200 && assessorDl.json.data?.signedUrl, 'Assigned assessor could not get signedUrl');

    const authorDl = await api(author.accessToken, `/uploads/${uploadedAssetId}/signed-url`);
    assert(authorDl.status === 403 && authorDl.json.error?.code === 'ACCESS_DENIED', 'Course author should be denied access to student submission file');

    console.log('13. Verifying certificate withheld while assignment awaits evaluation...');
    const certBlocked = await api(learner.accessToken, `/certificates/claim/${enrollmentId}`, { method: 'POST' });
    assert(certBlocked.status === 400, 'Certificate should be withheld while assignments await evaluation');

    console.log('14. Instructor verifies learner progress & Assessor publishes rubric grades...');
    const instrView = await api<{ enrollment: { progressPercentage: string } }>(
      instructor.accessToken,
      `/instructor/students/${learner.user.id}/courses/${createdCourseId}`
    );
    assert(instrView.status === 200, 'Instructor could not view student detail');

    for (const [subId, assignObj] of [
      [sub1.json.data!.submission.id, assign1.json.data!.assignment],
      [sub2.json.data!.submission.id, assign2.json.data!.assignment],
    ] as const) {
      const dbAssign = await prisma.assignment.findUnique({
        where: { id: assignObj.id },
        include: { rubric: { include: { criteria: true } } },
      });
      const gradeRes = await api(assessor.accessToken, `/grading/submissions/${subId}`, {
        method: 'POST',
        body: JSON.stringify({
          scores: dbAssign!.rubric!.criteria.map((c) => ({
            criterionId: c.id,
            score: Number(c.maxMarks),
          })),
          feedback: 'Well structured and accurate.',
          publish: true,
        }),
      });
      assert(gradeRes.status === 200, 'Assessor grade publish failed');
    }

    console.log('15. Verifying course completion, certificate claim, PDF download & QR verification...');
    const certClaim = await api<{ certificate: { id: string; certificateNumber: string } }>(
      learner.accessToken,
      `/certificates/claim/${enrollmentId}`,
      { method: 'POST' }
    );
    assert(certClaim.status === 201 || certClaim.status === 200, 'Certificate claim failed after all requirements met');
    const cert = certClaim.json.data!.certificate;

    const pdfRes = await fetch(`${API_BASE}/certificates/${cert.id}/download`, {
      headers: { Cookie: learner.accessToken },
    });
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert(pdfRes.ok && pdfBuf.subarray(0, 4).toString() === '%PDF', 'Certificate PDF download failed');

    const verifyRes = await api<{ valid: boolean }>(learner.accessToken, `/certificates/verify/${cert.certificateNumber}`);
    assert(verifyRes.status === 200 && verifyRes.json.data?.valid === true, 'Certificate QR verification failed');

    console.log('\nALL 15 CROSS-ROLE LMS WORKFLOW REGRESSION STEPS PASSED!');
  } finally {
    if (createdCourseId) {
      console.log('Cleaning up synthetic test course...');
      await prisma.certificate.deleteMany({ where: { courseId: createdCourseId } });
      await prisma.course.deleteMany({ where: { id: createdCourseId } });
    }
    if (uploadedAssetId) {
      await prisma.fileAsset.deleteMany({ where: { id: uploadedAssetId } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
