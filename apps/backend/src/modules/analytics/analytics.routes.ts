import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { requireAuth, requireRoles } from '../../middleware/auth';
import { sendSuccess } from '../../utils/response';
import { Errors } from '../../utils/errors';
import { pythonClient } from '../../integrations/python.client';

const router = Router();

router.get(
  '/analytics/courses/:courseId',
  requireAuth,
  requireRoles('INSTRUCTOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const courseId = String(req.params.courseId);
      if (!req.user!.roles.includes('ADMIN')) {
        const assigned = await prisma.courseStaffAssignment.findFirst({
          where: { courseId, userId: req.user!.id },
        });
        if (!assigned) throw Errors.accessDenied('You are not assigned to this course.');
      }

      const [enrollments, results, submissions, failedAttemptsByUser] = await Promise.all([
        prisma.enrollment.findMany({
          where: { courseId },
          include: { user: { select: { id: true, fullName: true, email: true } } },
        }),
        prisma.assessmentResult.findMany({
          where: { attempt: { enrollment: { courseId } } },
          select: { percentage: true, passed: true },
        }),
        prisma.assignmentSubmission.findMany({
          where: { assignment: { courseId } },
          select: { id: true, userId: true, status: true },
        }),
        prisma.assessmentAttempt.groupBy({
          by: ['userId'],
          where: { enrollment: { courseId }, result: { passed: false } },
          _count: { id: true },
        }),
      ]);

      const failedMap = new Map<string, number>(
        failedAttemptsByUser.map((f) => [f.userId, f._count.id])
      );

      const completionPayload = {
        course_id: courseId,
        enrollments: enrollments.map((e) => ({
          status: e.status,
          progress_percentage: Number(e.progressPercentage),
        })),
        assessment_results: results.map((r) => ({
          percentage: Number(r.percentage),
          passed: r.passed,
        })),
        assignment_submissions: submissions,
      };

      const cohortPayload = {
        course_id: courseId,
        enrollments: enrollments.map((e) => ({
          progress_percentage: Number(e.progressPercentage),
        })),
      };

      const atRiskPayload = {
        course_id: courseId,
        learners: enrollments.map((e) => ({
          user_id: e.userId,
          full_name: e.user.fullName,
          email: e.user.email,
          last_accessed_at: e.lastAccessedAt?.toISOString() ?? null,
          failed_attempts: failedMap.get(e.userId) ?? 0,
          overdue_assignments: 0,
          progress_percentage: Number(e.progressPercentage),
          status: e.status,
        })),
      };

      const [summary, cohort, atRisk] = await Promise.all([
        pythonClient.courseCompletionAnalytics(completionPayload),
        pythonClient.cohortPerformanceAnalytics(cohortPayload),
        pythonClient.atRiskAnalytics(atRiskPayload),
      ]);

      sendSuccess(res, { summary, cohort, atRisk });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
