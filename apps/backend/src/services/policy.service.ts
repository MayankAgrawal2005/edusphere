import { prisma } from '../config/prisma';
import { AppError, Errors } from '../utils/errors';
import { ErrorCodes, formatDateTimeIST } from '@edusphere/shared';

export async function detectCircularCoursePrerequisite(courseId: string, prereqCourseId: string): Promise<void> {
  if (courseId === prereqCourseId) {
    throw new AppError({
      statusCode: 400,
      code: ErrorCodes.CIRCULAR_PREREQUISITE,
      message: 'A course cannot be a prerequisite of itself.',
    });
  }

  const visited = new Set<string>([courseId]);
  const queue = [prereqCourseId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) {
      throw new AppError({
        statusCode: 400,
        code: ErrorCodes.CIRCULAR_PREREQUISITE,
        message: 'Adding this prerequisite would create a circular dependency between courses.',
      });
    }
    visited.add(current);
    const deps = await prisma.coursePrerequisite.findMany({
      where: { courseId: current },
      select: { prerequisiteCourseId: true },
    });
    for (const d of deps) queue.push(d.prerequisiteCourseId);
  }
}

export async function validateCoursePrerequisites(userId: string, courseId: string): Promise<void> {
  const prereqs = await prisma.coursePrerequisite.findMany({
    where: { courseId },
    include: { prerequisiteCourse: { select: { id: true, title: true } } },
  });
  if (prereqs.length === 0) return;

  const targetCourse = await prisma.course.findUnique({ where: { id: courseId }, select: { title: true } });

  for (const p of prereqs) {
    const completed = await prisma.enrollment.findFirst({
      where: {
        userId,
        courseId: p.prerequisiteCourseId,
        status: 'COMPLETED',
      },
    });
    if (!completed) {
      throw Errors.prerequisiteNotMet(
        p.prerequisiteCourse.title,
        targetCourse?.title ?? 'this course'
      );
    }
  }
}

export async function ensureLessonUnlocked(enrollmentId: string, lessonId: string): Promise<void> {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      topic: { select: { courseId: true, orderIndex: true } },
      prerequisites: { include: { prerequisiteLesson: { select: { id: true, title: true } } } },
    },
  });
  if (!lesson || lesson.isDeleted) {
    throw Errors.notFound('Lesson');
  }

  // Explicit lesson prerequisites
  for (const req of lesson.prerequisites) {
    const prog = await prisma.lessonProgress.findUnique({
      where: { enrollmentId_lessonId: { enrollmentId, lessonId: req.prerequisiteLessonId } },
    });
    if (!prog?.isCompleted) {
      throw Errors.lessonLocked(req.prerequisiteLesson.title);
    }
  }

  // Sequential unlocking check
  if (lesson.isSequential) {
    const allLessons = await prisma.lesson.findMany({
      where: { topic: { courseId: lesson.topic.courseId }, isDeleted: false },
      include: { topic: { select: { orderIndex: true } } },
      orderBy: [{ topic: { orderIndex: 'asc' } }, { orderIndex: 'asc' }],
    });

    const idx = allLessons.findIndex((l) => l.id === lessonId);
    if (idx > 0) {
      const prev = allLessons[idx - 1];
      const prevProg = await prisma.lessonProgress.findUnique({
        where: { enrollmentId_lessonId: { enrollmentId, lessonId: prev.id } },
      });
      if (!prevProg?.isCompleted) {
        throw Errors.lessonLocked(prev.title);
      }
    }
  }
}

export async function recalculateEnrollmentProgress(enrollmentId: string): Promise<number> {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true, courseId: true },
  });
  if (!enrollment) throw Errors.notFound('Enrollment');

  const [totalLessons, completedLessons] = await Promise.all([
    prisma.lesson.count({
      where: { topic: { courseId: enrollment.courseId }, isDeleted: false },
    }),
    prisma.lessonProgress.count({
      where: { enrollmentId, isCompleted: true, lesson: { isDeleted: false } },
    }),
  ]);

  const pct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 10000) / 100 : 100;

  await prisma.enrollment.update({
    where: { id: enrollmentId },
    data: { progressPercentage: pct, lastAccessedAt: new Date() },
  });

  return pct;
}

