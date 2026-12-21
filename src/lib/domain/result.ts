export type AppErrorCode =
  | "VERSION_CONFLICT"
  | "QUOTA_EXCEEDED"
  | "RATE_LIMITED"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "STORAGE_ERROR"
  | "INTERNAL_ERROR";

export interface AppError {
  readonly code: AppErrorCode;
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

export type Result<T, E = AppError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err(
  code: AppErrorCode,
  message: string,
  details?: Record<string, unknown>,
): Result<never, AppError> {
  return details
    ? { ok: false, error: { code, message, details } }
    : { ok: false, error: { code, message } };
}

export function isOk<T, E>(result: Result<T, E>): result is { readonly ok: true; readonly value: T } {
  return result.ok;
}

export function isErr<T, E>(result: Result<T, E>): result is { readonly ok: false; readonly error: E } {
  return !result.ok;
}

export function mapResult<T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> {
  return result.ok ? { ok: true, value: fn(result.value) } : result;
}

export function appErrorToHttpStatus(code: AppErrorCode): number {
  switch (code) {
    case "UNAUTHORIZED":
      return 401;
    case "NOT_FOUND":
      return 404;
    case "VERSION_CONFLICT":
      return 409;
    case "VALIDATION_ERROR":
      return 400;
    case "QUOTA_EXCEEDED":
      return 402;
    case "RATE_LIMITED":
      return 429;
    case "STORAGE_ERROR":
      return 502;
    case "INTERNAL_ERROR":
      return 500;
  }
}
