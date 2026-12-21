import { err, ok, type AppError, type Result } from "@/lib/domain/result";
import type { RateLimiter, RateLimitPolicy, RateLimitStatus } from "@/lib/ports/rate-limiter";

export const AI_RATE_LIMIT: RateLimitPolicy = {
  bucket: "ai",
  limit: 15,
  windowMs: 60_000,
};

export const EXPORT_RATE_LIMIT: RateLimitPolicy = {
  bucket: "export",
  limit: 10,
  windowMs: 60_000,
};

/**
 * In-process sliding-window rate limiter.
 * Tracks exact request timestamps per (subject, bucket) and evicts entries older than windowMs.
 */
export class SlidingWindowRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, number[]>();

  async consume(
    subject: string,
    policy: RateLimitPolicy,
    nowMs = Date.now(),
  ): Promise<Result<RateLimitStatus, AppError>> {
    if (!subject || policy.limit <= 0 || policy.windowMs <= 0) {
      return err("VALIDATION_ERROR", "Invalid rate-limit policy or subject.");
    }

    const key = `${policy.bucket}:${subject}`;
    const cutoff = nowMs - policy.windowMs;
    const existing = this.windows.get(key) ?? [];
    const active = existing.filter((ts) => ts > cutoff);

    if (active.length >= policy.limit) {
      const oldest = active[0]!;
      const resetAtMs = oldest + policy.windowMs;
      const retryAfterMs = Math.max(1, resetAtMs - nowMs);
      this.windows.set(key, active);
      return err("RATE_LIMITED", "Too many requests. Please wait a moment and try again.", {
        bucket: policy.bucket,
        limit: policy.limit,
        resetAtMs,
        retryAfterMs,
      });
    }

    active.push(nowMs);
    this.windows.set(key, active);

    return ok({
      allowed: true,
      remaining: Math.max(0, policy.limit - active.length),
      resetAtMs: active[0]! + policy.windowMs,
    });
  }

  reset(subject: string, bucket?: string): void {
    if (bucket) {
      this.windows.delete(`${bucket}:${subject}`);
      return;
    }
    const suffix = `:${subject}`;
    for (const key of this.windows.keys()) {
      if (key.endsWith(suffix)) this.windows.delete(key);
    }
  }
}
