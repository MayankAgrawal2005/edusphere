import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { requireAuth, requireRoles } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import { pythonClient } from '../../integrations/python.client';
import { formatDeadlineIST, syncEnrollmentCompletion } from '../../services/policy.service';

const router = Router();

// List learner's attempts
router.get('/attempts', requireAuth, async (req, res, next) => {
  try {
    const attempts = await prisma.assessmentAttempt.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: {
        assessmentVersion: {
          include: {
            assessment: {
              select: { id: true, title: true, courseId: true, course: { select: { title: true } } },
            },
          },
        },
        result: true,
      },
    });
    sendSuccess(res, { attempts });
  } catch (err) {
    next(err);
  }
});

// Get Assessment details (NEVER exposes correct option flags to learners!)
router.get('/assessments/:assessmentId', requireAuth, async (req, res, next) => {
  try {
    const assessmentId = String(req.params.assessmentId);
    const assessment = await prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        course: { select: { id: true, title: true } },
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
      },
    });
    if (!assessment) throw Errors.notFound('Assessment');

    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: req.user!.id, courseId: assessment.courseId } },
    });

    const attempts = enrollment
      ? await prisma.assessmentAttempt.findMany({
          where: {
            enrollmentId: enrollment.id,
            assessmentVersion: { assessmentId: assessment.id },
          },
          orderBy: { attemptNumber: 'desc' },
          include: { result: true },
        })
      : [];

    sendSuccess(res, { assessment, attempts });
  } catch (err) {
    next(err);
  }
});

// Author/Instructor: Create assessment with version & questions
function validateAssessmentQuestions(
  questions: Array<{
    prompt: string;
    allowMultiple: boolean;
    options: Array<{ label: string; isCorrect: boolean }>;
  }>
) {
  questions.forEach((q, idx) => {
    const correctCount = q.options.filter((o) => o.isCorrect).length;
    if (!q.allowMultiple && correctCount !== 1) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: `Question ${idx + 1} is Single Correct MCQ and must have exactly 1 correct answer selected.`,
      });
    }
    if (q.allowMultiple && correctCount < 1) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: `Question ${idx + 1} is Multiple Correct MCQ and must have at least 1 correct answer selected.`,
      });
    }
  });
}

const createAssessmentSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(3).max(150),
  description: z.string().optional(),
  instructions: z.string().optional(),
  timeLimitMinutes: z.coerce.number().int().positive().default(30),
  maxAttempts: z.coerce.number().int().positive().default(3),
  passingPercentage: z.coerce.number().min(0).max(100).default(60),
  negativeMarking: z.boolean().default(false),
  isMandatory: z.boolean().default(true),
  availableFrom: z.string().datetime().optional().nullable(),
  deadlineAt: z.string().datetime().optional().nullable(),
  questions: z
    .array(
      z.object({
        prompt: z.string().min(3),
        explanation: z.string().optional(),
        allowMultiple: z.boolean().default(false),
        marks: z.coerce.number().positive(),
        negativeMarks: z.coerce.number().min(0).default(0),
        options: z
          .array(z.object({ label: z.string().min(1), isCorrect: z.boolean() }))
          .min(2),
      })
    )
    .min(1, 'Add at least one question.'),
});

