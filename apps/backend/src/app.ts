import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { requestIdMiddleware } from './middleware/requestId';
import { globalRateLimiter } from './middleware/rateLimit';
import { errorHandler } from './middleware/errorHandler';
import { requireAuth, requireRoles } from './middleware/auth';
import { openApiSpec } from './docs/openapi';

import authRoutes from './modules/auth/auth.routes';
import coursesRoutes from './modules/courses/courses.routes';
import enrollmentsRoutes from './modules/enrollments/enrollments.routes';
import assessmentsRoutes from './modules/assessments/assessments.routes';
import assignmentsRoutes from './modules/assignments/assignments.routes';
import certificatesRoutes from './modules/certificates/certificates.routes';
import paymentsRoutes from './modules/payments/payments.routes';
import uploadsRoutes from './modules/uploads/uploads.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';
import analyticsRoutes from './modules/analytics/analytics.routes';
import adminRoutes from './modules/admin/admin.routes';
import instructorRoutes from './modules/instructor/instructor.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
    })
  );

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(cookieParser(env.COOKIE_SECRET));

  if (env.NODE_ENV !== 'test') {
    app.use(
      pinoHttp({
        logger,
        genReqId: (_req, res) => String(res.locals.requestId ?? ''),
      })
    );
  }

  app.use('/api/v1', globalRateLimiter);

  // Operational Health & Docs
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'edusphere-backend', timestamp: new Date().toISOString() });
  });

  app.get('/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ready', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'not_ready', database: 'unavailable' });
    }
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      data: { status: 'ok', version: 'v1', timezone: env.APP_TIMEZONE },
      requestId: res.locals.requestId ?? 'unknown',
    });
  });

  app.get('/metrics', requireAuth, requireRoles('ADMIN'), async (_req, res, next) => {
    try {
      const [users, courses, enrollments] = await Promise.all([
        prisma.user.count(),
        prisma.course.count(),
        prisma.enrollment.count(),
      ]);
      res.json({
        uptimeSeconds: Math.floor(process.uptime()),
        memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        counts: { users, courses, enrollments },
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // API v1 Modules
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1', coursesRoutes);
  app.use('/api/v1', enrollmentsRoutes);
  app.use('/api/v1', assessmentsRoutes);
  app.use('/api/v1', assignmentsRoutes);
  app.use('/api/v1', certificatesRoutes);
  app.use('/api/v1', paymentsRoutes);
  app.use('/api/v1', uploadsRoutes);
  app.use('/api/v1', notificationsRoutes);
  app.use('/api/v1', analyticsRoutes);
  app.use('/api/v1', adminRoutes);
  app.use('/api/v1', instructorRoutes);

  app.use(errorHandler);
  return app;
}
