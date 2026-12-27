/**
 * Standard Enterprise REST API Client for BARGONJ v1 Backend.
 * - Uses in-memory Bearer access token provider (never persists auth tokens to localStorage).
 * - Adds X-Request-Id correlation UUID to every call.
 * - Validates API envelopes at runtime and maps errors cleanly to Persian user messages.
 * - Retries only safe idempotent GET requests on transient failures.
 */

import { FRONTEND_ENV } from '../../config/environment';
import type { ApiErrorCode, ApiErrorDetail, ApiResponseMeta } from '../../contracts/api';
import {
  validateApiErrorEnvelope,
  validateApiSuccessEnvelope,
  type ValidationResult,
} from '../../contracts/validators';

export class ApiClientError extends Error {
  readonly code: ApiErrorCode;
  readonly statusCode: number;
  readonly requestId: string;
  readonly details?: ApiErrorDetail[];

  constructor(params: {
    code: ApiErrorCode;
    message: string;
    statusCode: number;
    requestId: string;
    details?: ApiErrorDetail[];
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.code = params.code;
    this.statusCode = params.statusCode;
    this.requestId = params.requestId;
    this.details = params.details;
  }
}

export interface ApiClientRequestOptions<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  signal?: AbortSignal;
  idempotencyKey?: string;
  validateData?: (data: unknown) => ValidationResult<T>;
}

export interface ApiClientResult<T> {
  data: T;
  meta: ApiResponseMeta;
}

export interface ApiClientConfig {
  baseUrl?: string;
  timeoutMs?: number;
  getAccessToken?: () => string | null | Promise<string | null>;
  fetchImpl?: typeof fetch;
}

function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, string | number | boolean | undefined>
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const full = `${normalizedBase}${normalizedPath}`;
  if (!query) return full;
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (val !== undefined && val !== '') {
      params.set(key, String(val));
    }
  }
  const qs = params.toString();
  return qs ? `${full}?${qs}` : full;
}

function statusToErrorCode(status: number): ApiErrorCode {
  if (status === 400) return 'BAD_REQUEST';
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 422) return 'VALIDATION_ERROR';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 503) return 'SERVICE_UNAVAILABLE';
  return 'INTERNAL_ERROR';
}

function defaultPersianErrorMessage(code: ApiErrorCode): string {
  switch (code) {
    case 'UNAUTHORIZED':
      return 'برای انجام این عملیات باید مجدداً وارد حساب کاربری شوید.';
    case 'FORBIDDEN':
      return 'شما مجوز دسترسی به این بخش یا عملیات را ندارید.';
    case 'NOT_FOUND':
      return 'منبع درخواستی در سرور یافت نشد.';
    case 'CONFLICT':
      return 'تداخل در ثبت اطلاعات؛ ممکن است این عملیات قبلاً انجام شده باشد.';
    case 'VALIDATION_ERROR':
    case 'BAD_REQUEST':
      return 'اطلاعات ارسالی نامعتبر یا ناقص است.';
    case 'RATE_LIMITED':
      return 'تعداد درخواست‌ها بیش از حد مجاز است؛ لطفاً چند لحظه صبر کنید.';
    case 'SERVICE_UNAVAILABLE':
      return 'سرویس موقتاً در دسترس نیست؛ لطفاً دقایقی دیگر تلاش کنید.';
    case 'TIMEOUT_ERROR':
      return 'زمان پاسخ‌گویی سرور به پایان رسید.';
    case 'NETWORK_ERROR':
      return 'ارتباط با سرور برقرار نشد.';
    case 'INVALID_RESPONSE':
      return 'ساختار پاسخ دریافتی از سرور معتبر نیست.';
    default:
      return 'خطای داخلی سرور رخ داده است.';
  }
}

