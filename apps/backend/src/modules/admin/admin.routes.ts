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
      totalLearners,
      activeInstructors,
      courseAuthors,
      assessors,
      totalCourses,
      publishedCourses,
      pendingReviewCourses,
      totalEnrollments,
      pendingEvaluations,
      issuedCertificates,
      paymentAgg,
      failedJobs,
      recentAudits,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.userRole.count({ where: { role: { code: 'LEARNER' } } }),
      prisma.userRole.count({ where: { role: { code: 'INSTRUCTOR' }, user: { isActive: true } } }),
      prisma.userRole.count({ where: { role: { code: 'COURSE_AUTHOR' } } }),
      prisma.userRole.count({ where: { role: { code: 'ASSESSOR' } } }),
      prisma.course.count(),
      prisma.course.count({ where: { status: 'PUBLISHED' } }),
      prisma.course.count({ where: { status: 'IN_REVIEW' } }),
      prisma.enrollment.count(),
      prisma.assignmentSubmission.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
      prisma.certificate.count({ where: { isRevoked: false } }),
      prisma.payment.aggregate({
        where: { status: 'CAPTURED' },
        _sum: { amountPaise: true },
        _count: { id: true },
      }),
      prisma.failedJob.count({ where: { resolvedAt: null } }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { actor: { select: { fullName: true, email: true } } },
      }),
    ]);

    sendSuccess(res, {
      metrics: {
        totalUsers,
        activeUsers,
        totalLearners,
        activeInstructors,
        courseAuthors,
        assessors,
        totalCourses,
        publishedCourses,
        pendingReviewCourses,
        totalEnrollments,
        pendingEvaluations,
        issuedCertificates,
        verifiedPaymentsPaise: paymentAgg._sum.amountPaise ?? 0,
        verifiedPaymentsCount: paymentAgg._count.id ?? 0,
        failedJobs,
      },
      recentAudits,
    });
  } catch (err) {
    next(err);
  }
});

// Staff Management (Staff users + Invitations)
router.get('/admin/staff', requireAuth, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const role = typeof req.query.role === 'string' ? req.query.role.trim() : '';

    const [staffUsers, invitations] = await Promise.all([
      prisma.user.findMany({
        where: {
          roles: {
            some: {
              role: {
                code: role
                  ? (role as RoleCode)
                  : { in: ['INSTRUCTOR', 'COURSE_AUTHOR', 'ASSESSOR', 'ADMIN'] },
              },
            },
          },
          ...(search
            ? {
                OR: [
                  { fullName: { contains: search, mode: 'insensitive' } },
                  { email: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          isEmailVerified: true,
          createdAt: true,
          roles: { include: { role: { select: { code: true, name: true } } } },
          courseStaffAssignments: {
            include: { course: { select: { id: true, title: true } } },
          },
        },
      }),
      prisma.staffInvitation.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { invitedBy: { select: { fullName: true } } },
      }),
    ]);

    sendSuccess(res, { staffUsers, invitations });
  } catch (err) {
    next(err);
  }
});

// Learner Management
router.get('/admin/learners', requireAuth, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const learners = await prisma.user.findMany({
      where: {
        roles: { some: { role: { code: 'LEARNER' } } },
        ...(status === 'active' ? { isActive: true } : status === 'inactive' ? { isActive: false } : {}),
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        isEmailVerified: true,
        createdAt: true,
        lastLoginAt: true,
        enrollments: { select: { id: true, status: true, progressPercentage: true } },
        _count: { select: { certificates: true } },
      },
    });
    sendSuccess(res, { learners });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/learners/:userId', requireAuth, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const userId = String(req.params.userId);
    const learner = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        isEmailVerified: true,
        createdAt: true,
        lastLoginAt: true,
        profile: true,
        enrollments: {
          include: {
            course: { select: { id: true, title: true, slug: true } },
            certificate: { select: { id: true, certificateNumber: true, issuedAt: true, isRevoked: true } },
          },
        },
        certificates: { include: { course: { select: { title: true } } } },
      },
    });
    if (!learner) throw Errors.notFound('Learner');
    sendSuccess(res, { learner });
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

// Activate / Deactivate Account (protects last active ADMIN)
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

    if (!isActive) {
      const target = await prisma.user.findUnique({
        where: { id: userId },
        include: { roles: { include: { role: true } } },
      });
      const isAdmin = target?.roles.some((r) => r.role.code === 'ADMIN');
      if (isAdmin) {
        const activeAdmins = await prisma.user.count({
          where: { isActive: true, roles: { some: { role: { code: 'ADMIN' } } } },
        });
        if (activeAdmins <= 1) {
          throw new AppError({
            statusCode: 400,
            code: 'VALIDATION_FAILED',
            message: 'Cannot deactivate the last active administrator account.',
          });
        }
      }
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
      message: isActive ? 'Account activated successfully.' : 'Account deactivated successfully.',
    });
  } catch (err) {
    next(err);
  }
});

