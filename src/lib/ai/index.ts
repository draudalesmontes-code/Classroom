import "server-only";

import { CodexLessonProvider, localEnabled } from "./codex-local";
import { configuredModel } from "./pricing";
import { OpenAILessonProvider } from "./openai";
import { SampleLessonProvider } from "./sample";
import type { LessonProvider, UsageSink } from "./types";

export function aiStatus(): { mode: LessonProvider["mode"]; model: string } {
  if (localEnabled()) return { mode: "codex-local", model: "Codex CLI" };
  const model = configuredModel();
  if (process.env.HOMEROOM_AI === "codex-local") return { mode: "sample", model };
  if (process.env.HOMEROOM_AI !== "mock" && (process.env.OPENAI_API_KEY?.trim() ?? "") !== "") return { mode: "openai", model };
  return { mode: "sample", model };
}

export function getLessonProvider(sink: UsageSink): LessonProvider {
  const { mode } = aiStatus();
  if (mode === "codex-local") return new CodexLessonProvider();
  if (mode === "openai") return new OpenAILessonProvider(sink);
  return new SampleLessonProvider();
}

export type { LessonProvider, UsageSink } from "./types";
