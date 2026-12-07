import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import {
  getRazorpayClient,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../../integrations/razorpay.client';
import { enqueueOutboxEvent } from '../../services/outbox.service';
import { validateCoursePrerequisites } from '../../services/policy.service';

const router = Router();

// Learner: Payment History
router.get('/payments', requireAuth, async (req, res, next) => {
  try {
    const orders = await prisma.paymentOrder.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, title: true, slug: true } },
        payments: true,
      },
    });
    sendSuccess(res, { orders });
  } catch (err) {
    next(err);
  }
});

// Create Razorpay Test Order (never trusts frontend price!)
router.post(
  '/payments/orders',
  requireAuth,
  validateBody(z.object({ courseId: z.string().min(1) })),
  async (req, res, next) => {
    try {
      const { courseId } = req.body as { courseId: string };
      const course = await prisma.course.findUnique({ where: { id: courseId } });
      if (!course || course.status !== 'PUBLISHED') throw Errors.notFound('Course');
      if (course.isFree || course.pricePaise <= 0) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'This course is free. You can enroll directly without payment.',
        });
      }

      const existingEnrollment = await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: req.user!.id, courseId } },
      });
      if (existingEnrollment && ['ACTIVE', 'COMPLETED'].includes(existingEnrollment.status)) {
        throw Errors.alreadyEnrolled(course.title);
      }

      await validateCoursePrerequisites(req.user!.id, courseId);

      const razorpay = getRazorpayClient();
      const receipt = `edu_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const rpOrder = await razorpay.orders.create({
        amount: course.pricePaise,
        currency: 'INR',
        receipt,
        notes: { courseId: course.id, userId: req.user!.id },
      });

      const order = await prisma.paymentOrder.create({
        data: {
          userId: req.user!.id,
          courseId: course.id,
          provider: 'razorpay',
          providerOrderId: rpOrder.id,
          amountPaise: course.pricePaise,
          currency: 'INR',
          status: 'CREATED',
          receipt,
        },
      });

      sendSuccess(
        res,
        {
          order,
          razorpayKeyId: env.RAZORPAY_KEY_ID,
          courseTitle: course.title,
        },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// Verify Checkout Payment & Activate Enrollment Atomically
router.post(
  '/payments/verify',
  requireAuth,
  validateBody(
    z.object({
      razorpayOrderId: z.string().min(1),
      razorpayPaymentId: z.string().min(1),
      razorpaySignature: z.string().min(1),
    })
  ),
  async (req, res, next) => {
    try {
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
      const order = await prisma.paymentOrder.findUnique({
        where: { providerOrderId: razorpayOrderId },
        include: { course: true, user: true },
      });
      if (!order || order.userId !== req.user!.id) {
        throw Errors.notFound('Payment order');
      }

      const validSig = verifyRazorpayCheckoutSignature({
        orderId: razorpayOrderId,
        paymentId: razorpayPaymentId,
        signature: razorpaySignature,
      });
      if (!validSig) {
        await prisma.payment.upsert({
          where: { providerPaymentId: razorpayPaymentId },
          update: { status: 'FAILED', failureReason: 'Invalid signature' },
          create: {
            paymentOrderId: order.id,
            providerPaymentId: razorpayPaymentId,
            amountPaise: order.amountPaise,
            status: 'FAILED',
            failureReason: 'Invalid signature',
          },
        });
        throw Errors.paymentVerificationFailed();
      }

      const enrollment = await prisma.$transaction(async (tx) => {
        await tx.paymentOrder.update({
          where: { id: order.id },
          data: { status: 'CAPTURED' },
        });
        await tx.payment.upsert({
          where: { providerPaymentId: razorpayPaymentId },
          update: { status: 'CAPTURED', capturedAt: new Date(), providerSignature: razorpaySignature },
          create: {
            paymentOrderId: order.id,
            providerPaymentId: razorpayPaymentId,
            providerSignature: razorpaySignature,
            amountPaise: order.amountPaise,
            currency: 'INR',
            status: 'CAPTURED',
            capturedAt: new Date(),
          },
        });

        const enr = await tx.enrollment.upsert({
          where: { userId_courseId: { userId: order.userId, courseId: order.courseId } },
          update: { status: 'ACTIVE' },
          create: {
            userId: order.userId,
            courseId: order.courseId,
            status: 'ACTIVE',
            progressPercentage: 0,
            lastAccessedAt: new Date(),
          },
        });

        await tx.notification.create({
          data: {
            userId: order.userId,
            title: 'Payment Verified & Enrolled',
            message: `Your payment for ${order.course.title} is verified and your enrollment is active.`,
            type: 'SUCCESS',
            linkUrl: `/learn/${order.courseId}`,
          },
        });

        await enqueueOutboxEvent({
          eventType: 'EMAIL_SEND',
          dedupKey: `pay-enroll:${order.id}`,
          payload: {
            template: 'ENROLLMENT_CONFIRMED',
            toEmail: order.user.email,
            toName: order.user.fullName,
            courseTitle: order.course.title,
          },
          tx,
        });

        return enr;
      });

      sendSuccess(res, {
        enrollment,
        message: 'Your payment has been verified and your enrollment is now active.',
      });
    } catch (err) {
      next(err);
    }
  }
);

// Razorpay Webhook (expects rawBody Buffer attached on req)
router.post('/webhooks/razorpay', async (req, res, next) => {
  try {
    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody;
    if (!rawBody || !verifyRazorpayWebhookSignature(rawBody, signature)) {
      throw Errors.paymentVerificationFailed();
    }

    const event = req.body as { event?: string; payload?: { payment?: { entity?: Record<string, unknown> } } };
    const eventId = String(req.headers['x-razorpay-event-id'] ?? crypto.createHash('sha256').update(rawBody).digest('hex'));
    const existingEvent = await prisma.paymentWebhookEvent.findUnique({ where: { eventId } });
    if (existingEvent) {
      sendSuccess(res, { deduplicated: true });
      return;
    }

    const paymentEntity = event.payload?.payment?.entity;
    const providerOrderId = typeof paymentEntity?.order_id === 'string' ? paymentEntity.order_id : null;
    const providerPaymentId = typeof paymentEntity?.id === 'string' ? paymentEntity.id : null;
    const amountPaise = typeof paymentEntity?.amount === 'number' ? paymentEntity.amount : 0;

    await prisma.$transaction(async (tx) => {
      await tx.paymentWebhookEvent.create({
        data: {
          provider: 'razorpay',
          eventId,
          eventType: event.event ?? 'unknown',
          payloadHash: crypto.createHash('sha256').update(rawBody).digest('hex'),
        },
      });

      if (event.event === 'payment.captured' && providerOrderId && providerPaymentId) {
        const order = await tx.paymentOrder.findUnique({ where: { providerOrderId } });
        if (order && order.amountPaise === amountPaise) {
          await tx.paymentOrder.update({ where: { id: order.id }, data: { status: 'CAPTURED' } });
          await tx.payment.upsert({
            where: { providerPaymentId },
            update: { status: 'CAPTURED', capturedAt: new Date() },
            create: {
              paymentOrderId: order.id,
              providerPaymentId,
              amountPaise,
              currency: 'INR',
              status: 'CAPTURED',
              capturedAt: new Date(),
            },
          });
          await tx.enrollment.upsert({
            where: { userId_courseId: { userId: order.userId, courseId: order.courseId } },
            update: { status: 'ACTIVE' },
            create: { userId: order.userId, courseId: order.courseId, status: 'ACTIVE' },
          });
        }
      }
    });

    sendSuccess(res, { received: true });
  } catch (err) {
    next(err);
  }
});

export default router;
