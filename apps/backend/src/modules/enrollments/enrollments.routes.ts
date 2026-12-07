import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import { enqueueOutboxEvent } from '../../services/outbox.service';
import {
  buildCompletionSummaryFromEnrollment,
  ensureLessonUnlocked,
  recalculateEnrollmentProgress,
  syncEnrollmentCompletion,
  validateCoursePrerequisites,
} from '../../services/policy.service';

const router = Router();

// My Learning (Learner's enrollments)
router.get('/enrollments', requireAuth, async (req, res, next) => {
  try {
    const enrollments = await prisma.enrollment.findMany({
      where: { userId: req.user!.id },
      orderBy: { updatedAt: 'desc' },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            slug: true,
            shortDescription: true,
            thumbnailUrl: true,
            difficulty: true,
            durationMinutes: true,
            certificateEnabled: true,
            certificateRequirement: { select: { policyVersion: true } },
            category: { select: { name: true } },
            topics: {
              select: {
                lessons: {
                  where: { isDeleted: false },
                  select: { id: true, title: true, isMandatory: true },
                },
              },
            },
            assessments: {
              where: { isMandatory: true, isPublished: true },
              select: {
                id: true,
                title: true,
                passingPercentage: true,
                versions: { select: { id: true } },
              },
            },
            assignments: {
              where: { isMandatory: true, isPublished: true },
              select: { id: true, title: true, passingPercentage: true },
            },
          },
        },
        lessonProgress: { select: { lessonId: true, isCompleted: true } },
        assessmentAttempts: {
          select: {
            assessmentVersionId: true,
            result: {
              select: { isPublished: true, passed: true, earnedMarks: true, totalMarks: true },
            },
          },
        },
        submissions: {
          orderBy: { submissionNumber: 'desc' },
          select: {
            assignmentId: true,
            status: true,
            grade: {
              select: { isPublished: true, passed: true, totalMarks: true, maxMarks: true },
            },
          },
        },
        certificate: { select: { id: true, certificateNumber: true, isRevoked: true } },
      },
    });
    const enriched = enrollments.map((e) => {
      const s = buildCompletionSummaryFromEnrollment(e);
      return {
        id: e.id,
        userId: e.userId,
        courseId: e.courseId,
        status: e.status,
        progressPercentage: e.progressPercentage,
        enrolledAt: e.enrolledAt,
        completedAt: e.completedAt,
        lastAccessedAt: e.lastAccessedAt,
        lastLessonId: e.lastLessonId,
        course: {
          id: e.course.id,
          title: e.course.title,
          slug: e.course.slug,
          shortDescription: e.course.shortDescription,
          thumbnailUrl: e.course.thumbnailUrl,
          difficulty: e.course.difficulty,
          durationMinutes: e.course.durationMinutes,
          certificateEnabled: e.course.certificateEnabled,
          category: e.course.category,
        },
        certificate: e.certificate,
        completionSummary: s,
      };
    });
    sendSuccess(res, { enrollments: enriched });
  } catch (err) {
    next(err);
  }
});

// Enroll in a FREE course
router.post(
  '/enrollments',
  requireAuth,
  validateBody(z.object({ courseId: z.string().min(1, 'Course ID is required.') })),
  async (req, res, next) => {
    try {
      const { courseId } = req.body as { courseId: string };
      const course = await prisma.course.findUnique({ where: { id: courseId } });
      if (!course || course.status !== 'PUBLISHED') {
        throw Errors.notFound('Course');
      }

      if (!course.isFree && course.pricePaise > 0) {
        throw new AppError({
          statusCode: 400,
          code: 'PAYMENT_VERIFICATION_FAILED',
          message: 'This is a paid course. Complete checkout to activate your enrollment.',
        });
      }

      const existing = await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: req.user!.id, courseId } },
      });
      if (existing) {
        throw Errors.alreadyEnrolled(course.title);
      }

      await validateCoursePrerequisites(req.user!.id, courseId);

      const enrollment = await prisma.$transaction(async (tx) => {
        const created = await tx.enrollment.create({
          data: {
            userId: req.user!.id,
            courseId,
            status: 'ACTIVE',
            progressPercentage: 0,
            lastAccessedAt: new Date(),
          },
        });

        await tx.notification.create({
          data: {
            userId: req.user!.id,
            title: `Enrolled in ${course.title}`,
            message: `You have successfully enrolled in ${course.title}.`,
            type: 'SUCCESS',
            linkUrl: `/learn/${course.id}`,
          },
        });

        await enqueueOutboxEvent({
          eventType: 'EMAIL_SEND',
          dedupKey: `enroll:${created.id}`,
          payload: {
            template: 'ENROLLMENT_CONFIRMED',
            toEmail: req.user!.email,
            toName: req.user!.fullName,
            courseTitle: course.title,
          },
          tx,
        });

        return created;
      });

      sendSuccess(
        res,
        {
          enrollment,
          message: `You have successfully enrolled in ${course.title}.`,
        },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// Get Course Player state + curriculum + progress
router.get('/progress/courses/:courseId', requireAuth, async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: req.user!.id, courseId } },
      include: {
        lessonProgress: true,
        videoProgress: true,
      },
    });
    if (!enrollment || !['ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
      throw Errors.accessDenied('Enroll in this course to access its lessons.');
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        topics: {
          orderBy: { orderIndex: 'asc' },
          include: {
            lessons: {
              where: { isDeleted: false },
              orderBy: { orderIndex: 'asc' },
              select: {
                id: true,
                title: true,
                slug: true,
                type: true,
                durationSeconds: true,
                orderIndex: true,
                isMandatory: true,
                isSequential: true,
                resources: true,
              },
            },
          },
        },
        assessments: {
          where: { isPublished: true },
          select: { id: true, title: true, timeLimitMinutes: true, maxAttempts: true, passingPercentage: true, deadlineAt: true },
        },
        assignments: {
          where: { isPublished: true },
          select: { id: true, title: true, maxMarks: true, deadlineAt: true },
        },
      },
    });

    if (!course) throw Errors.notFound('Course');

    sendSuccess(res, { enrollment, course });
  } catch (err) {
    next(err);
  }
});

