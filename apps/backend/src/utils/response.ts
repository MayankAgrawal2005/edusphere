import { Response } from 'express';
import { ApiResponse } from '@edusphere/shared';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Record<string, unknown>
): void {
  const payload: ApiResponse<T> = {
    success: true,
    data,
    ...(meta ? { meta } : {}),
    requestId: res.locals.requestId ?? 'unknown',
  };
  res.status(statusCode).json(payload);
}
