import { ApiResponse } from '@edusphere/shared';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly suggestion?: string;
  public readonly details?: Record<string, unknown>;
  public readonly fieldErrors?: Record<string, string[]>;
  public readonly requestId?: string;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    suggestion?: string;
    details?: Record<string, unknown>;
    fieldErrors?: Record<string, string[]>;
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.code = params.code;
    this.suggestion = params.suggestion;
    this.details = params.details;
    this.fieldErrors = params.fieldErrors;
    this.requestId = params.requestId;
  }
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '/api/v1';

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const { skipAuthRefresh, headers, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      credentials: 'include',
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(headers || {}),
      },
    });
  } catch {
    throw new ApiClientError({
      status: 0,
      code: 'NETWORK_DISCONNECTED',
      message: 'Your internet connection appears to be unavailable. Reconnect and try again.',
      suggestion: 'Check your network connection and retry.',
    });
  }

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/')) {
    try {
      const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (refreshRes.ok) {
        return apiFetch<T>(path, { ...options, skipAuthRefresh: true });
      }
    } catch {
      // Fall through to error parsing
    }
  }

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;

  if (!res.ok || !json || !json.success) {
    const err = json?.error;
    throw new ApiClientError({
      status: res.status,
      code: err?.code || 'INTERNAL_ERROR',
      message:
        err?.message ||
        'We could not complete your request right now. Please try again shortly.',
      suggestion: err?.suggestion,
      details: err?.details,
      fieldErrors: err?.fieldErrors,
      requestId: json?.requestId,
    });
  }

  return json.data as T;
}