export interface CompletionRequirementItem {
  type: 'LESSON' | 'ASSESSMENT' | 'ASSIGNMENT';
  id: string;
  title: string;
  status: 'COMPLETED' | 'PASSED' | 'PENDING' | 'AWAITING_EVALUATION' | 'FAILED';
  detail: string;
  actionHref: string;
}

export type AcademicStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'ASSESSMENT_PENDING'
  | 'ASSIGNMENT_PENDING'
  | 'AWAITING_EVALUATION'
  | 'REQUIREMENTS_NOT_PASSED'
  | 'COMPLETED';

export interface EnrollmentWithCompletionRelations {
  id: string;
  userId: string;
  courseId: string;
  status: string;
  course: {
    id: string;
    certificateEnabled: boolean;
    certificateRequirement: { policyVersion: number } | null;
    topics: Array<{
      lessons: Array<{ id: string; title: string; isMandatory: boolean }>;
    }>;
    assessments: Array<{
      id: string;
      title: string;
      passingPercentage: unknown;
      versions: Array<{ id: string }>;
    }>;
    assignments: Array<{
      id: string;
      title: string;
      passingPercentage: unknown;
    }>;
  };
  lessonProgress: Array<{ lessonId: string; isCompleted: boolean }>;
  assessmentAttempts: Array<{
    assessmentVersionId: string;
    result: {
      isPublished: boolean;
      passed: boolean;
      earnedMarks: unknown;
      totalMarks: unknown;
    } | null;
  }>;
  submissions: Array<{
    assignmentId: string;
    status: string;
    grade: {
      isPublished: boolean;
      passed: boolean;
      totalMarks: unknown;
      maxMarks: unknown;
    } | null;
  }>;
  certificate: { id: string } | null;
}