router.get(
  '/courses/:courseId/assessments',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'INSTRUCTOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const courseId = String(req.params.courseId);
      const assessments = await prisma.assessment.findMany({
        where: { courseId },
        orderBy: { createdAt: 'asc' },
        include: {
          versions: {
            orderBy: { versionNumber: 'desc' },
            take: 1,
            include: {
              questions: {
                orderBy: { orderIndex: 'asc' },
                include: { options: { orderBy: { orderIndex: 'asc' } } },
              },
            },
          },
        },
      });
      sendSuccess(res, { assessments });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/author/question-bank',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'INSTRUCTOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const isAdmin = req.user!.roles.includes('ADMIN');
      const questions = await prisma.question.findMany({
        where: isAdmin
          ? undefined
          : { assessmentVersion: { assessment: { course: { authorId: req.user!.id } } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          options: { orderBy: { orderIndex: 'asc' } },
          assessmentVersion: {
            select: {
              assessment: {
                select: { title: true, course: { select: { title: true } } },
              },
            },
          },
        },
      });
      sendSuccess(res, { questions });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/assessments',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'INSTRUCTOR', 'ADMIN'),
  validateBody(createAssessmentSchema),
  async (req, res, next) => {
    try {
      validateAssessmentQuestions(req.body.questions);
      const totalMarks = req.body.questions.reduce((sum: number, q: { marks: number }) => sum + q.marks, 0);
      const assessment = await prisma.$transaction(async (tx) => {
        const created = await tx.assessment.create({
          data: {
            courseId: req.body.courseId,
            title: req.body.title,
            description: req.body.description,
            instructions: req.body.instructions,
            timeLimitMinutes: req.body.timeLimitMinutes,
            maxAttempts: req.body.maxAttempts,
            passingPercentage: req.body.passingPercentage,
            negativeMarking: req.body.negativeMarking,
            isMandatory: req.body.isMandatory,
            availableFrom: req.body.availableFrom ? new Date(req.body.availableFrom) : null,
            deadlineAt: req.body.deadlineAt ? new Date(req.body.deadlineAt) : null,
            isPublished: true,
          },
        });
        const version = await tx.assessmentVersion.create({
          data: {
            assessmentId: created.id,
            versionNumber: 1,
            totalMarks,
            passingPercentage: req.body.passingPercentage,
            timeLimitMinutes: req.body.timeLimitMinutes,
            negativeMarking: req.body.negativeMarking,
            isFrozen: true,
          },
        });
        for (let i = 0; i < req.body.questions.length; i++) {
          const q = req.body.questions[i];
          await tx.question.create({
            data: {
              assessmentVersionId: version.id,
              prompt: q.prompt,
              explanation: q.explanation,
              allowMultiple: q.allowMultiple,
              marks: q.marks,
              negativeMarks: q.negativeMarks,
              orderIndex: i + 1,
              options: {
                create: q.options.map((o: { label: string; isCorrect: boolean }, idx: number) => ({
                  label: o.label,
                  isCorrect: o.isCorrect,
                  orderIndex: idx + 1,
                })),
              },
            },
          });
        }
        return created;
      });
      sendSuccess(res, { assessment, message: 'Assessment created and published.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

// Author/Instructor: Edit assessment -> creates a NEW immutable AssessmentVersion so historical attempts stay intact!
router.patch(
  '/assessments/:assessmentId',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'INSTRUCTOR', 'ADMIN'),
  validateBody(createAssessmentSchema.omit({ courseId: true })),
  async (req, res, next) => {
    try {
      const assessmentId = String(req.params.assessmentId);
      const existing = await prisma.assessment.findUnique({
        where: { id: assessmentId },
        include: { course: true },
      });
      if (!existing) throw Errors.notFound('Assessment');
      if (existing.course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
        throw Errors.accessDenied('You can only edit assessments in courses you own.');
      }

      validateAssessmentQuestions(req.body.questions);
      const totalMarks = req.body.questions.reduce((sum: number, q: { marks: number }) => sum + q.marks, 0);
      const nextVersion = existing.currentVersion + 1;

      const updated = await prisma.$transaction(async (tx) => {
        const assess = await tx.assessment.update({
          where: { id: assessmentId },
          data: {
            title: req.body.title,
            description: req.body.description,
            instructions: req.body.instructions,
            timeLimitMinutes: req.body.timeLimitMinutes,
            maxAttempts: req.body.maxAttempts,
            passingPercentage: req.body.passingPercentage,
            negativeMarking: req.body.negativeMarking,
            isMandatory: req.body.isMandatory,
            availableFrom: req.body.availableFrom ? new Date(req.body.availableFrom) : null,
            deadlineAt: req.body.deadlineAt ? new Date(req.body.deadlineAt) : null,
            currentVersion: nextVersion,
          },
        });
        const version = await tx.assessmentVersion.create({
          data: {
            assessmentId: assess.id,
            versionNumber: nextVersion,
            totalMarks,
            passingPercentage: req.body.passingPercentage,
            timeLimitMinutes: req.body.timeLimitMinutes,
            negativeMarking: req.body.negativeMarking,
            isFrozen: true,
          },
        });
        for (let i = 0; i < req.body.questions.length; i++) {
          const q = req.body.questions[i];
          await tx.question.create({
            data: {
              assessmentVersionId: version.id,
              prompt: q.prompt,
              explanation: q.explanation,
              allowMultiple: q.allowMultiple,
              marks: q.marks,
              negativeMarks: q.negativeMarks,
              orderIndex: i + 1,
              options: {
                create: q.options.map((o: { label: string; isCorrect: boolean }, idx: number) => ({
                  label: o.label,
                  isCorrect: o.isCorrect,
                  orderIndex: idx + 1,
                })),
              },
            },
          });
        }
        return assess;
      });

      sendSuccess(res, {
        assessment: updated,
        message: `Assessment updated as version ${nextVersion}. Previous attempts remain preserved.`,
      });
    } catch (err) {
      next(err);
    }
  }
);

// CSV Question Bank Preview via Python service
router.post(
  '/assessments/csv/validate',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'INSTRUCTOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const csvContent = String(req.body?.csvContent ?? '');
      if (!csvContent.trim()) {
        throw new AppError({ statusCode: 400, code: 'VALIDATION_FAILED', message: 'CSV content is empty.' });
      }
      const result = await pythonClient.validateCsv(csvContent);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

// Start Assessment Attempt (transactional concurrency protection)
router.post('/assessments/:assessmentId/attempts', requireAuth, async (req, res, next) => {
  try {
    const assessmentId = String(req.params.assessmentId);
    const assessment = await prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
    });
    if (!assessment || !assessment.isPublished || assessment.versions.length === 0) {
      throw Errors.notFound('Assessment');
    }

    const now = new Date();
    if (assessment.availableFrom && now < assessment.availableFrom) {
      throw Errors.assessmentNotAvailable(formatDeadlineIST(assessment.availableFrom));
    }
    if (assessment.deadlineAt && now > assessment.deadlineAt) {
      throw Errors.assessmentDeadlinePassed(formatDeadlineIST(assessment.deadlineAt));
    }

    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: req.user!.id, courseId: assessment.courseId } },
    });
    if (!enrollment || !['ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
      throw Errors.accessDenied('Enroll in this course before starting its assessment.');
    }

    const version = assessment.versions[0];

    const attempt = await prisma.$transaction(
      async (tx) => {
        const existingAttempts = await tx.assessmentAttempt.findMany({
          where: { enrollmentId: enrollment.id, assessmentVersionId: version.id },
          orderBy: { attemptNumber: 'desc' },
        });

        const active = existingAttempts.find((a) => a.status === 'IN_PROGRESS' && a.expiresAt > now);
        if (active) {
          throw Errors.activeAttemptExists(active.id);
        }

        if (existingAttempts.length >= assessment.maxAttempts) {
          throw Errors.attemptLimitReached(existingAttempts.length, assessment.maxAttempts);
        }

        const nextNumber = existingAttempts.length + 1;
        const expiresAt = new Date(now.getTime() + version.timeLimitMinutes * 60 * 1000);

        return tx.assessmentAttempt.create({
          data: {
            enrollmentId: enrollment.id,
            userId: req.user!.id,
            assessmentVersionId: version.id,
            attemptNumber: nextNumber,
            status: 'IN_PROGRESS',
            startedAt: now,
            expiresAt,
          },
        });
      },
      { isolationLevel: 'Serializable' }
    );

    sendSuccess(res, { attempt, message: 'Assessment attempt started.' }, 201);
  } catch (err) {
    next(err);
  }
});

// Get Active/Completed Attempt Questions (NEVER returns isCorrect while IN_PROGRESS!)
router.get('/attempts/:attemptId', requireAuth, async (req, res, next) => {
  try {
    const attemptId = String(req.params.attemptId);
    const attempt = await prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        answers: true,
        result: true,
        assessmentVersion: {
          include: {
            assessment: {
              select: {
                id: true,
                title: true,
                instructions: true,
                courseId: true,
                maxAttempts: true,
                passingPercentage: true,
              },
            },
            questions: {
              orderBy: { orderIndex: 'asc' },
              include: {
                options: {
                  orderBy: { orderIndex: 'asc' },
                  select: { id: true, label: true, orderIndex: true, isCorrect: true },
                },
              },
            },
          },
        },
      },
    });

    if (!attempt) throw Errors.notFound('Assessment attempt');
    if (attempt.userId !== req.user!.id && !req.user!.roles.includes('ADMIN') && !req.user!.roles.includes('INSTRUCTOR')) {
      throw Errors.accessDenied('You do not have permission to view this attempt.');
    }

    const canReviewAnswers =
      attempt.status !== 'IN_PROGRESS' && Boolean(attempt.result?.isPublished);

    const rawBreakdown = Array.isArray(attempt.result?.breakdownJson)
      ? (attempt.result!.breakdownJson as Array<{
          question_id: string;
          status?: string;
          is_correct?: boolean;
          earned_marks?: string | number;
          max_marks?: string | number;
          selected_option_ids?: string[];
          correct_option_ids?: string[];
        }>)
      : [];

    const breakdownByQuestionId = new Map(rawBreakdown.map((b) => [b.question_id, b]));
    const answerByQuestionId = new Map(attempt.answers.map((a) => [a.questionId, a.selectedOptionIds]));

    let answeredQuestions = 0;
    let correctQuestions = 0;
    let incorrectQuestions = 0;
    let partiallyCorrectQuestions = 0;
    let unansweredQuestions = 0;

    const normalizedBreakdown = attempt.assessmentVersion.questions.map((q) => {
      const b = breakdownByQuestionId.get(q.id);
      const selectedIds = answerByQuestionId.get(q.id) ?? b?.selected_option_ids ?? [];
      const isAnswered = selectedIds.length > 0;

      let status: 'CORRECT' | 'INCORRECT' | 'PARTIALLY_CORRECT' | 'UNANSWERED';
      if (b?.status === 'CORRECT' || b?.is_correct === true) {
        status = 'CORRECT';
      } else if (b?.status === 'PARTIALLY_CORRECT') {
        status = 'PARTIALLY_CORRECT';
      } else if (b?.status === 'UNANSWERED' || (!b && !isAnswered)) {
        status = 'UNANSWERED';
      } else if (b?.status === 'INCORRECT' || b?.is_correct === false) {
        status = 'INCORRECT';
      } else {
        status = isAnswered ? 'INCORRECT' : 'UNANSWERED';
      }

      if (status === 'UNANSWERED') {
        unansweredQuestions++;
      } else {
        answeredQuestions++;
        if (status === 'CORRECT') correctQuestions++;
        else if (status === 'PARTIALLY_CORRECT') partiallyCorrectQuestions++;
        else incorrectQuestions++;
      }

      return {
        question_id: q.id,
        status,
        is_correct: status === 'CORRECT',
        earned_marks: b?.earned_marks !== undefined ? String(b.earned_marks) : '0.00',
        max_marks: b?.max_marks !== undefined ? String(b.max_marks) : String(q.marks),
        selected_option_ids: selectedIds,
        ...(canReviewAnswers
          ? {
              correct_option_ids:
                b?.correct_option_ids ?? q.options.filter((o) => o.isCorrect).map((o) => o.id),
            }
          : {}),
      };
    });

    const sanitizedAttempt = {
      ...attempt,
      result: attempt.result
        ? {
            ...attempt.result,
            breakdownJson: canReviewAnswers ? normalizedBreakdown : [],
          }
        : null,
      assessmentVersion: {
        ...attempt.assessmentVersion,
        questions: attempt.assessmentVersion.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          marks: q.marks,
          negativeMarks: q.negativeMarks,
          allowMultiple: q.allowMultiple,
          orderIndex: q.orderIndex,
          explanation: canReviewAnswers ? q.explanation : null,
          options: q.options.map((o) => ({
            id: o.id,
            label: o.label,
            orderIndex: o.orderIndex,
            ...(canReviewAnswers ? { isCorrect: o.isCorrect } : {}),
          })),
        })),
      },
    };

    const attemptHistory = await prisma.assessmentAttempt.findMany({
      where: {
        userId: attempt.userId,
        assessmentVersion: { assessmentId: attempt.assessmentVersion.assessment.id },
      },
      orderBy: { attemptNumber: 'asc' },
      select: {
        id: true,
        assessmentVersionId: true,
        attemptNumber: true,
        status: true,
        startedAt: true,
        submittedAt: true,
        expiresAt: true,
        result: {
          select: { earnedMarks: true, totalMarks: true, percentage: true, passed: true },
        },
      },
    });

    const now = new Date();
    const currentVersionAttempts = attemptHistory.filter(
      (h) => h.assessmentVersionId === attempt.assessmentVersionId
    );
    const maxAttempts = attempt.assessmentVersion.assessment.maxAttempts;
    const attemptsUsed = currentVersionAttempts.length;
    const remainingAttempts = Math.max(0, maxAttempts - attemptsUsed);
    const activeAttempt = currentVersionAttempts.find(
      (h) => h.status === 'IN_PROGRESS' && h.expiresAt > now
    );

    sendSuccess(res, {
      attempt: sanitizedAttempt,
      attemptHistory,
      statistics: {
        totalQuestions: attempt.assessmentVersion.questions.length,
        answeredQuestions,
        correctQuestions,
        incorrectQuestions,
        partiallyCorrectQuestions,
        unansweredQuestions,
      },
      attemptStats: {
        attemptsUsed,
        maxAttempts,
        remainingAttempts,
        activeAttemptId: activeAttempt?.id ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Save Answer (Auto-save)
router.put('/attempts/:attemptId/answers', requireAuth, async (req, res, next) => {
  try {
    const attemptId = String(req.params.attemptId);
    const questionId = String(req.body?.questionId ?? '');
    const selectedOptionIds = Array.isArray(req.body?.selectedOptionIds)
      ? (req.body.selectedOptionIds as string[])
      : [];

    const attempt = await prisma.assessmentAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw Errors.notFound('Assessment attempt');
    if (attempt.userId !== req.user!.id) throw Errors.accessDenied();
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError({
        statusCode: 400,
        code: 'DUPLICATE_SUBMISSION',
        message: 'This assessment attempt has already been submitted.',
      });
    }
    if (new Date() > attempt.expiresAt) {
      throw new AppError({
        statusCode: 400,
        code: 'ATTEMPT_EXPIRED',
        message: 'Your assessment time has ended. Answers saved before the deadline have been submitted for evaluation.',
      });
    }

    const answer = await prisma.attemptAnswer.upsert({
      where: { attemptId_questionId: { attemptId, questionId } },
      update: { selectedOptionIds, savedAt: new Date() },
      create: { attemptId, questionId, selectedOptionIds },
    });

    sendSuccess(res, { answer });
  } catch (err) {
    next(err);
  }
});

// Submit Attempt -> Python Deterministic Grading
router.post('/attempts/:attemptId/submit', requireAuth, async (req, res, next) => {
  try {
    const attemptId = String(req.params.attemptId);
    const attempt = await prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        answers: true,
        assessmentVersion: {
          include: {
            questions: { include: { options: true } },
          },
        },
      },
    });
    if (!attempt) throw Errors.notFound('Assessment attempt');
    if (attempt.userId !== req.user!.id) throw Errors.accessDenied();
    if (attempt.status === 'GRADED' || attempt.status === 'SUBMITTED') {
      throw Errors.duplicateSubmission();
    }

    const isExpired = new Date() > attempt.expiresAt;

    // Transition to SUBMITTED first so learner work is never lost even if Python is down
    await prisma.assessmentAttempt.update({
      where: { id: attemptId },
      data: { status: 'GRADING', submittedAt: new Date() },
    });

    try {
      const graded = await pythonClient.gradeMcq({
        assessment_version_id: attempt.assessmentVersionId,
        passing_percentage: attempt.assessmentVersion.passingPercentage.toString(),
        negative_marking_enabled: attempt.assessmentVersion.negativeMarking,
        questions: attempt.assessmentVersion.questions.map((q) => ({
          question_id: q.id,
          correct_option_ids: q.options.filter((o) => o.isCorrect).map((o) => o.id),
          marks: q.marks.toString(),
          negative_marks: q.negativeMarks.toString(),
          allow_multiple: q.allowMultiple,
        })),
        answers: attempt.answers.map((a) => ({
          question_id: a.questionId,
          selected_option_ids: a.selectedOptionIds,
        })),
      });

      const result = await prisma.$transaction(async (tx) => {
        await tx.assessmentAttempt.update({
          where: { id: attemptId },
          data: { status: isExpired ? 'EXPIRED' : 'GRADED' },
        });
        return tx.assessmentResult.create({
          data: {
            attemptId,
            earnedMarks: graded.earned_marks,
            totalMarks: graded.total_marks,
            percentage: graded.percentage,
            passed: graded.passed,
            breakdownJson: graded.breakdown as unknown as Prisma.InputJsonValue,
            isPublished: true,
          },
        });
      });

      await syncEnrollmentCompletion(attempt.enrollmentId);

      sendSuccess(res, {
        result,
        message: isExpired
          ? 'Your assessment time has ended. Answers saved before the deadline have been submitted for evaluation.'
          : 'Your assessment has been submitted successfully.',
      });
    } catch (err) {
      // Preserve submitted attempt in GRADING state if Python service is unavailable
      if (err instanceof AppError && err.code === 'GRADING_SERVICE_UNAVAILABLE') {
        sendSuccess(
          res,
          {
            status: 'GRADING',
            message: 'Your submission has been saved successfully. Your result will be available once grading is completed.',
          },
          202
        );
        return;
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

export default router;
