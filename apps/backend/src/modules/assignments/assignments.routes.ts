import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { requireAuth, requireRoles } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import { pythonClient } from '../../integrations/python.client';
import { formatDeadlineIST, syncEnrollmentCompletion } from '../../services/policy.service';
import { recordAuditLog } from '../../services/audit.service';

const router = Router();

async function ensureStaffCourseAccess(userId: string, roles: string[], courseId: string): Promise<void> {
  if (roles.includes('ADMIN')) return;
  const eligibleStaffRoles = roles.filter((r): r is 'INSTRUCTOR' | 'ASSESSOR' =>
    r === 'INSTRUCTOR' || r === 'ASSESSOR'
  );
  if (eligibleStaffRoles.length === 0) {
    throw Errors.accessDenied('Only authorized assessors, instructors, or administrators may access grading.');
  }
  const assignment = await prisma.courseStaffAssignment.findFirst({
    where: {
      courseId,
      userId,
      roleCode: { in: eligibleStaffRoles },
    },
  });
  if (!assignment) {
    throw Errors.accessDenied('You are not assigned to this course in an authorized grading/instructional role.');
  }
}

// Learner: list my assignments & submissions
router.get('/assignments', requireAuth, async (req, res, next) => {
  try {
    const enrollments = await prisma.enrollment.findMany({
      where: { userId: req.user!.id },
      select: { id: true, courseId: true },
    });
    const courseIds = enrollments.map((e) => e.courseId);

    const assignments = await prisma.assignment.findMany({
      where: { courseId: { in: courseIds }, isPublished: true },
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, title: true } },
        rubric: { include: { criteria: { orderBy: { orderIndex: 'asc' } } } },
        submissions: {
          where: { userId: req.user!.id },
          orderBy: { submissionNumber: 'desc' },
          include: {
            attachments: true,
            grade: { include: { rubricScores: true } },
            feedbacks: { where: { isInternal: false }, orderBy: { createdAt: 'desc' } },
          },
        },
      },
    });
    sendSuccess(res, { assignments });
  } catch (err) {
    next(err);
  }
});

// Learner: Submit assignment
const submitAssignmentSchema = z.object({
  textContent: z.string().trim().min(5, 'Please provide your submission notes or solution summary.'),
  fileAssetIds: z.array(z.string()).default([]),
});

