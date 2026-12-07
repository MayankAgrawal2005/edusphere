import { Router } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { prisma } from '../../config/prisma';
import { requireAuth, requireRoles } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/response';
import { generateIcsCalendar } from '../../integrations/calendar.ics';

const router = Router();

// Notifications
router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    sendSuccess(res, { notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/:id/read', requireAuth, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { isRead: true, readAt: new Date() },
    });
    sendSuccess(res, { message: 'Notification marked as read.' });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/read-all', requireAuth, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    sendSuccess(res, { message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
});

// Calendar Events
router.get('/calendar', requireAuth, async (req, res, next) => {
  try {
    const enrolledCourseIds = (
      await prisma.enrollment.findMany({
        where: { userId: req.user!.id },
        select: { courseId: true },
      })
    ).map((e) => e.courseId);

    const events = await prisma.calendarEvent.findMany({
      where: {
        OR: [{ userId: req.user!.id }, { courseId: { in: enrolledCourseIds } }],
      },
      orderBy: { startsAt: 'asc' },
      include: { course: { select: { id: true, title: true } } },
    });

    sendSuccess(res, { events });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/calendar',
  requireAuth,
  requireRoles('INSTRUCTOR', 'COURSE_AUTHOR', 'ADMIN'),
  validateBody(
    z.object({
      courseId: z.string().min(1),
      title: z.string().trim().min(3).max(150),
      description: z.string().optional(),
      eventType: z.enum(['ASSESSMENT_DEADLINE', 'ASSIGNMENT_DEADLINE', 'LIVE_SESSION', 'REMINDER']),
      startsAt: z.string().datetime(),
      endsAt: z.string().datetime(),
    })
  ),
  async (req, res, next) => {
    try {
      const event = await prisma.calendarEvent.create({
        data: {
          courseId: req.body.courseId,
          userId: req.user!.id,
          title: req.body.title,
          description: req.body.description,
          eventType: req.body.eventType,
          startsAt: new Date(req.body.startsAt),
          endsAt: new Date(req.body.endsAt),
          uid: `edusphere-${crypto.randomUUID()}@edusphere.test`,
        },
      });
      await prisma.integrationActivity.create({
        data: {
          provider: 'CALENDAR_SANDBOX',
          operation: 'CREATE_EVENT',
          status: 'SANDBOX',
          referenceId: event.uid,
          message: `Calendar event "${event.title}" created`,
        },
      });
      sendSuccess(res, { event, message: 'Calendar event created.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/calendar/export.ics', requireAuth, async (req, res, next) => {
  try {
    const enrolledCourseIds = (
      await prisma.enrollment.findMany({
        where: { userId: req.user!.id },
        select: { courseId: true },
      })
    ).map((e) => e.courseId);

    const events = await prisma.calendarEvent.findMany({
      where: {
        OR: [{ userId: req.user!.id }, { courseId: { in: enrolledCourseIds } }],
      },
      orderBy: { startsAt: 'asc' },
    });

    const ics = generateIcsCalendar(events);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="edusphere-calendar.ics"');
    res.send(ics);
  } catch (err) {
    next(err);
  }
});

export default router;
