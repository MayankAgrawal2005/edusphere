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

export async function checkCertificateEligibility(enrollmentId: string) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      course: {
        include: {
          certificateRequirement: true,
          assessments: { where: { isMandatory: true, isPublished: true }, include: { versions: true } },
          assignments: { where: { isMandatory: true, isPublished: true } },
        },
      },
      lessonProgress: true,
      assessmentAttempts: { include: { result: true } },
      submissions: { include: { grade: true } },
      certificate: true,
    },
  });

  if (!enrollment) throw Errors.notFound('Enrollment');
  if (!enrollment.course.certificateEnabled) {
    return { eligible: false, reasons: ['Certificates are not enabled for this course.'] };
  }

  const reasons: string[] = [];
  const mandatoryLessons = await prisma.lesson.findMany({
    where: { topic: { courseId: enrollment.courseId }, isMandatory: true, isDeleted: false },
    select: { id: true, title: true },
  });

  const completedSet = new Set(
    enrollment.lessonProgress.filter((p) => p.isCompleted).map((p) => p.lessonId)
  );
  const remainingLessons = mandatoryLessons.filter((l) => !completedSet.has(l.id));
  if (remainingLessons.length > 0) {
    reasons.push(`Complete ${remainingLessons.length} remaining mandatory lesson(s).`);
  }

  for (const assess of enrollment.course.assessments) {
    const versionIds = new Set(assess.versions.map((v) => v.id));
    const passed = enrollment.assessmentAttempts.some(
      (a) => versionIds.has(a.assessmentVersionId) && a.result?.isPublished && a.result.passed
    );
    if (!passed) {
      reasons.push(`Pass the mandatory assessment "${assess.title}".`);
    }
  }

  for (const assign of enrollment.course.assignments) {
    const passed = enrollment.submissions.some(
      (s) => s.assignmentId === assign.id && s.grade?.isPublished && s.grade.passed
    );
    if (!passed) {
      reasons.push(`Complete and pass the mandatory assignment "${assign.title}".`);
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    enrollment,
  };
}

export function formatDeadlineIST(date?: Date | null): string | undefined {
  return date ? formatDateTimeIST(date) : undefined;
}
