import assert from "node:assert/strict";
import test from "node:test";
import { InMemoryQuotaRepository } from "../src/lib/adapters/memory";
import { AI_RATE_LIMIT, EXPORT_RATE_LIMIT, SlidingWindowRateLimiter } from "../src/lib/domain/rate-limiter";
import { QuotaService } from "../src/lib/services/quota-service";

test("QuotaService commits quota on success and releases quota on provider failure", async () => {
  const repo = new InMemoryQuotaRepository();
  const limiter = new SlidingWindowRateLimiter();
  const service = new QuotaService(repo, limiter, 2, 30);

  // Success commits actual amount
  const okRes = await service.runWithQuota({
    userId: "u1",
    kind: "usd",
    estimatedAmount: 0.5,
    idempotencyKey: "req-1",
    execute: async () => ({ value: "draft-ok", actualAmount: 0.25 }),
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) assert.equal(okRes.value, "draft-ok");
  assert.equal(repo.getActiveTotal("u1", "usd"), 0.25);

  // Provider error releases reservation so failed calls don't burn quota
  const failRes = await service.runWithQuota({
    userId: "u1",
    kind: "usd",
    estimatedAmount: 1.5,
    idempotencyKey: "req-2",
    execute: async () => {
      throw new Error("Upstream timeout");
    },
  });
  assert.equal(failRes.ok, false);
  assert.equal(repo.getActiveTotal("u1", "usd"), 0.25, "Failed call must release its reservation");
});

test("QuotaService enforces monthly image cap under concurrent burst", async () => {
  const repo = new InMemoryQuotaRepository();
  const limiter = new SlidingWindowRateLimiter();
  const service = new QuotaService(repo, limiter, 2, 3); // cap = 3 images

  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      service.runWithQuota({
        userId: "u-burst",
        kind: "image",
        estimatedAmount: 1,
        idempotencyKey: `img-${i}`,
        rateLimitPolicy: null,
        execute: async () => {
          await new Promise((r) => setTimeout(r, 10));
          return { value: `url-${i}`, actualAmount: 1 };
        },
      }),
    ),
  );

  const succeeded = results.filter((r) => r.ok);
  const exceeded = results.filter((r) => !r.ok && r.error.code === "QUOTA_EXCEEDED");
  assert.equal(succeeded.length, 3);
  assert.equal(exceeded.length, 5);
  assert.equal(repo.getActiveTotal("u-burst", "image"), 3);
});

test("SlidingWindowRateLimiter enforces AI (15/min) and Export (10/min) windows and resets after window", async () => {
  const limiter = new SlidingWindowRateLimiter();
  const start = 1_700_000_000_000;

  for (let i = 0; i < 10; i++) {
    const res = await limiter.consume("u-export", EXPORT_RATE_LIMIT, start + i * 100);
    assert.equal(res.ok, true);
  }
  const blocked = await limiter.consume("u-export", EXPORT_RATE_LIMIT, start + 2_000);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.error.code, "RATE_LIMITED");

  // Different subject is unaffected
  const otherUser = await limiter.consume("u-other", EXPORT_RATE_LIMIT, start + 2_000);
  assert.equal(otherUser.ok, true);

  // After 60s window passes, u-export is allowed again
  const afterWindow = await limiter.consume("u-export", EXPORT_RATE_LIMIT, start + 61_000);
  assert.equal(afterWindow.ok, true);

  // AI policy allows 15/min and blocks 16th
  for (let i = 0; i < 15; i++) {
    const r = await limiter.consume("u-ai", AI_RATE_LIMIT, start + i * 10);
    assert.equal(r.ok, true);
  }
  const ai16 = await limiter.consume("u-ai", AI_RATE_LIMIT, start + 500);
  assert.equal(ai16.ok, false);
  if (!ai16.ok) assert.equal(ai16.error.code, "RATE_LIMITED");
});
