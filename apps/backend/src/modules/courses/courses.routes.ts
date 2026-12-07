import { Router } from 'express';
import { z } from 'zod';
import { Prisma, CourseStatus, DifficultyLevel, LessonType } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { optionalAuth, requireAuth, requireRoles } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import { recordAuditLog } from '../../services/audit.service';
import { detectCircularCoursePrerequisite } from '../../services/policy.service';
import { delCache, delCacheByPrefix, getCache, setCache } from '../../config/redis';

const router = Router();

// Categories
router.get('/categories', async (_req, res, next) => {
  try {
    const cached = await getCache<unknown[]>('categories:active');
    if (cached) {
      sendSuccess(res, { categories: cached });
      return;
    }
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: { _count: { select: { courses: { where: { status: 'PUBLISHED' } } } } },
    });
    await setCache('categories:active', categories, 120);
    sendSuccess(res, { categories });
  } catch (err) {
    next(err);
  }
});

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters.').max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.'),
  description: z.string().trim().max(300).optional(),
  iconName: z.string().trim().max(40).optional(),
});

router.post('/categories', requireAuth, requireRoles('ADMIN'), validateBody(categorySchema), async (req, res, next) => {
  try {
    const category = await prisma.category.create({ data: req.body });
    await delCache('categories:active');
    sendSuccess(res, { category, message: 'Category created successfully.' }, 201);
  } catch (err) {
    next(err);
  }
});

// Public & Staff Course Catalog
router.get('/courses', optionalAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 12)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty.trim().toUpperCase() : '';
    const pricing = typeof req.query.pricing === 'string' ? req.query.pricing.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'public';

    const isPublicCatalog =
      scope === 'public' ||
      (!req.user?.roles.includes('COURSE_AUTHOR') &&
        !req.user?.roles.includes('INSTRUCTOR') &&
        !req.user?.roles.includes('ADMIN'));

    const publicCacheKey = isPublicCatalog
      ? `courses:public:list:${page}:${limit}:${search}:${categorySlug}:${difficulty}:${pricing}:${sort}`
      : null;

    if (publicCacheKey) {
      const cached = await getCache<{ courses: unknown[]; meta: unknown }>(publicCacheKey);
      if (cached) {
        sendSuccess(res, { courses: cached.courses }, 200, cached.meta as Record<string, unknown>);
        return;
      }
    }

    const where: Prisma.CourseWhereInput = {};

    if (scope === 'author' && req.user?.roles.includes('COURSE_AUTHOR')) {
      where.authorId = req.user.id;
    } else if (scope === 'instructor' && req.user?.roles.includes('INSTRUCTOR')) {
      where.staffAssignments = { some: { userId: req.user.id, roleCode: 'INSTRUCTOR' } };
    } else if (scope === 'admin' && req.user?.roles.includes('ADMIN')) {
      if (typeof req.query.status === 'string' && req.query.status) {
        where.status = req.query.status as CourseStatus;
      }
    } else {
      where.status = CourseStatus.PUBLISHED;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { shortDescription: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (categorySlug) {
      where.category = { slug: categorySlug };
    }
    if (difficulty && ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(difficulty)) {
      where.difficulty = difficulty as DifficultyLevel;
    }
    if (pricing === 'free') where.isFree = true;
    if (pricing === 'paid') where.isFree = false;

    const orderBy: Prisma.CourseOrderByWithRelationInput =
      sort === 'price_asc'
        ? { pricePaise: 'asc' }
        : sort === 'price_desc'
          ? { pricePaise: 'desc' }
          : sort === 'title'
            ? { title: 'asc' }
            : { createdAt: 'desc' };

    const [courses, total] = await Promise.all([
      prisma.course.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          title: true,
          slug: true,
          shortDescription: true,
          thumbnailUrl: true,
          difficulty: true,
          durationMinutes: true,
          isFree: true,
          pricePaise: true,
          status: true,
          certificateEnabled: true,
          publishedAt: true,
          category: { select: { id: true, name: true, slug: true } },
          author: { select: { id: true, fullName: true } },
          _count: { select: { enrollments: true, topics: true } },
        },
      }),
      prisma.course.count({ where }),
    ]);

    const meta = {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
    if (publicCacheKey) {
      await setCache(publicCacheKey, { courses, meta }, 60);
    }

    sendSuccess(res, { courses }, 200, meta);
  } catch (err) {
    next(err);
  }
});

