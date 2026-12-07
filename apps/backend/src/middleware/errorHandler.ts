import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { MulterError } from 'multer';
import { ErrorCodes } from '@edusphere/shared';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (res.locals.requestId as string) || 'unknown';

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.suggestion ? { suggestion: err.suggestion } : {}),
        ...(err.details ? { details: err.details } : {}),
        ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
      },
      requestId,
    });
    return;
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    const firstMsg = err.issues[0]?.message ?? 'Please check the highlighted fields and try again.';
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_FAILED,
        message: firstMsg,
        suggestion: 'Correct the highlighted fields and submit again.',
        fieldErrors,
      },
      requestId,
    });
    return;
  }

  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({
        success: false,
        error: {
          code: ErrorCodes.FILE_SIZE_EXCEEDED,
          message: 'Your selected file exceeds the maximum allowed upload size.',
          suggestion: 'Choose a smaller file and try again.',
        },
        requestId,
      });
      return;
    }
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_FAILED,
        message: 'The uploaded file could not be processed. Please verify the file and try again.',
      },
      requestId,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    logger.error({ requestId, prismaCode: err.code, path: req.originalUrl }, 'Database request error');
    if (err.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          code: ErrorCodes.DUPLICATE_SUBMISSION,
          message: 'This record already exists. Duplicate entries are not allowed.',
        },
        requestId,
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        error: {
          code: ErrorCodes.NOT_FOUND,
          message: 'The requested item could not be found.',
        },
        requestId,
      });
      return;
    }
    res.status(503).json({
      success: false,
      error: {
        code: ErrorCodes.DATABASE_UNAVAILABLE,
        message: 'We are temporarily unable to access your learning data. Please try again shortly.',
      },
      requestId,
    });
    return;
  }

  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    logger.error({ requestId, path: req.originalUrl }, 'Database connection unavailable');
    res.status(503).json({
      success: false,
      error: {
        code: ErrorCodes.DATABASE_UNAVAILABLE,
        message: 'We are temporarily unable to access your learning data. Please try again shortly.',
      },
      requestId,
    });
    return;
  }

  logger.error(
    {
      requestId,
      path: req.originalUrl,
      method: req.method,
      errorMessage: err instanceof Error ? err.message : 'Unknown error',
    },
    'Unhandled server exception'
  );

  res.status(500).json({
    success: false,
    error: {
      code: ErrorCodes.INTERNAL_ERROR,
      message: 'We could not complete your request right now. Please try again shortly.',
      suggestion: 'If this problem persists, please contact support with your request reference.',
    },
    requestId,
  });
}
