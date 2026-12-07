import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { requireAuth, requireRoles } from '../../middleware/auth';
import { sendSuccess } from '../../utils/response';
import { Errors } from '../../utils/errors';

const router = Router();

// Instructor: List all students across assigned courses
router.get(
  '/instructor/students',
  requireAuth,
  requireRoles('INSTRUCTOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const isAdmin = req.user!.roles.includes('ADMIN');
      const courseIdFilter = typeof req.query.courseId === 'string' ? req.query.courseId : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

      const assignedCourseIds = isAdmin
        ? undefined
        : (
            await prisma.courseStaffAssignment.findMany({
              where: { userId: req.user!.id, roleCode: 'INSTRUCTOR' },
              select: { courseId: true },
            })
          ).map((a) => a.courseId);

      const enrollments = await prisma.enrollment.findMany({
        where: {
          ...(courseIdFilter
            ? { courseId: courseIdFilter }
            : assignedCourseIds
              ? { courseId: { in: assignedCourseIds } }
              : {}),
          ...(search
            ? {
                user: {
                  OR: [
                    { fullName: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                  ],
                },
              }
            : {}),
        },
        orderBy: { enrolledAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, email: true, isActive: true } },
          course: { select: { id: true, title: true } },
          lessonProgress: { where: { isCompleted: true }, select: { id: true } },
          assessmentAttempts: {
            include: { result: { select: { percentage: true, passed: true } } },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          submissions: {
            include: { grade: { select: { percentage: true, isPublished: true } } },
            orderBy: { submittedAt: 'desc' },
            take: 1,
          },
        },
      });

      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const students = enrollments.map((e) => {
        const latestAttempt = e.assessmentAttempts[0]?.result;
        const latestSub = e.submissions[0];
        const inactive = !e.lastAccessedAt || e.lastAccessedAt < sevenDaysAgo;
        const atRisk = e.status === 'ACTIVE' && (inactive || (latestAttempt && !latestAttempt.passed));
        return {
          enrollmentId: e.id,
          userId: e.user.id,
          fullName: e.user.fullName,
          email: e.user.email,
          courseId: e.course.id,
          courseTitle: e.course.title,
          enrolledAt: e.enrolledAt,
          lastAccessedAt: e.lastAccessedAt,
          completedLessons: e.lessonProgress.length,
          progressPercentage: Number(e.progressPercentage),
          status: e.status,
          latestAssessmentPercentage: latestAttempt ? Number(latestAttempt.percentage) : null,
          latestAssignmentStatus: latestSub?.status ?? 'NONE',
          atRisk: Boolean(atRisk),
        };
      });

      sendSuccess(res, { students });
    } catch (err) {
      next(err);
    }
  }
);

// Instructor: Individual student detail for an assigned course
router.get(
  '/instructor/students/:userId/courses/:courseId',
  requireAuth,
  requireRoles('INSTRUCTOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const userId = String(req.params.userId);
      const courseId = String(req.params.courseId);

      if (!req.user!.roles.includes('ADMIN')) {
        const assigned = await prisma.courseStaffAssignment.findFirst({
          where: { courseId, userId: req.user!.id, roleCode: 'INSTRUCTOR' },
        });
        if (!assigned) throw Errors.accessDenied('You are not assigned to monitor this course.');
      }

      const enrollment = await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        include: {
          user: { select: { id: true, fullName: true, email: true, profile: true } },
          course: {
            select: {
              id: true,
              title: true,
              topics: {
                orderBy: { orderIndex: 'asc' },
                include: { lessons: { where: { isDeleted: false }, orderBy: { orderIndex: 'asc' } } },
              },
            },
          },
          lessonProgress: true,
          assessmentAttempts: {
            include: {
              assessmentVersion: { include: { assessment: { select: { title: true } } } },
              result: true,
            },
            orderBy: { createdAt: 'desc' },
          },
          submissions: {
            include: {
              assignment: { select: { title: true } },
              grade: true,
            },
            orderBy: { submittedAt: 'desc' },
          },
          learningActivities: { orderBy: { createdAt: 'desc' }, take: 20 },
          certificate: true,
        },
      });

      if (!enrollment) throw Errors.notFound('Student enrollment');
      sendSuccess(res, { enrollment });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