// Course Detail (by id or slug)
router.get('/courses/:idOrSlug', optionalAuth, async (req, res, next) => {
  try {
    const idOrSlug = String(req.params.idOrSlug);
    const detailCacheKey = !req.user ? `courses:public:detail:${idOrSlug}` : null;
    if (detailCacheKey) {
      const cached = await getCache<unknown>(detailCacheKey);
      if (cached) {
        sendSuccess(res, cached);
        return;
      }
    }
    const course = await prisma.course.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        category: true,
        author: { select: { id: true, fullName: true, profile: { select: { headline: true, bio: true } } } },
        staffAssignments: {
          include: { user: { select: { id: true, fullName: true, profile: { select: { headline: true } } } } },
        },
        prerequisites: {
          include: { prerequisiteCourse: { select: { id: true, title: true, slug: true } } },
        },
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
                isFreePreview: true,
              },
            },
          },
        },
        assessments: {
          where: { isPublished: true },
          select: { id: true, title: true, timeLimitMinutes: true, maxAttempts: true, passingPercentage: true },
        },
        assignments: {
          where: { isPublished: true },
          select: { id: true, title: true, maxMarks: true, deadlineAt: true },
        },
      },
    });

    if (!course) {
      throw Errors.notFound('Course');
    }

    const isStaff =
      req.user &&
      (req.user.roles.includes('ADMIN') ||
        course.authorId === req.user.id ||
        course.staffAssignments.some((s) => s.userId === req.user!.id));

    if (course.status !== CourseStatus.PUBLISHED && !isStaff) {
      throw Errors.notFound('Course');
    }

    let enrollment = null;
    if (req.user) {
      enrollment = await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: req.user.id, courseId: course.id } },
        select: { id: true, status: true, progressPercentage: true, lastLessonId: true },
      });
    }

    if (detailCacheKey && course.status === CourseStatus.PUBLISHED) {
      await setCache(detailCacheKey, { course, enrollment: null }, 60);
    }

    sendSuccess(res, { course, enrollment });
  } catch (err) {
    next(err);
  }
});

const createCourseSchema = z.object({
  title: z.string().trim().min(3, 'Course title must be at least 3 characters.').max(150),
  slug: z.string().trim().min(3).max(160).regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.'),
  shortDescription: z.string().trim().min(10, 'Short description must be at least 10 characters.').max(300),
  detailedDescription: z.string().trim().min(20, 'Detailed description must be at least 20 characters.'),
  categoryId: z.string().min(1, 'Please select a category.'),
  difficulty: z.nativeEnum(DifficultyLevel).default(DifficultyLevel.BEGINNER),
  durationMinutes: z.coerce.number().int().positive().default(60),
  isFree: z.boolean().default(true),
  pricePaise: z.coerce.number().int().min(0).default(0),
  learningOutcomes: z.array(z.string().trim().min(2)).default([]),
  requirements: z.array(z.string().trim().min(2)).default([]),
  certificateEnabled: z.boolean().default(true),
  thumbnailUrl: z.string().url().optional().or(z.literal('')),
});