// Invite Staff (invalidates previous pending invitations for the same email)
router.post(
  '/staff/invitations',
  requireAuth,
  requireRoles('ADMIN'),
  validateBody(
    z.object({
      email: z.string().trim().email('Please enter a valid email address.'),
      fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
      roleCode: z.enum(['INSTRUCTOR', 'COURSE_AUTHOR', 'ASSESSOR', 'ADMIN']),
    })
  ),
  async (req, res, next) => {
    try {
      const normalizedEmail = (req.body.email as string).toLowerCase();
      const rawToken = crypto.randomBytes(32).toString('hex');

      const invite = await prisma.$transaction(async (tx) => {
        // Invalidate any prior unused invitations for this email
        await tx.staffInvitation.updateMany({
          where: { email: normalizedEmail, acceptedAt: null, expiresAt: { gt: new Date() } },
          data: { expiresAt: new Date(Date.now() - 1000) },
        });

        const created = await tx.staffInvitation.create({
          data: {
            email: normalizedEmail,
            fullName: req.body.fullName,
            roleCode: req.body.roleCode,
            tokenHash: hashToken(rawToken),
            invitedById: req.user!.id,
            expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
          },
        });

        await enqueueOutboxEvent({
          eventType: 'EMAIL_SEND',
          dedupKey: `staff-invite:${created.id}`,
          payload: {
            template: 'STAFF_INVITATION',
            toEmail: created.email,
            toName: created.fullName,
            inviteToken: rawToken,
          },
          tx,
        });

        await recordAuditLog({
          actorId: req.user!.id,
          action: 'STAFF_INVITED',
          entityType: 'StaffInvitation',
          entityId: created.id,
          details: { email: created.email, roleCode: created.roleCode },
          tx,
        });

        return created;
      });

      sendSuccess(
        res,
        {
          invitation: invite,
          message: `Staff invitation queued for ${invite.email}.`,
        },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/staff/invitations/:invitationId/resend',
  requireAuth,
  requireRoles('ADMIN'),
  async (req, res, next) => {
    try {
      const invitationId = String(req.params.invitationId);
      const oldInvite = await prisma.staffInvitation.findUnique({ where: { id: invitationId } });
      if (!oldInvite) throw Errors.notFound('Staff invitation');
      if (oldInvite.acceptedAt) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'This invitation has already been accepted.',
        });
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const newInvite = await prisma.$transaction(async (tx) => {
        await tx.staffInvitation.update({
          where: { id: invitationId },
          data: { expiresAt: new Date(Date.now() - 1000) },
        });
        const created = await tx.staffInvitation.create({
          data: {
            email: oldInvite.email,
            fullName: oldInvite.fullName,
            roleCode: oldInvite.roleCode,
            tokenHash: hashToken(rawToken),
            invitedById: req.user!.id,
            expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
          },
        });
        await enqueueOutboxEvent({
          eventType: 'EMAIL_SEND',
          dedupKey: `staff-invite:${created.id}`,
          payload: {
            template: 'STAFF_INVITATION',
            toEmail: created.email,
            toName: created.fullName,
            inviteToken: rawToken,
          },
          tx,
        });
        return created;
      });

      sendSuccess(res, {
        invitation: newInvite,
        message: `A new invitation has been queued for ${newInvite.email}.`,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Course Full Review Detail for Admin
router.get('/admin/courses/:courseId/review-detail', requireAuth, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        category: true,
        author: { select: { id: true, fullName: true, email: true } },
        staffAssignments: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        prerequisites: { include: { prerequisiteCourse: { select: { id: true, title: true } } } },
        certificateRequirement: true,
        topics: {
          orderBy: { orderIndex: 'asc' },
          include: {
            lessons: {
              where: { isDeleted: false },
              orderBy: { orderIndex: 'asc' },
              include: { resources: true },
            },
          },
        },
        assessments: {
          include: {
            versions: {
              orderBy: { versionNumber: 'desc' },
              take: 1,
              include: { questions: { include: { options: true } } },
            },
          },
        },
        assignments: {
          include: { rubric: { include: { criteria: { orderBy: { orderIndex: 'asc' } } } } },
        },
        changeHistory: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { actor: { select: { fullName: true } } },
        },
      },
    });
    if (!course) throw Errors.notFound('Course');
    sendSuccess(res, { course });
  } catch (err) {
    next(err);
  }
});

// Assign / Remove Staff on Course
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

router.delete('/admin/courses/:courseId/staff/:assignmentId', requireAuth, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const assignmentId = String(req.params.assignmentId);
    await prisma.courseStaffAssignment.delete({ where: { id: assignmentId } });
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'COURSE_STAFF_REMOVED',
      entityType: 'CourseStaffAssignment',
      entityId: assignmentId,
    });
    sendSuccess(res, { message: 'Staff assignment removed successfully.' });
  } catch (err) {
    next(err);
  }
});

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

      if (req.body.decision === 'REQUEST_CHANGES' && (!req.body.reviewNotes || req.body.reviewNotes.length < 5)) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'Please provide clear feedback explaining what changes are required.',
          fieldErrors: { reviewNotes: ['Feedback is required when requesting changes.'] },
        });
      }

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

// Academic Operations & Finance Admin Reports
router.get('/admin/enrollments', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const enrollments = await prisma.enrollment.findMany({
      orderBy: { enrolledAt: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        course: { select: { id: true, title: true } },
      },
    });
    sendSuccess(res, { enrollments });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/assessments', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const assessments = await prisma.assessment.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, title: true } },
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: { _count: { select: { attempts: true, questions: true } } },
        },
      },
    });
    sendSuccess(res, { assessments });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/assignments', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const assignments = await prisma.assignment.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, title: true } },
        _count: { select: { submissions: true } },
      },
    });
    sendSuccess(res, { assignments });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/certificates', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const certificates = await prisma.certificate.findMany({
      orderBy: { issuedAt: 'desc' },
      include: {
        user: { select: { fullName: true, email: true } },
        course: { select: { title: true } },
      },
    });
    sendSuccess(res, { certificates });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/payments', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const orders = await prisma.paymentOrder.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { fullName: true, email: true } },
        course: { select: { title: true } },
        payments: true,
      },
    });
    sendSuccess(res, { orders });
  } catch (err) {
    next(err);
  }
});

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