router.post(
  '/assignments/:assignmentId/submissions',
  requireAuth,
  validateBody(submitAssignmentSchema),
  async (req, res, next) => {
    try {
      const assignmentId = String(req.params.assignmentId);
      const assignment = await prisma.assignment.findUnique({ where: { id: assignmentId } });
      if (!assignment || !assignment.isPublished) throw Errors.notFound('Assignment');

      if (assignment.deadlineAt && new Date() > assignment.deadlineAt) {
        throw Errors.assignmentDeadlinePassed(formatDeadlineIST(assignment.deadlineAt)!);
      }

      const enrollment = await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: req.user!.id, courseId: assignment.courseId } },
      });
      if (!enrollment || !['ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
        throw Errors.accessDenied('Enroll in this course before submitting assignments.');
      }

      const existing = await prisma.assignmentSubmission.findMany({
        where: { assignmentId, enrollmentId: enrollment.id },
        orderBy: { submissionNumber: 'desc' },
      });

      if (existing.length > 0 && !assignment.allowResubmission) {
        throw Errors.duplicateSubmission();
      }
      if (existing[0] && existing[0].status === 'SUBMITTED') {
        throw Errors.duplicateSubmission();
      }

      const nextNumber = (existing[0]?.submissionNumber ?? 0) + 1;
      const fileAssets = req.body.fileAssetIds.length
        ? await prisma.fileAsset.findMany({
            where: { id: { in: req.body.fileAssetIds }, uploadedById: req.user!.id },
          })
        : [];

      const submission = await prisma.assignmentSubmission.create({
        data: {
          assignmentId,
          enrollmentId: enrollment.id,
          userId: req.user!.id,
          submissionNumber: nextNumber,
          textContent: req.body.textContent,
          status: 'SUBMITTED',
          attachments: {
            create: fileAssets.map((f) => ({
              fileAssetId: f.id,
              fileName: f.originalName,
              mimeType: f.mimeType,
              sizeBytes: f.sizeBytes,
            })),
          },
        },
        include: { attachments: true },
      });

      sendSuccess(
        res,
        {
          submission,
          message: 'Your assignment has been uploaded and submitted for review.',
        },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// Instructor / Assessor: Review Queue
router.get(
  '/submissions/queue',
  requireAuth,
  requireRoles('INSTRUCTOR', 'ASSESSOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const isAdmin = req.user!.roles.includes('ADMIN');
      const eligibleStaffRoles = req.user!.roles.filter((r): r is 'INSTRUCTOR' | 'ASSESSOR' =>
        r === 'INSTRUCTOR' || r === 'ASSESSOR'
      );
      const assignedCourseIds = isAdmin
        ? undefined
        : (
            await prisma.courseStaffAssignment.findMany({
              where: { userId: req.user!.id, roleCode: { in: eligibleStaffRoles } },
              select: { courseId: true },
            })
          ).map((a) => a.courseId);

      const submissions = await prisma.assignmentSubmission.findMany({
        where: assignedCourseIds
          ? { assignment: { courseId: { in: assignedCourseIds } } }
          : undefined,
        orderBy: { submittedAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          assignment: {
            include: {
              course: { select: { id: true, title: true } },
              rubric: { include: { criteria: { orderBy: { orderIndex: 'asc' } } } },
            },
          },
          attachments: true,
          grade: { include: { rubricScores: true } },
          feedbacks: { orderBy: { createdAt: 'desc' } },
        },
      });

      sendSuccess(res, { submissions });
    } catch (err) {
      next(err);
    }
  }
);

// Instructor / Assessor: Grade Submission via Python Rubric Service (with optimistic concurrency check)
const gradeSchema = z.object({
  scores: z.array(
    z.object({
      criterionId: z.string().min(1),
      score: z.coerce.number().min(0),
      comment: z.string().optional(),
    })
  ),
  feedback: z.string().trim().optional(),
  publish: z.boolean().default(false),
  expectedVersionLock: z.coerce.number().int().optional(),
});

router.post(
  '/grading/submissions/:submissionId',
  requireAuth,
  requireRoles('INSTRUCTOR', 'ASSESSOR', 'ADMIN'),
  validateBody(gradeSchema),
  async (req, res, next) => {
    try {
      const submissionId = String(req.params.submissionId);
      const submission = await prisma.assignmentSubmission.findUnique({
        where: { id: submissionId },
        include: {
          assignment: { include: { rubric: { include: { criteria: true } } } },
          grade: true,
        },
      });
      if (!submission) throw Errors.notFound('Submission');

      await ensureStaffCourseAccess(req.user!.id, req.user!.roles, submission.assignment.courseId);

      if (submission.grade?.isPublished) {
        throw Errors.gradeAlreadyPublished();
      }
      if (
        req.body.expectedVersionLock !== undefined &&
        submission.grade &&
        submission.grade.versionLock !== req.body.expectedVersionLock
      ) {
        throw new AppError({
          statusCode: 409,
          code: 'CONCURRENT_MODIFICATION',
          message: 'Another assessor updated this grade. Refresh to view the latest scores before saving.',
        });
      }

      const criteria = submission.assignment.rubric?.criteria ?? [];
      if (criteria.length === 0) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'This assignment does not have rubric criteria configured.',
        });
      }

      const scoreMap = new Map<string, { score: number; comment?: string }>(
        req.body.scores.map((s: { criterionId: string; score: number; comment?: string }) => [s.criterionId, s])
      );

      for (const c of criteria) {
        const entry = scoreMap.get(c.id);
        const val = entry?.score ?? 0;
        if (val > Number(c.maxMarks)) {
          throw Errors.invalidRubricScore(c.title, Number(c.maxMarks), val);
        }
      }

      const computed = await pythonClient.gradeRubric({
        assignment_id: submission.assignmentId,
        passing_percentage: submission.assignment.passingPercentage.toString(),
        criteria: criteria.map((c) => ({
          criterion_id: c.id,
          title: c.title,
          max_marks: c.maxMarks.toString(),
          weight: c.weight.toString(),
          entered_score: String(scoreMap.get(c.id)?.score ?? 0),
        })),
      });

      const savedGrade = await prisma.$transaction(async (tx) => {
        const grade = await tx.assignmentGrade.upsert({
          where: { submissionId },
          update: {
            graderId: req.user!.id,
            totalMarks: computed.total_marks,
            maxMarks: computed.max_marks,
            percentage: computed.percentage,
            passed: computed.passed,
            isPublished: req.body.publish,
            publishedAt: req.body.publish ? new Date() : null,
            versionLock: { increment: 1 },
          },
          create: {
            submissionId,
            graderId: req.user!.id,
            totalMarks: computed.total_marks,
            maxMarks: computed.max_marks,
            percentage: computed.percentage,
            passed: computed.passed,
            isPublished: req.body.publish,
            publishedAt: req.body.publish ? new Date() : null,
          },
        });

        await tx.rubricScore.deleteMany({ where: { assignmentGradeId: grade.id } });
        await tx.rubricScore.createMany({
          data: criteria.map((c) => ({
            assignmentGradeId: grade.id,
            criterionId: c.id,
            score: scoreMap.get(c.id)?.score ?? 0,
            comment: scoreMap.get(c.id)?.comment,
          })),
        });

        await tx.assignmentSubmission.update({
          where: { id: submissionId },
          data: { status: req.body.publish ? 'GRADED' : 'UNDER_REVIEW' },
        });

        if (req.body.feedback) {
          await tx.assignmentFeedback.create({
            data: {
              submissionId,
              authorId: req.user!.id,
              comment: req.body.feedback,
            },
          });
        }

        if (req.body.publish) {
          await tx.notification.create({
            data: {
              userId: submission.userId,
              title: 'Assignment Grade Published',
              message: `Your submission for "${submission.assignment.title}" has been graded.`,
              type: 'SUCCESS',
              linkUrl: '/learner/grades',
            },
          });
        }

        return grade;
      });

      if (req.body.publish) {
        await syncEnrollmentCompletion(submission.enrollmentId);
      }

      sendSuccess(res, {
        grade: savedGrade,
        message: req.body.publish
          ? "The learner's grade and feedback have been published successfully."
          : 'Draft grade saved successfully.',
      });
    } catch (err) {
      next(err);
    }
  }
);