router.post(
  '/courses',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'ADMIN'),
  validateBody(createCourseSchema),
  async (req, res, next) => {
    try {
      const pricePaise = req.body.isFree ? 0 : Math.max(100, req.body.pricePaise);
      const course = await prisma.$transaction(async (tx) => {
        const created = await tx.course.create({
          data: {
            ...req.body,
            thumbnailUrl: req.body.thumbnailUrl || null,
            pricePaise,
            authorId: req.user!.id,
            status: CourseStatus.DRAFT,
            certificateRequirement: { create: {} },
          },
        });
        await tx.courseChangeHistory.create({
          data: {
            courseId: created.id,
            actorId: req.user!.id,
            action: 'COURSE_CREATED',
            toStatus: CourseStatus.DRAFT,
          },
        });
        return created;
      });
      sendSuccess(res, { course, message: 'Course draft created successfully.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/courses/:courseId',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const courseId = String(req.params.courseId);
      const existing = await prisma.course.findUnique({ where: { id: courseId } });
      if (!existing) throw Errors.notFound('Course');
      if (existing.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
        throw Errors.accessDenied('You can only modify courses you own.');
      }

      const updated = await prisma.course.update({
        where: { id: courseId },
        data: {
          ...(req.body.title ? { title: String(req.body.title).trim() } : {}),
          ...(req.body.shortDescription ? { shortDescription: String(req.body.shortDescription).trim() } : {}),
          ...(req.body.detailedDescription ? { detailedDescription: String(req.body.detailedDescription).trim() } : {}),
          ...(req.body.difficulty ? { difficulty: req.body.difficulty } : {}),
          ...(req.body.durationMinutes ? { durationMinutes: Number(req.body.durationMinutes) } : {}),
          ...(typeof req.body.isFree === 'boolean' ? { isFree: req.body.isFree } : {}),
          ...(req.body.pricePaise !== undefined ? { pricePaise: req.body.isFree ? 0 : Number(req.body.pricePaise) } : {}),
          ...(req.body.thumbnailUrl !== undefined ? { thumbnailUrl: req.body.thumbnailUrl || null } : {}),
          versionLock: { increment: 1 },
        },
      });

      await prisma.courseChangeHistory.create({
        data: {
          courseId: updated.id,
          actorId: req.user!.id,
          action: 'COURSE_UPDATED',
        },
      });

      await delCacheByPrefix('courses:public:');

      sendSuccess(res, { course: updated, message: 'Course details updated successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/courses/:courseId/submit-review',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const courseId = String(req.params.courseId);
      const course = await prisma.course.findUnique({
        where: { id: courseId },
        include: { topics: { include: { lessons: { where: { isDeleted: false } } } } },
      });
      if (!course) throw Errors.notFound('Course');
      if (course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
        throw Errors.accessDenied('You can only submit your own courses for review.');
      }
      if (!['DRAFT', 'CHANGES_REQUESTED'].includes(course.status)) {
        throw new AppError({
          statusCode: 400,
          code: 'INVALID_STATE_TRANSITION',
          message: `Courses in ${course.status} status cannot be submitted for review.`,
        });
      }
      const lessonCount = course.topics.reduce((acc, t) => acc + t.lessons.length, 0);
      if (lessonCount === 0) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'Add at least one topic and lesson before submitting this course for administrator approval.',
        });
      }

      const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.course.update({
          where: { id: course.id },
          data: { status: CourseStatus.IN_REVIEW },
        });
        await tx.courseChangeHistory.create({
          data: {
            courseId: course.id,
            actorId: req.user!.id,
            action: 'SUBMITTED_FOR_REVIEW',
            fromStatus: course.status,
            toStatus: CourseStatus.IN_REVIEW,
          },
        });
        return c;
      });

      sendSuccess(res, {
        course: updated,
        message: 'Your course has been submitted for administrator approval.',
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/courses/:courseId/prerequisites',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const courseId = String(req.params.courseId);
      const prerequisiteCourseId = String(req.body?.prerequisiteCourseId ?? '');
      if (!prerequisiteCourseId) {
        throw new AppError({ statusCode: 400, code: 'VALIDATION_FAILED', message: 'Select a prerequisite course.' });
      }
      await detectCircularCoursePrerequisite(courseId, prerequisiteCourseId);
      const prereq = await prisma.coursePrerequisite.create({
        data: { courseId, prerequisiteCourseId },
      });
      sendSuccess(res, { prerequisite: prereq, message: 'Course prerequisite added.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

// Topics & Lessons
const topicSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(2, 'Topic title must be at least 2 characters.').max(150),
  description: z.string().trim().max(400).optional(),
  orderIndex: z.coerce.number().int().min(1).default(1),
});

router.post('/topics', requireAuth, requireRoles('COURSE_AUTHOR', 'ADMIN'), validateBody(topicSchema), async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({ where: { id: req.body.courseId } });
    if (!course) throw Errors.notFound('Course');
    if (course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
      throw Errors.accessDenied('You can only edit curriculum for your own courses.');
    }
    const topic = await prisma.courseTopic.create({ data: req.body });
    sendSuccess(res, { topic, message: 'Topic added successfully.' }, 201);
  } catch (err) {
    next(err);
  }
});

const lessonSchema = z.object({
  topicId: z.string().min(1),
  title: z.string().trim().min(2, 'Lesson title must be at least 2 characters.').max(150),
  slug: z.string().trim().min(2).max(160),
  type: z.nativeEnum(LessonType).default(LessonType.TEXT),
  contentMarkdown: z.string().optional(),
  videoProvider: z.enum(['youtube', 'supabase']).optional(),
  videoUrl: z.string().optional(),
  durationSeconds: z.coerce.number().int().positive().default(300),
  orderIndex: z.coerce.number().int().min(1).default(1),
  isMandatory: z.boolean().default(true),
  isSequential: z.boolean().default(false),
  isFreePreview: z.boolean().default(false),
});

router.post('/lessons', requireAuth, requireRoles('COURSE_AUTHOR', 'ADMIN'), validateBody(lessonSchema), async (req, res, next) => {
  try {
    const topic = await prisma.courseTopic.findUnique({
      where: { id: req.body.topicId },
      include: { course: true },
    });
    if (!topic) throw Errors.notFound('Topic');
    if (topic.course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
      throw Errors.accessDenied('You can only add lessons to your own courses.');
    }
    const lesson = await prisma.lesson.create({ data: req.body });
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'LESSON_CREATED',
      entityType: 'Lesson',
      entityId: lesson.id,
      requestId: res.locals.requestId,
    });
    sendSuccess(res, { lesson, message: 'Lesson added successfully.' }, 201);
  } catch (err) {
    next(err);
  }
});

