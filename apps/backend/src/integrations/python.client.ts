import { env } from '../config/env';
import { logger } from '../config/logger';
import { AppError, Errors } from '../utils/errors';

async function callPython<T>(path: string, body: unknown, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${env.PYTHON_SERVICE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': env.INTERNAL_SERVICE_TOKEN,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;

    if (!res.ok) {
      if (res.status === 400 && data && typeof data.detail === 'object' && data.detail !== null) {
        const detail = data.detail as { code?: string; message?: string; details?: Record<string, unknown> };
        throw new AppError({
          statusCode: 400,
          code: detail.code || 'VALIDATION_FAILED',
          message: detail.message || 'Validation failed during grading.',
          details: detail.details,
        });
      }
      throw Errors.gradingServiceUnavailable();
    }

    return data as T;
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.warn({ path, err: err instanceof Error ? err.message : 'unknown' }, 'Python service unavailable');
    throw Errors.gradingServiceUnavailable();
  } finally {
    clearTimeout(timer);
  }
}

export interface McqGradingResult {
  assessment_version_id: string;
  earned_marks: string;
  total_marks: string;
  percentage: string;
  passed: boolean;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  breakdown: Array<Record<string, unknown>>;
}

export const pythonClient = {
  gradeMcq: (payload: unknown) => callPython<McqGradingResult>('/v1/grading/mcq', payload),
  gradeRubric: (payload: unknown) =>
    callPython<{
      assignment_id: string;
      total_marks: string;
      max_marks: string;
      percentage: string;
      passed: boolean;
      criteria_breakdown: Array<Record<string, unknown>>;
    }>('/v1/grading/rubric', payload),
  validateCsv: (csvContent: string) =>
    callPython<{
      valid: boolean;
      total_rows?: number;
      valid_rows?: number;
      errors: Array<{ row: number; message: string }>;
      preview: Array<Record<string, unknown>>;
    }>('/v1/content/csv/validate', { csv_content: csvContent }),
  validateAssignmentMetadata: (payload: {
    filename: string;
    declared_mime_type: string;
    size_bytes: number;
  }) =>
    callPython<{
      valid: boolean;
      code?: string;
      message?: string;
      safe_filename?: string;
      extension?: string;
    }>('/v1/content/assignment-metadata', payload),
  prepareCertificate: (payload: unknown) =>
    callPython<Record<string, unknown>>('/v1/certificates/prepare', payload),
  courseCompletionAnalytics: (payload: unknown) =>
    callPython<Record<string, unknown>>('/v1/analytics/course-completion', payload),
  cohortPerformanceAnalytics: (payload: unknown) =>
    callPython<Record<string, unknown>>('/v1/analytics/cohort-performance', payload),
  atRiskAnalytics: (payload: unknown) =>
    callPython<Record<string, unknown>>('/v1/analytics/at-risk', payload),
};