export function buildCompletionSummaryFromEnrollment(enrollment: EnrollmentWithCompletionRelations) {
  const allLessons = enrollment.course.topics.flatMap((t) => t.lessons);
  const mandatoryLessons = allLessons.filter((l) => l.isMandatory);
  const completedSet = new Set(
    enrollment.lessonProgress.filter((p) => p.isCompleted).map((p) => p.lessonId)
  );

  const completedTotal = allLessons.filter((l) => completedSet.has(l.id)).length;
  const completedMandatory = mandatoryLessons.filter((l) => completedSet.has(l.id)).length;
  const lessonPercentage =
    allLessons.length > 0 ? Math.round((completedTotal / allLessons.length) * 100) : 100;

  const missingRequirements: CompletionRequirementItem[] = [];
  const reasons: string[] = [];

  const remainingLessons = mandatoryLessons.filter((l) => !completedSet.has(l.id));
  if (remainingLessons.length > 0) {
    reasons.push(`Complete ${remainingLessons.length} remaining mandatory lesson(s).`);
    for (const l of remainingLessons.slice(0, 3)) {
      missingRequirements.push({
        type: 'LESSON',
        id: l.id,
        title: l.title,
        status: 'PENDING',
        detail: 'Mandatory lesson not yet completed.',
        actionHref: `/learn/${enrollment.courseId}`,
      });
    }
  }

  let assessmentsPassed = 0;
  let assessmentsFailed = 0;
  let assessmentsPending = 0;

  for (const assess of enrollment.course.assessments) {
    const versionIds = new Set(assess.versions.map((v) => v.id));
    const relevantAttempts = enrollment.assessmentAttempts.filter((a) =>
      versionIds.has(a.assessmentVersionId)
    );
    const passed = relevantAttempts.some((a) => a.result?.isPublished && a.result.passed);
    if (passed) {
      assessmentsPassed++;
    } else if (relevantAttempts.some((a) => a.result?.isPublished && !a.result.passed)) {
      assessmentsFailed++;
      const latest = relevantAttempts.find((a) => a.result?.isPublished);
      const msg = `Pass the mandatory assessment "${assess.title}" (latest score: ${latest?.result?.earnedMarks}/${latest?.result?.totalMarks}, required: ${assess.passingPercentage}%).`;
      reasons.push(msg);
      missingRequirements.push({
        type: 'ASSESSMENT',
        id: assess.id,
        title: assess.title,
        status: 'FAILED',
        detail: msg,
        actionHref: `/learn/${enrollment.courseId}`,
      });
    } else {
      assessmentsPending++;
      const msg = `Complete and pass the mandatory assessment "${assess.title}".`;
      reasons.push(msg);
      missingRequirements.push({
        type: 'ASSESSMENT',
        id: assess.id,
        title: assess.title,
        status: 'PENDING',
        detail: msg,
        actionHref: `/learn/${enrollment.courseId}`,
      });
    }
  }

  let assignmentsPassed = 0;
  let assignmentsAwaitingEval = 0;
  let assignmentsFailed = 0;
  let assignmentsPendingSub = 0;

  for (const assign of enrollment.course.assignments) {
    const subs = enrollment.submissions.filter((s) => s.assignmentId === assign.id);
    const passedSub = subs.find((s) => s.grade?.isPublished && s.grade.passed);
    if (passedSub) {
      assignmentsPassed++;
      continue;
    }

    const latestSub = subs[0];
    if (!latestSub) {
      assignmentsPendingSub++;
      const msg = `Submit and pass the mandatory assignment "${assign.title}".`;
      reasons.push(msg);
      missingRequirements.push({
        type: 'ASSIGNMENT',
        id: assign.id,
        title: assign.title,
        status: 'PENDING',
        detail: msg,
        actionHref: '/learner/assignments',
      });
    } else if (
      latestSub.status === 'SUBMITTED' ||
      latestSub.status === 'UNDER_REVIEW' ||
      (latestSub.grade && !latestSub.grade.isPublished)
    ) {
      assignmentsAwaitingEval++;
      const msg = `Your assignment "${assign.title}" has been submitted and is awaiting assessor evaluation. Your certificate will become available after all mandatory requirements are passed.`;
      reasons.push(msg);
      missingRequirements.push({
        type: 'ASSIGNMENT',
        id: assign.id,
        title: assign.title,
        status: 'AWAITING_EVALUATION',
        detail: msg,
        actionHref: '/learner/assignments',
      });
    } else if (latestSub.grade?.isPublished && !latestSub.grade.passed) {
      assignmentsFailed++;
      const reqMarks = Math.ceil((Number(assign.passingPercentage) / 100) * Number(latestSub.grade.maxMarks));
      const msg = `Your assignment score is ${latestSub.grade.totalMarks}/${latestSub.grade.maxMarks}. The required passing score is ${reqMarks}/${latestSub.grade.maxMarks} (${assign.passingPercentage}%). Review your feedback and available resubmission options.`;
      reasons.push(msg);
      missingRequirements.push({
        type: 'ASSIGNMENT',
        id: assign.id,
        title: assign.title,
        status: 'FAILED',
        detail: msg,
        actionHref: '/learner/assignments',
      });
    }
  }

  const allRequirementsMet = reasons.length === 0;

  let academicStatus: AcademicStatus = 'IN_PROGRESS';
  if (allRequirementsMet) {
    academicStatus = 'COMPLETED';
  } else if (assignmentsAwaitingEval > 0) {
    academicStatus = 'AWAITING_EVALUATION';
  } else if (assignmentsFailed > 0 || assessmentsFailed > 0) {
    academicStatus = 'REQUIREMENTS_NOT_PASSED';
  } else if (assignmentsPendingSub > 0 && remainingLessons.length === 0 && assessmentsPending === 0) {
    academicStatus = 'ASSIGNMENT_PENDING';
  } else if (assessmentsPending > 0 && remainingLessons.length === 0) {
    academicStatus = 'ASSESSMENT_PENDING';
  } else if (
    completedTotal === 0 &&
    enrollment.assessmentAttempts.length === 0 &&
    enrollment.submissions.length === 0
  ) {
    academicStatus = 'NOT_STARTED';
  }

  const statusLabels: Record<AcademicStatus, string> = {
    NOT_STARTED: 'Not Started',
    IN_PROGRESS: 'In Progress',
    ASSESSMENT_PENDING: 'Assessment Pending',
    ASSIGNMENT_PENDING: 'Assignment Pending',
    AWAITING_EVALUATION: 'Awaiting Assignment Evaluation',
    REQUIREMENTS_NOT_PASSED: 'Requirements Not Passed',
    COMPLETED: 'Completed',
  };

  const certificateEligible = enrollment.course.certificateEnabled && allRequirementsMet;
  const certificateStatus = !enrollment.course.certificateEnabled
    ? 'DISABLED'
    : enrollment.certificate
      ? 'ISSUED'
      : certificateEligible
        ? 'ELIGIBLE'
        : 'PENDING';

  return {
    lessonCompletion: {
      completed: completedTotal,
      total: allLessons.length,
      mandatoryCompleted: completedMandatory,
      mandatoryTotal: mandatoryLessons.length,
      percentage: lessonPercentage,
    },
    assessmentCompletion: {
      passed: assessmentsPassed,
      totalMandatory: enrollment.course.assessments.length,
      pending: assessmentsPending,
      failed: assessmentsFailed,
    },
    assignmentCompletion: {
      passed: assignmentsPassed,
      totalMandatory: enrollment.course.assignments.length,
      awaitingEvaluation: assignmentsAwaitingEval,
      failed: assignmentsFailed,
      pendingSubmission: assignmentsPendingSub,
    },
    academicStatus,
    academicStatusLabel: statusLabels[academicStatus],
    certificateEligible,
    certificateStatus,
    reasons: enrollment.course.certificateEnabled
      ? reasons
      : ['Certificates are not enabled for this course.'],
    missingRequirements,
  };
}

