import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';

// Mock Prisma for isolated unit/security regression tests without touching live Supabase
vi.mock('../src/config/prisma', () => {
  return {
    prisma: {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        count: vi.fn().mockResolvedValue(6),
      },
      role: { findUnique: vi.fn() },
      course: { count: vi.fn().mockResolvedValue(4), findUnique: vi.fn() },
      enrollment: { count: vi.fn().mockResolvedValue(2), findUnique: vi.fn() },
      lesson: { findUnique: vi.fn() },
      lessonProgress: { findUnique: vi.fn() },
      assessment: { findUnique: vi.fn() },
      assessmentAttempt: { findUnique: vi.fn(), findMany: vi.fn() },
      certificate: { findUnique: vi.fn() },
    },
    disconnectPrisma: vi.fn(),
  };
});

import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { signAccessToken } from '../src/modules/auth/auth.service';
import { verifyRazorpayCheckoutSignature } from '../src/integrations/razorpay.client';

const app = createApp();

describe('EduSphere Backend API & Security Regression Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns healthy status on /health and /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.requestId).toBeTruthy();
  });

  it('returns field-specific meaningful validation errors on invalid registration', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.error.fieldErrors.email).toBeDefined();
    expect(res.body.error.fieldErrors.password).toBeDefined();
    expect(JSON.stringify(res.body)).not.toContain('Prisma');
  });

  it('prevents unauthenticated access to protected routes with safe SESSION_EXPIRED message', async () => {
    const res = await request(app).get('/api/v1/enrollments');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_EXPIRED');
    expect(res.body.error.message).toContain('session has expired');
  });

  it('prevents learners from accessing admin endpoints (RBAC enforcement)', async () => {
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'learner-1',
      email: 'rohan@edusphere.test',
      fullName: 'Rohan',
      isActive: true,
      roles: [{ role: { code: 'LEARNER' } }],
    });

    const token = signAccessToken('learner-1', 'rohan@edusphere.test', ['LEARNER']);
    const res = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCESS_DENIED');
  });

  it('prevents deactivated accounts from accessing protected resources', async () => {
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'user-inactive',
      email: 'inactive@edusphere.test',
      fullName: 'Inactive User',
      isActive: false,
      roles: [{ role: { code: 'LEARNER' } }],
    });

    const token = signAccessToken('user-inactive', 'inactive@edusphere.test', ['LEARNER']);
    const res = await request(app)
      .get('/api/v1/enrollments')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('prevents learner from unlocking a sequential lesson without completing prerequisite', async () => {
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'learner-1',
      email: 'rohan@edusphere.test',
      fullName: 'Rohan',
      isActive: true,
      roles: [{ role: { code: 'LEARNER' } }],
    });
    (prisma.enrollment.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'enr-1',
      userId: 'learner-1',
      courseId: 'c3',
      status: 'ACTIVE',
    });
    (prisma.lesson.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'l2',
      title: 'Lesson 2',
      isDeleted: false,
      isSequential: true,
      topic: { courseId: 'c3', orderIndex: 1 },
      prerequisites: [
        { prerequisiteLessonId: 'l1', prerequisiteLesson: { id: 'l1', title: 'Lesson 1' } },
      ],
    });
    (prisma.lessonProgress.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const token = signAccessToken('learner-1', 'rohan@edusphere.test', ['LEARNER']);
    const res = await request(app)
      .get('/api/v1/progress/courses/c3/lessons/l2')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('LESSON_LOCKED');
    expect(res.body.error.message).toContain('Lesson 1');
  });

  it('prevents learner from accessing another learner assessment attempt', async () => {
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'learner-2',
      email: 'priya@edusphere.test',
      fullName: 'Priya',
      isActive: true,
      roles: [{ role: { code: 'LEARNER' } }],
    });
    (prisma.assessmentAttempt.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'att-1',
      userId: 'learner-1',
    });

    const token = signAccessToken('learner-2', 'priya@edusphere.test', ['LEARNER']);
    const res = await request(app)
      .get('/api/v1/attempts/att-1')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCESS_DENIED');
  });

  it('verifies Razorpay HMAC signature deterministically', () => {
    process.env.RAZORPAY_KEY_SECRET = 'test_secret_123';
    const orderId = 'order_123';
    const paymentId = 'pay_456';
    const validSig = crypto
      .createHmac('sha256', 'test_secret_123')
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(verifyRazorpayCheckoutSignature({ orderId, paymentId, signature: validSig })).toBe(true);
    expect(verifyRazorpayCheckoutSignature({ orderId, paymentId, signature: 'tampered' })).toBe(false);
  });
});