export class BargonjApiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly getAccessToken?: () => string | null | Promise<string | null>;
  private readonly fetchImpl: typeof fetch;
  private inMemoryToken: string | null = null;

  constructor(config: ApiClientConfig = {}) {
    this.baseUrl = config.baseUrl ?? FRONTEND_ENV.apiBaseUrl;
    this.timeoutMs = config.timeoutMs ?? FRONTEND_ENV.apiTimeoutMs;
    this.getAccessToken = config.getAccessToken;
    this.fetchImpl = config.fetchImpl ?? fetch.bind(globalThis);
  }

  /** Stores Bearer access token strictly in JS memory (never localStorage/sessionStorage). */
  setAccessToken(token: string | null): void {
    this.inMemoryToken = token;
  }

  /** Reads the current in-memory Bearer token for binary upload/export requests. */
  getCurrentAccessToken(): string | null {
    return this.inMemoryToken;
  }

  async request<T>(
    path: string,
    options: ApiClientRequestOptions<T> = {}
  ): Promise<ApiClientResult<T>> {
    const method = options.method ?? 'GET';
    const requestId = generateRequestId();
    const maxRetries = method === 'GET' ? Math.max(0, options.retries ?? 1) : 0;
    const url = buildUrl(this.baseUrl, path, options.query);

    const token = this.getAccessToken
      ? await this.getAccessToken()
      : this.inMemoryToken;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-Id': requestId,
      ...options.headers,
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (options.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }

    let lastError: ApiClientError | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(
        () => controller.abort(),
        options.timeoutMs ?? this.timeoutMs
      );
      const onExternalAbort = () => controller.abort();
      options.signal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        const response = await this.fetchImpl(url, {
          method,
          headers,
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: controller.signal,
          credentials: 'same-origin',
        });

        let payload: unknown = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }

        if (!response.ok) {
          if (validateApiErrorEnvelope(payload)) {
            throw new ApiClientError({
              code: payload.error.code,
              message: payload.error.message,
              statusCode: response.status,
              requestId: payload.error.requestId || requestId,
              details: payload.error.details,
            });
          }
          const code = statusToErrorCode(response.status);
          throw new ApiClientError({
            code,
            message: defaultPersianErrorMessage(code),
            statusCode: response.status,
            requestId,
          });
        }

        const checked = validateApiSuccessEnvelope<T>(payload, options.validateData);
        if (checked.ok === false) {
          throw new ApiClientError({
            code: 'INVALID_RESPONSE',
            message: checked.error,
            statusCode: response.status,
            requestId,
          });
        }

        return { data: checked.value.data, meta: checked.value.meta };
      } catch (err) {
        if (err instanceof ApiClientError) {
          lastError = err;
          if (err.statusCode >= 400 && err.statusCode < 500) {
            throw err;
          }
        } else if (err instanceof Error && err.name === 'AbortError') {
          lastError = new ApiClientError({
            code: 'TIMEOUT_ERROR',
            message: defaultPersianErrorMessage('TIMEOUT_ERROR'),
            statusCode: 0,
            requestId,
          });
        } else {
          lastError = new ApiClientError({
            code: 'NETWORK_ERROR',
            message: defaultPersianErrorMessage('NETWORK_ERROR'),
            statusCode: 0,
            requestId,
          });
        }

        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 180 * (attempt + 1)));
        }
      } finally {
        clearTimeout(timeoutHandle);
        options.signal?.removeEventListener('abort', onExternalAbort);
      }
    }

    throw (
      lastError ??
      new ApiClientError({
        code: 'INTERNAL_ERROR',
        message: defaultPersianErrorMessage('INTERNAL_ERROR'),
        statusCode: 500,
        requestId,
      })
    );
  }

  get<T>(path: string, options?: Omit<ApiClientRequestOptions<T>, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  post<T>(path: string, body?: unknown, options?: Omit<ApiClientRequestOptions<T>, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'POST', body });
  }

  patch<T>(path: string, body?: unknown, options?: Omit<ApiClientRequestOptions<T>, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'PATCH', body });
  }

  put<T>(path: string, body?: unknown, options?: Omit<ApiClientRequestOptions<T>, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'PUT', body });
  }

  delete<T>(path: string, options?: Omit<ApiClientRequestOptions<T>, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

export const bargonjApiClient = new BargonjApiClient();