// Get Lesson Content (enforces server-side lock!)
router.get('/progress/courses/:courseId/lessons/:lessonId', requireAuth, async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const lessonId = String(req.params.lessonId);

    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: req.user!.id, courseId } },
    });
    if (!enrollment || !['ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
      throw Errors.accessDenied('Enroll in this course to access this lesson.');
    }

    await ensureLessonUnlocked(enrollment.id, lessonId);

    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { resources: true },
    });
    if (!lesson || lesson.isDeleted) throw Errors.notFound('Lesson');

    await prisma.enrollment.update({
      where: { id: enrollment.id },
      data: { lastLessonId: lessonId, lastAccessedAt: new Date() },
    });

    const videoProgress = await prisma.videoProgress.findUnique({
      where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
    });

    sendSuccess(res, { lesson, videoProgress });
  } catch (err) {
    next(err);
  }
});

// Mark lesson complete (idempotent)
router.post('/progress/lessons/:lessonId/complete', requireAuth, async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { select: { courseId: true } } },
    });
    if (!lesson || lesson.isDeleted) throw Errors.notFound('Lesson');

    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: req.user!.id, courseId: lesson.topic.courseId } },
    });
    if (!enrollment || !['ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
      throw Errors.accessDenied('You must be enrolled in this course to track lesson progress.');
    }

    await ensureLessonUnlocked(enrollment.id, lessonId);

    await prisma.lessonProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
      update: { isCompleted: true, completedAt: new Date() },
      create: { enrollmentId: enrollment.id, lessonId, isCompleted: true, completedAt: new Date() },
    });

    await prisma.learningActivity.create({
      data: {
        userId: req.user!.id,
        enrollmentId: enrollment.id,
        activityType: 'LESSON_COMPLETE',
        entityId: lessonId,
      },
    });

    const progressPercentage = await recalculateEnrollmentProgress(enrollment.id);
    const completionSummary = await syncEnrollmentCompletion(enrollment.id);

    sendSuccess(res, {
      lessonId,
      progressPercentage,
      academicStatus: completionSummary.academicStatus,
      academicStatusLabel: completionSummary.academicStatusLabel,
      message: 'Your lesson progress has been saved.',
    });
  } catch (err) {
    next(err);
  }
});

// Video position persistence
router.post('/progress/lessons/:lessonId/video', requireAuth, async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const positionSeconds = Math.max(0, Number(req.body?.positionSeconds ?? 0));
    const durationSeconds = Math.max(0, Number(req.body?.durationSeconds ?? 0));

    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { select: { courseId: true } } },
    });
    if (!lesson) throw Errors.notFound('Lesson');

    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: req.user!.id, courseId: lesson.topic.courseId } },
    });
    if (!enrollment) throw Errors.accessDenied('Enrollment required.');

    const videoProgress = await prisma.videoProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
      update: { positionSeconds, durationSeconds },
      create: { enrollmentId: enrollment.id, lessonId, positionSeconds, durationSeconds },
    });

    sendSuccess(res, { videoProgress });
  } catch (err) {
    next(err);
  }
});

export default router;
