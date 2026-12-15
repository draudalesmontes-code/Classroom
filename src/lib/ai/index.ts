import "server-only";

import { configuredModel } from "./pricing";
import { OpenAILessonProvider } from "./openai";
import { SampleLessonProvider } from "./sample";
import type { LessonProvider, UsageSink } from "./types";

export function aiStatus(): { mode: "openai" | "sample"; model: string } {
  const model = configuredModel();
  if (process.env.HOMEROOM_AI !== "mock" && (process.env.OPENAI_API_KEY?.trim() ?? "") !== "") return { mode: "openai", model };
  return { mode: "sample", model };
}

export function getLessonProvider(sink: UsageSink): LessonProvider {
  if (aiStatus().mode === "openai") return new OpenAILessonProvider(sink);
  return new SampleLessonProvider();
}

export type { LessonProvider, UsageSink } from "./types";