// Update & Delete Topics / Lessons (safe soft delete when enrollments exist)
router.patch('/topics/:topicId', requireAuth, requireRoles('COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const topicId = String(req.params.topicId);
    const topic = await prisma.courseTopic.findUnique({ where: { id: topicId }, include: { course: true } });
    if (!topic) throw Errors.notFound('Topic');
    if (topic.course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
      throw Errors.accessDenied('You can only edit topics in your own courses.');
    }
    const updated = await prisma.courseTopic.update({
      where: { id: topicId },
      data: {
        ...(req.body.title ? { title: String(req.body.title).trim() } : {}),
        ...(req.body.description !== undefined ? { description: String(req.body.description) } : {}),
        ...(req.body.orderIndex !== undefined ? { orderIndex: Number(req.body.orderIndex) } : {}),
      },
    });
    sendSuccess(res, { topic: updated, message: 'Topic updated.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/topics/:topicId', requireAuth, requireRoles('COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const topicId = String(req.params.topicId);
    const topic = await prisma.courseTopic.findUnique({ where: { id: topicId }, include: { course: true } });
    if (!topic) throw Errors.notFound('Topic');
    if (topic.course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
      throw Errors.accessDenied();
    }
    const enrollmentCount = await prisma.enrollment.count({ where: { courseId: topic.courseId } });
    if (enrollmentCount > 0) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Cannot delete a topic that has active learner enrollments.',
      });
    }
    await prisma.courseTopic.delete({ where: { id: topicId } });
    sendSuccess(res, { message: 'Topic deleted.' });
  } catch (err) {
    next(err);
  }
});

router.patch('/lessons/:lessonId', requireAuth, requireRoles('COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { include: { course: true } } },
    });
    if (!lesson) throw Errors.notFound('Lesson');
    if (lesson.topic.course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
      throw Errors.accessDenied();
    }
    const updated = await prisma.lesson.update({
      where: { id: lessonId },
      data: {
        ...(req.body.title ? { title: String(req.body.title).trim() } : {}),
        ...(req.body.type ? { type: req.body.type } : {}),
        ...(req.body.contentMarkdown !== undefined ? { contentMarkdown: req.body.contentMarkdown } : {}),
        ...(req.body.videoProvider !== undefined ? { videoProvider: req.body.videoProvider } : {}),
        ...(req.body.videoUrl !== undefined ? { videoUrl: req.body.videoUrl } : {}),
        ...(req.body.videoAssetId !== undefined ? { videoAssetId: req.body.videoAssetId } : {}),
        ...(req.body.durationSeconds !== undefined ? { durationSeconds: Number(req.body.durationSeconds) } : {}),
        ...(req.body.orderIndex !== undefined ? { orderIndex: Number(req.body.orderIndex) } : {}),
        ...(typeof req.body.isMandatory === 'boolean' ? { isMandatory: req.body.isMandatory } : {}),
        ...(typeof req.body.isSequential === 'boolean' ? { isSequential: req.body.isSequential } : {}),
      },
    });
    sendSuccess(res, { lesson: updated, message: 'Lesson saved.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/lessons/:lessonId', requireAuth, requireRoles('COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { include: { course: true } } },
    });
    if (!lesson) throw Errors.notFound('Lesson');
    if (lesson.topic.course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
      throw Errors.accessDenied();
    }
    await prisma.lesson.update({ where: { id: lessonId }, data: { isDeleted: true } });
    sendSuccess(res, { message: 'Lesson removed.' });
  } catch (err) {
    next(err);
  }
});

