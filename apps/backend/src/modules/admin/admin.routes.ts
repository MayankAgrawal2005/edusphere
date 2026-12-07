import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { RoleCode } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { requireAuth, requireRoles } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import { hashToken } from '../auth/auth.service';
import { enqueueOutboxEvent } from '../../services/outbox.service';
import { recordAuditLog } from '../../services/audit.service';

const router = Router();

// Admin Overview Metrics (real DB queries)
router.get('/admin/overview', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const [
      totalUsers,
      activeUsers,
      totalCourses,
      publishedCourses,
      pendingReviewCourses,
      totalEnrollments,
      issuedCertificates,
      failedJobs,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.course.count(),
      prisma.course.count({ where: { status: 'PUBLISHED' } }),
      prisma.course.count({ where: { status: 'IN_REVIEW' } }),
      prisma.enrollment.count(),
      prisma.certificate.count({ where: { isRevoked: false } }),
      prisma.failedJob.count({ where: { resolvedAt: null } }),
    ]);

    sendSuccess(res, {
      metrics: {
        totalUsers,
        activeUsers,
        totalCourses,
        publishedCourses,
        pendingReviewCourses,
        totalEnrollments,
        issuedCertificates,
        failedJobs,
      },
    });
  } catch (err) {
    next(err);
  }
});

// List Users with Search/Role/Status Filters
router.get('/users', requireAuth, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const role = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    const users = await prisma.user.findMany({
      where: {
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(role ? { roles: { some: { role: { code: role as RoleCode } } } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        isEmailVerified: true,
        lastLoginAt: true,
        createdAt: true,
        roles: { include: { role: { select: { code: true, name: true } } } },
      },
    });
    sendSuccess(res, { users });
  } catch (err) {
    next(err);
  }
});

// Activate / Deactivate Account
router.patch('/users/:userId/status', requireAuth, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const userId = String(req.params.userId);
    const isActive = Boolean(req.body?.isActive);
    if (userId === req.user!.id && !isActive) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'You cannot deactivate your own administrator account.',
      });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({ where: { id: userId }, data: { isActive } });
      if (!isActive) {
        await tx.refreshSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await recordAuditLog({
        actorId: req.user!.id,
        action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        entityType: 'User',
        entityId: userId,
        tx,
      });
      return u;
    });
    sendSuccess(res, {
      user: { id: updated.id, isActive: updated.isActive },
      message: isActive ? 'User account activated.' : 'User account deactivated.',
    });
  } catch (err) {
    next(err);
  }
});