export async function computeEnrollmentCompletionSummary(enrollmentId: string) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      course: {
        include: {
          certificateRequirement: true,
          topics: {
            include: {
              lessons: {
                where: { isDeleted: false },
                select: { id: true, title: true, isMandatory: true },
              },
            },
          },
          assessments: {
            where: { isMandatory: true, isPublished: true },
            include: { versions: true },
          },
          assignments: {
            where: { isMandatory: true, isPublished: true },
          },
        },
      },
      lessonProgress: true,
      assessmentAttempts: { include: { result: true } },
      submissions: {
        orderBy: { submissionNumber: 'desc' },
        include: { grade: true },
      },
      certificate: true,
    },
  });

  if (!enrollment) throw Errors.notFound('Enrollment');

  const computed = buildCompletionSummaryFromEnrollment(enrollment);
  return {
    enrollment,
    ...computed,
  };
}

export async function syncEnrollmentCompletion(enrollmentId: string) {
  const summary = await computeEnrollmentCompletionSummary(enrollmentId);
  if (summary.academicStatus === 'COMPLETED' && summary.enrollment.status !== 'COMPLETED') {
    await prisma.$transaction([
      prisma.enrollment.update({
        where: { id: enrollmentId },
        data: { status: 'COMPLETED', completedAt: new Date() },
      }),
      prisma.courseCompletion.upsert({
        where: { enrollmentId },
        update: {
          policySnapshot: {
            verifiedAt: new Date().toISOString(),
            lessons: summary.lessonCompletion,
            assessments: summary.assessmentCompletion,
            assignments: summary.assignmentCompletion,
          },
        },
        create: {
          enrollmentId,
          policySnapshot: {
            verifiedAt: new Date().toISOString(),
            lessons: summary.lessonCompletion,
            assessments: summary.assessmentCompletion,
            assignments: summary.assignmentCompletion,
          },
        },
      }),
    ]);
  }
  return summary;
}

export async function checkCertificateEligibility(enrollmentId: string) {
  const summary = await computeEnrollmentCompletionSummary(enrollmentId);
  return {
    eligible: summary.certificateEligible,
    reasons: summary.reasons,
    enrollment: summary.enrollment,
    summary,
  };
}

export function formatDeadlineIST(date?: Date | null): string | undefined {
  return date ? formatDateTimeIST(date) : undefined;
}