// Re-evaluation Request (Learner) & Resolution (Assessor / Instructor / Admin)
router.get('/re-evaluations', requireAuth, async (req, res, next) => {
  try {
    const isStaff = req.user!.roles.some((r) => ['INSTRUCTOR', 'ASSESSOR', 'ADMIN'].includes(r));
    const requests = await prisma.reEvaluationRequest.findMany({
      where: isStaff ? undefined : { requesterId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: {
        requester: { select: { id: true, fullName: true, email: true } },
        submission: {
          include: {
            assignment: { select: { id: true, title: true, courseId: true } },
            grade: true,
          },
        },
        attempt: {
          include: {
            assessmentVersion: { include: { assessment: { select: { id: true, title: true } } } },
            result: true,
          },
        },
      },
    });
    sendSuccess(res, { requests });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/re-evaluations',
  requireAuth,
  validateBody(
    z.object({
      submissionId: z.string().optional(),
      attemptId: z.string().optional(),
      reason: z.string().trim().min(10, 'Please explain why you are requesting a re-evaluation (at least 10 characters).'),
    })
  ),
  async (req, res, next) => {
    try {
      if (!req.body.submissionId && !req.body.attemptId) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'Specify an assignment submission or assessment attempt for re-evaluation.',
        });
      }
      const request = await prisma.reEvaluationRequest.create({
        data: {
          requesterId: req.user!.id,
          submissionId: req.body.submissionId,
          attemptId: req.body.attemptId,
          reason: req.body.reason,
          status: 'PENDING',
        },
      });
      sendSuccess(res, { request, message: 'Your re-evaluation request has been submitted.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/re-evaluations/:requestId/resolve',
  requireAuth,
  requireRoles('ASSESSOR', 'INSTRUCTOR', 'ADMIN'),
  validateBody(
    z.object({
      status: z.enum(['APPROVED', 'REJECTED']),
      reviewNotes: z.string().trim().min(5, 'Provide a clear reason for your re-evaluation decision.'),
      newTotalMarks: z.coerce.number().min(0).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const requestId = String(req.params.requestId);
      const reEval = await prisma.reEvaluationRequest.findUnique({
        where: { id: requestId },
        include: { submission: { include: { grade: true, assignment: true } } },
      });
      if (!reEval) throw Errors.notFound('Re-evaluation request');

      const updated = await prisma.$transaction(async (tx) => {
        if (
          req.body.status === 'APPROVED' &&
          reEval.submission?.grade &&
          req.body.newTotalMarks !== undefined
        ) {
          const grade = reEval.submission.grade;
          const maxMarks = Number(grade.maxMarks);
          if (req.body.newTotalMarks > maxMarks) {
            throw Errors.invalidRubricScore('Total Marks', maxMarks, req.body.newTotalMarks);
          }
          const pct = Math.round((req.body.newTotalMarks / maxMarks) * 10000) / 100;
          const passed = pct >= Number(reEval.submission.assignment.passingPercentage);

          await tx.gradingHistory.create({
            data: {
              assignmentGradeId: grade.id,
              actorId: req.user!.id,
              previousMarks: grade.totalMarks,
              newMarks: req.body.newTotalMarks,
              reason: req.body.reviewNotes,
            },
          });

          await tx.assignmentGrade.update({
            where: { id: grade.id },
            data: {
              totalMarks: req.body.newTotalMarks,
              percentage: pct,
              passed,
              versionLock: { increment: 1 },
            },
          });
        }

        const resolved = await tx.reEvaluationRequest.update({
          where: { id: requestId },
          data: {
            status: req.body.status,
            reviewerId: req.user!.id,
            reviewNotes: req.body.reviewNotes,
            resolvedAt: new Date(),
          },
        });

        await recordAuditLog({
          actorId: req.user!.id,
          action: 'RE_EVALUATION_RESOLVED',
          entityType: 'ReEvaluationRequest',
          entityId: requestId,
          details: { status: req.body.status },
          tx,
        });

        return resolved;
      });

      sendSuccess(res, { request: updated, message: 'Re-evaluation request resolved.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