// Invite Staff
router.post(
  '/staff/invitations',
  requireAuth,
  requireRoles('ADMIN'),
  validateBody(
    z.object({
      email: z.string().trim().email('Please enter a valid email address.'),
      fullName: z.string().trim().min(2).max(120),
      roleCode: z.enum(['INSTRUCTOR', 'COURSE_AUTHOR', 'ASSESSOR', 'ADMIN']),
    })
  ),
  async (req, res, next) => {
    try {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const invite = await prisma.staffInvitation.create({
        data: {
          email: req.body.email.toLowerCase(),
          fullName: req.body.fullName,
          roleCode: req.body.roleCode,
          tokenHash: hashToken(rawToken),
          invitedById: req.user!.id,
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        },
      });
      await enqueueOutboxEvent({
        eventType: 'EMAIL_SEND',
        dedupKey: `staff-invite:${invite.id}`,
        payload: {
          template: 'STAFF_INVITATION',
          toEmail: invite.email,
          toName: invite.fullName,
          inviteToken: rawToken,
        },
      });
      await recordAuditLog({
        actorId: req.user!.id,
        action: 'STAFF_INVITED',
        entityType: 'StaffInvitation',
        entityId: invite.id,
        details: { email: invite.email, roleCode: invite.roleCode },
      });
      sendSuccess(res, { invitation: invite, message: 'Staff invitation created and queued.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

// Assign Staff to Course
router.post(
  '/admin/courses/:courseId/assign-staff',
  requireAuth,
  requireRoles('ADMIN'),
  validateBody(
    z.object({
      userId: z.string().min(1),
      roleCode: z.enum(['INSTRUCTOR', 'COURSE_AUTHOR', 'ASSESSOR']),
    })
  ),
  async (req, res, next) => {
    try {
      const courseId = String(req.params.courseId);
      const assignment = await prisma.courseStaffAssignment.upsert({
        where: {
          courseId_userId_roleCode: {
            courseId,
            userId: req.body.userId,
            roleCode: req.body.roleCode,
          },
        },
        update: {},
        create: {
          courseId,
          userId: req.body.userId,
          roleCode: req.body.roleCode,
          assignedBy: req.user!.id,
        },
      });
      await recordAuditLog({
        actorId: req.user!.id,
        action: 'COURSE_STAFF_ASSIGNED',
        entityType: 'Course',
        entityId: courseId,
        details: { staffUserId: req.body.userId, roleCode: req.body.roleCode },
      });
      sendSuccess(res, {
        assignment,
        message: 'The staff member has been assigned to this course successfully.',
      });
    } catch (err) {
      next(err);
    }
  }
);

// Course Review Workflow (Approve / Request Changes / Archive)
router.post(
  '/admin/courses/:courseId/review',
  requireAuth,
  requireRoles('ADMIN'),
  validateBody(
    z.object({
      decision: z.enum(['PUBLISH', 'REQUEST_CHANGES', 'ARCHIVE']),
      reviewNotes: z.string().trim().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const courseId = String(req.params.courseId);
      const course = await prisma.course.findUnique({ where: { id: courseId } });
      if (!course) throw Errors.notFound('Course');

      const targetStatus =
        req.body.decision === 'PUBLISH'
          ? 'PUBLISHED'
          : req.body.decision === 'REQUEST_CHANGES'
            ? 'CHANGES_REQUESTED'
            : 'ARCHIVED';

      const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.course.update({
          where: { id: courseId },
          data: {
            status: targetStatus,
            reviewNotes: req.body.reviewNotes ?? null,
            ...(targetStatus === 'PUBLISHED' ? { publishedAt: new Date() } : {}),
            ...(targetStatus === 'ARCHIVED' ? { archivedAt: new Date() } : {}),
          },
        });
        await tx.courseChangeHistory.create({
          data: {
            courseId,
            actorId: req.user!.id,
            action: `ADMIN_${req.body.decision}`,
            fromStatus: course.status,
            toStatus: targetStatus,
            detailsJson: req.body.reviewNotes ? { notes: req.body.reviewNotes } : undefined,
          },
        });
        await recordAuditLog({
          actorId: req.user!.id,
          action: `COURSE_${req.body.decision}`,
          entityType: 'Course',
          entityId: courseId,
          tx,
        });
        return c;
      });

      const msg =
        targetStatus === 'PUBLISHED'
          ? 'Your course has been published and is now available in the catalog.'
          : targetStatus === 'ARCHIVED'
            ? 'Course has been archived safely.'
            : 'Changes requested from the course author.';

      sendSuccess(res, { course: updated, message: msg });
    } catch (err) {
      next(err);
    }
  }
);

// Integration Activity, Failed Jobs, and Audit Logs
router.get('/admin/integrations', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const activities = await prisma.integrationActivity.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    sendSuccess(res, { activities });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/failed-jobs', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const jobs = await prisma.failedJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    sendSuccess(res, { jobs });
  } catch (err) {
    next(err);
  }
});

router.post('/admin/failed-jobs/:jobId/retry', requireAuth, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const jobId = String(req.params.jobId);
    const job = await prisma.failedJob.findUnique({ where: { id: jobId } });
    if (!job || !job.canRetry || job.resolvedAt) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'This job is not eligible for retry.',
      });
    }
    await prisma.$transaction(async (tx) => {
      if (job.outboxEventId) {
        await tx.outboxEvent.update({
          where: { id: job.outboxEventId },
          data: { status: 'PENDING', nextRunAt: new Date(), attempts: 0 },
        });
      }
      await tx.failedJob.update({
        where: { id: jobId },
        data: { retriedAt: new Date(), resolvedAt: new Date() },
      });
    });
    sendSuccess(res, { message: 'Failed job has been re-queued for execution.' });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/audit-logs', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { actor: { select: { id: true, fullName: true, email: true } } },
    });
    sendSuccess(res, { logs });
  } catch (err) {
    next(err);
  }
});

export default router;
