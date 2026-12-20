"use server";

import { notFound } from "next/navigation";
import { aiStatus } from "@/lib/ai";
import type { SourceChunkInput } from "@/lib/ai/types";
import { CodexLessonProvider } from "@/lib/ai/codex-local";
import { SampleLessonProvider } from "@/lib/ai/sample";
import { gatherAddedContext, gatherDemoSources } from "@/lib/demo-sources";
import type { AddedContext, ContextSource, DeckOutline, RegeneratedSlide } from "@/lib/editor/context-files";
import { regenerateUnlocked } from "@/lib/regenerate-deck";
import { textElements, type DocumentImage, type EditorDeck } from "@/lib/editor/types";
import { UserError } from "@/lib/errors";
import { normalizeOutline, type OutlineInput } from "@/lib/forms";
import { lessonContextFromForm, readLessonContext, type LessonContext } from "@/lib/lesson-context";
import { extractStyleSample, formatStyleSamplePrompt } from "@/lib/sources/style-sample";

type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export type DemoContext = LessonContext & { prompt?: string };
export type DemoPlan = { context: DemoContext; outline: OutlineInput; sources: string[]; chunks: SourceChunkInput[]; documentImages: DocumentImage[]; contextSources: ContextSource[] };

function requireDemo() {
  if (process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1") notFound();
}

// With HOMEROOM_AI=codex-local this is always Codex; there is no sample fallback.
function planner() {
  return aiStatus().mode === "codex-local" ? new CodexLessonProvider() : new SampleLessonProvider();
}

function failure(error: unknown): { ok: false; error: string } {
  if (error instanceof UserError) return { ok: false, error: error.message };
  console.error("[demo] generation failed", error);
  const detail = error instanceof Error && error.message ? ` (${error.message.slice(0, 300)})` : "";
  return { ok: false, error: `Could not draft this lesson${detail}.` };
}

export async function buildSample(form: FormData): Promise<Result<DemoPlan>> {
  requireDemo();
  try {
    const dayCount = Number(form.get("days") ?? 3);
    const parsed = lessonContextFromForm(form, { prefix: "more", dayCount });
    if (!parsed.ok || !parsed.value) throw new UserError("Choose between one and five days.");
    const { prompt, chunks, titles, documentImages, contextSources } = await gatherDemoSources(form);
    const rawStyle = form.get("styleSample");
    let teachingStyle = parsed.value.teachingStyle ?? null;
    if (
      rawStyle &&
      typeof rawStyle === "object" &&
      "arrayBuffer" in rawStyle &&
      (rawStyle as File).size > 0
    ) {
      const sampleStyle = await extractStyleSample(rawStyle as File);
      teachingStyle = formatStyleSamplePrompt(sampleStyle);
    }
    const context: DemoContext = { ...parsed.value, topic: prompt.slice(0, 140), teachingStyle, prompt };
    const draft = await planner().generateOutline({ dayCount, titleHint: prompt, chunks, lessonContext: context });
    const outline = {
      title: draft.title,
      days: draft.days.map((day) => ({ title: day.title, objectives: day.objectives, points: day.points.map((point) => point.text) })),
    };
    return { ok: true, value: { context, outline, sources: titles.length ? titles : ["Teacher prompt"], chunks, documentImages, contextSources } };
  } catch (error) {
    return failure(error);
  }
}

export async function writeSample(input: OutlineInput, context: DemoContext, chunks: SourceChunkInput[] = []): Promise<Result<EditorDeck[]>> {
  requireDemo();
  try {
    const provider = planner();
    const result = normalizeOutline(input);
    if (!result.ok) throw new UserError(result.error);
    const { title, days } = result.value;
    const lessonContext = readLessonContext({ ...context, dayCount: days.length });
    const decks = await Promise.all(
      days.map(async (day, index) => {
        const draft = await provider.generateDeck({
          planTitle: title,
          teacherPrompt: context.prompt,
          dayTitle: day.title,
          objectives: day.objectives,
          points: day.points,
          dayIndex: index + 1,
          dayCount: days.length,
          lessonContext,
          slideCount: day.slideCount,
          chunks,
          otherDayTitles: days.filter((other) => other !== day).map((other) => other.title),
        });
        return {
          id: `day-${index}`,
          title: draft.title,
          slides: draft.slides.map((slide, position) => ({
            id: `day-${index}-slide-${position}`,
            position,
            layout: slide.layout,
            locked: false,
            animations: [],
            notes: slide.notes,
            elements: textElements(slide.title, slide.bullets),
            citations: slide.citations.flatMap((citation) => {
              const chunk = chunks.find((item) => item.id === citation.chunkId);
              if (!chunk) return [];
              return [{
                ...citation,
                labelTitle: chunk.sourceTitle,
                kind: chunk.sourceKind,
                url: chunk.url,
                filename: chunk.filename,
                pageNumber: chunk.pageNumber,
                chunkIndex: chunk.chunkIndex,
              }];
            }),
          })),
        };
      }),
    );
    return { ok: true, value: decks };
  } catch (error) {
    return failure(error);
  }
}

export async function addDemoContext(form: FormData): Promise<Result<AddedContext>> {
  requireDemo();
  try {
    const file = form.get("file");
    const upload = file && typeof file === "object" && "arrayBuffer" in file ? (file as File) : null;
    const id = "ctx-" + crypto.randomUUID().slice(0, 8);
    return { ok: true, value: await gatherAddedContext({ file: upload, url: String(form.get("url") ?? "") }, id) };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    return { ok: false, error: "Couldn't read that file or link." };
  }
}

export async function regenerateDemo(input: {
  outline: DeckOutline;
  notes: string;
  context: DemoContext;
  chunks: SourceChunkInput[];
  dayIndex: number;
  dayCount: number;
  day: { title: string; objectives: string; points: string[] } | null;
  otherDayTitles: string[];
}): Promise<Result<RegeneratedSlide[]>> {
  requireDemo();
  try {
    const slides = await regenerateUnlocked(planner(), {
      outline: input.outline,
      notes: input.notes,
      chunks: input.chunks,
      lessonContext: readLessonContext(input.context),
      teacherPrompt: input.context.prompt,
      dayIndex: input.dayIndex,
      dayCount: input.dayCount,
      day: input.day,
      otherDayTitles: input.otherDayTitles,
    });
    return { ok: true, value: slides };
  } catch (error) {
    return failure(error);
  }
}
