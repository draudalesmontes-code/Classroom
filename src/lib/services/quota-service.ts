import { err, ok, type AppError, type Result } from "@/lib/domain/result";
import { AI_RATE_LIMIT } from "@/lib/domain/rate-limiter";
import type { QuotaKind, QuotaRepository } from "@/lib/ports/quota-repository";
import type { RateLimiter, RateLimitPolicy } from "@/lib/ports/rate-limiter";

export const DAILY_USD_CAP = 2;
export const MONTHLY_IMAGE_CAP = 30;

export function utcDayStartIso(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

export function utcMonthStartIso(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export interface RunWithQuotaInput<T> {
  userId: string;
  kind: QuotaKind;
  estimatedAmount: number;
  idempotencyKey: string;
  capOverride?: number;
  rateLimitPolicy?: RateLimitPolicy | null;
  now?: Date;
  execute: () => Promise<{ value: T; actualAmount?: number }>;
}

export class QuotaService {
  constructor(
    private readonly quotas: QuotaRepository,
    private readonly rateLimiter: RateLimiter,
    private readonly dailyUsdCap = DAILY_USD_CAP,
    private readonly monthlyImageCap = MONTHLY_IMAGE_CAP,
  ) {}

  async checkRateLimit(
    userId: string,
    policy: RateLimitPolicy,
    nowMs = Date.now(),
  ): Promise<Result<void, AppError>> {
    const consumed = await this.rateLimiter.consume(userId, policy, nowMs);
    if (!consumed.ok) return consumed;
    return ok(undefined);
  }

  async runWithQuota<T>(input: RunWithQuotaInput<T>): Promise<Result<T, AppError>> {
    const now = input.now ?? new Date();
    const policy = input.rateLimitPolicy === undefined ? AI_RATE_LIMIT : input.rateLimitPolicy;

    if (policy) {
      const rate = await this.rateLimiter.consume(input.userId, policy, now.getTime());
      if (!rate.ok) return rate;
    }

    const cap = input.capOverride ?? (input.kind === "usd" ? this.dailyUsdCap : this.monthlyImageCap);
    const windowStartIso = input.kind === "usd" ? utcDayStartIso(now) : utcMonthStartIso(now);

    const reserved = await this.quotas.reserve({
      userId: input.userId,
      kind: input.kind,
      amount: input.estimatedAmount,
      cap,
      windowStartIso,
      idempotencyKey: input.idempotencyKey,
    });
    if (!reserved.ok) return reserved;

    const { reservationId } = reserved.value;
    try {
      const { value, actualAmount } = await input.execute();
      await this.quotas.commit(input.userId, reservationId, actualAmount);
      return ok(value);
    } catch (error) {
      await this.quotas.release(input.userId, reservationId);
      const message = error instanceof Error ? error.message : "AI operation failed.";
      return err("INTERNAL_ERROR", message);
    }
  }
}
