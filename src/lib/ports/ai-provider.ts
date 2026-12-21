import type { LessonProvider } from "@/lib/ai/types";

/** Narrow port alias so application services depend on the abstraction, not concrete providers. */
export type AiProvider = LessonProvider;
