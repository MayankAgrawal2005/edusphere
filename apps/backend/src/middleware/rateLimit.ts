import rateLimit from 'express-rate-limit';
import { ErrorCodes } from '@edusphere/shared';

export const authRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: ErrorCodes.RATE_LIMIT_EXCEEDED,
        message: 'Too many login attempts. Please try again in 60 seconds.',
        suggestion: 'Wait 60 seconds before trying again.',
        details: { retryAfterSeconds: 60 },
      },
      requestId: res.locals.requestId ?? 'unknown',
    });
  },
});

export const globalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: ErrorCodes.RATE_LIMIT_EXCEEDED,
        message: 'You have made too many requests. Please try again after a short pause.',
        details: { retryAfterSeconds: 60 },
      },
      requestId: res.locals.requestId ?? 'unknown',
    });
  },
});