router.post('/lessons/:lessonId/resources', requireAuth, requireRoles('COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const title = String(req.body?.title ?? '').trim();
    const fileAssetId = req.body?.fileAssetId ? String(req.body.fileAssetId) : undefined;
    const externalUrl = req.body?.externalUrl ? String(req.body.externalUrl) : undefined;
    if (!title || (!fileAssetId && !externalUrl)) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Provide a resource title and either an uploaded file or URL.',
      });
    }
    const resource = await prisma.lessonResource.create({
      data: { lessonId, title, fileAssetId, externalUrl },
    });
    sendSuccess(res, { resource, message: 'Learning resource attached.' }, 201);
  } catch (err) {
    next(err);
  }
});

// Create Assignment + Rubric (Course Author)
const createAssignmentSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(5),
  instructions: z.string().trim().min(5),
  maxMarks: z.coerce.number().positive(),
  passingPercentage: z.coerce.number().min(0).max(100).default(50),
  allowResubmission: z.boolean().default(true),
  isMandatory: z.boolean().default(true),
  deadlineAt: z.string().datetime().optional(),
  criteria: z
    .array(
      z.object({
        title: z.string().trim().min(2),
        description: z.string().optional(),
        maxMarks: z.coerce.number().positive(),
        weight: z.coerce.number().positive().default(1),
      })
    )
    .min(1, 'Add at least one rubric criterion.'),
});

router.post(
  '/assignments',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'INSTRUCTOR', 'ADMIN'),
  validateBody(createAssignmentSchema),
  async (req, res, next) => {
    try {
      const course = await prisma.course.findUnique({ where: { id: req.body.courseId } });
      if (!course) throw Errors.notFound('Course');
      if (course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
        throw Errors.accessDenied('You can only add assignments to courses you own.');
      }

      const criteriaSum = req.body.criteria.reduce(
        (sum: number, c: { maxMarks: number }) => sum + Number(c.maxMarks),
        0
      );
      if (Math.abs(criteriaSum - Number(req.body.maxMarks)) > 0.01) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: `Rubric criteria marks (${criteriaSum}) must equal the assignment maximum marks (${req.body.maxMarks}).`,
        });
      }

      const assignment = await prisma.assignment.create({
        data: {
          courseId: req.body.courseId,
          title: req.body.title,
          description: req.body.description,
          instructions: req.body.instructions,
          maxMarks: req.body.maxMarks,
          passingPercentage: req.body.passingPercentage,
          allowResubmission: req.body.allowResubmission,
          isMandatory: req.body.isMandatory,
          isPublished: true,
          deadlineAt: req.body.deadlineAt ? new Date(req.body.deadlineAt) : null,
          rubric: {
            create: {
              title: `${req.body.title} Rubric`,
              criteria: {
                create: req.body.criteria.map(
                  (c: { title: string; description?: string; maxMarks: number; weight: number }, idx: number) => ({
                    title: c.title,
                    description: c.description,
                    maxMarks: c.maxMarks,
                    weight: c.weight,
                    orderIndex: idx + 1,
                  })
                ),
              },
            },
          },
        },
        include: { rubric: { include: { criteria: true } } },
      });

      sendSuccess(res, { assignment, message: 'Assignment and rubric created.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/courses/:courseId/assignments',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'INSTRUCTOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const courseId = String(req.params.courseId);
      const assignments = await prisma.assignment.findMany({
        where: { courseId },
        orderBy: { createdAt: 'asc' },
        include: {
          rubric: { include: { criteria: { orderBy: { orderIndex: 'asc' } } } },
          _count: { select: { submissions: true } },
        },
      });
      sendSuccess(res, { assignments });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/assignments/:assignmentId',
  requireAuth,
  requireRoles('COURSE_AUTHOR', 'ADMIN'),
  async (req, res, next) => {
    try {
      const assignmentId = String(req.params.assignmentId);
      const assign = await prisma.assignment.findUnique({
        where: { id: assignmentId },
        include: { course: true, _count: { select: { submissions: true } } },
      });
      if (!assign) throw Errors.notFound('Assignment');
      if (assign.course.authorId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
        throw Errors.accessDenied();
      }
      if (assign._count.submissions > 0) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'Cannot delete an assignment that already has learner submissions.',
        });
      }
      await prisma.assignment.delete({ where: { id: assignmentId } });
      sendSuccess(res, { message: 'Assignment deleted.' });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/courses/:courseId/history', requireAuth, requireRoles('COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const history = await prisma.courseChangeHistory.findMany({
      where: { courseId },
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { fullName: true, email: true } } },
    });
    sendSuccess(res, { history });
  } catch (err) {
    next(err);
  }
});

export default router;
