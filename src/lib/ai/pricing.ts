export type ModelRates = {
  input: number;
  cachedInput: number;
  cacheWrite: number;
  output: number;
  longContextFrom: number | null;
};

/** Standard rates per 1M tokens from OpenAI's pricing page, December 2026. */
const RATES: Record<string, ModelRates> = {
  "gpt-6.1-terra": { input: 1, cachedInput: 0.05, cacheWrite: 1.25, output: 5, longContextFrom: 272_000 },
  "gpt-6.1-sol": { input: 2, cachedInput: 0.1, cacheWrite: 2.5, output: 10, longContextFrom: 272_000 },
  "gpt-6.2-sol": { input: 2, cachedInput: 0.1, cacheWrite: 2.5, output: 10, longContextFrom: 272_000 },
  "gpt-6.2-astra": { input: 8, cachedInput: 0.4, cacheWrite: 10, output: 40, longContextFrom: 272_000 },
  "gpt-6-luna": { input: 0.1, cachedInput: 0.01, cacheWrite: 0.125, output: 0.5, longContextFrom: 272_000 },
  "gpt-6-sol": { input: 2, cachedInput: 0.2, cacheWrite: 2.5, output: 10, longContextFrom: 272_000 },
  "gpt-6-astra": { input: 10, cachedInput: 1, cacheWrite: 12.5, output: 50, longContextFrom: 272_000 },
  "gpt-5.4-mini": { input: 0.75, cachedInput: 0.075, cacheWrite: 0.75, output: 4.5, longContextFrom: null },
  "gpt-4.1": { input: 2, cachedInput: 0.5, cacheWrite: 2, output: 8, longContextFrom: null },
  "gpt-4.1-mini": { input: 0.4, cachedInput: 0.1, cacheWrite: 0.4, output: 1.6, longContextFrom: null },
  "gpt-4o-mini": { input: 0.15, cachedInput: 0.075, cacheWrite: 0.15, output: 0.6, longContextFrom: null },
};

export const DEFAULT_MODEL = "gpt-6.1-terra";
const FALLBACK = RATES[DEFAULT_MODEL]!;

export function ratesFor(model: string): { rates: ModelRates; known: boolean } {
  const key = Object.keys(RATES).find((name) => model === name || model.startsWith(`${name}-`));
  if (!key) return { rates: FALLBACK, known: false };
  return { rates: RATES[key]!, known: true };
}

export function estimateCost(input: {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
}): number {
  const { rates } = ratesFor(input.model);
  const cached = Math.max(0, input.cachedInputTokens);
  const writes = Math.max(0, input.cacheWriteTokens);
  const fresh = Math.max(0, input.inputTokens - cached - writes);
  let cost =
    (fresh * rates.input + cached * rates.cachedInput + writes * rates.cacheWrite + input.outputTokens * rates.output) /
    1_000_000;
  if (rates.longContextFrom !== null && input.inputTokens > rates.longContextFrom) {
    cost =
      ((fresh * rates.input + cached * rates.cachedInput + writes * rates.cacheWrite) * 2 + input.outputTokens * rates.output * 1.5) /
      1_000_000;
  }
  return Math.round(cost * 1_000_000) / 1_000_000;
}

export function configuredModel(): string {
  const raw = process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
  return /^[A-Za-z0-9._-]{1,80}$/.test(raw) ? raw : DEFAULT_MODEL;
}

export function reasoningEffort(model: string): "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max" | null {
  const raw = process.env.OPENAI_REASONING_EFFORT?.trim().toLowerCase() ?? "";
  if (raw === "off" || raw === "skip") return null;
  if (!/^gpt-(6|5\.[4-9])/.test(model)) return null;
  if (raw === "none" || raw === "minimal" || raw === "low" || raw === "medium" || raw === "high" || raw === "xhigh" || raw === "max") {
    return raw;
  }
  return "low";
}
