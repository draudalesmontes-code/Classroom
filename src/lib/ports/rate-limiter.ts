import type { Result, AppError } from "@/lib/domain/result";

export interface RateLimitPolicy {
  /** Logical bucket name, e.g. "ai" or "export". */
  bucket: string;
  /** Maximum requests allowed within windowMs. */
  limit: number;
  /** Sliding window duration in milliseconds. */
  windowMs: number;
}

export interface RateLimitStatus {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export interface RateLimiter {
  consume(subject: string, policy: RateLimitPolicy, nowMs?: number): Promise<Result<RateLimitStatus, AppError>>;
  reset?(subject: string, bucket?: string): void;
}
