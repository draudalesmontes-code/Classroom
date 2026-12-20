"use server";

import { notFound } from "next/navigation";
import { aiStatus } from "@/lib/ai";
import { CodexLessonProvider } from "@/lib/ai/codex-local";
import { SampleLessonProvider } from "@/lib/ai/sample";
import { textElements, type EditorDeck } from "@/lib/editor/types";
import { normalizeOutline, type OutlineInput } from "@/lib/forms";
import { lessonContextFromForm, readLessonContext, type LessonContext } from "@/lib/lesson-context";
import { chunkPlainText } from "@/lib/sources/chunk";
import { SAMPLE_LESSON_TEXT, SAMPLE_LESSON_TITLE, SAMPLE_LESSON_URL } from "@/lib/sources/sample-lesson";

function requireDemo() {
  if (process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1") notFound();
}

function planner(sample: boolean) {
  return !sample && aiStatus().mode === "codex-local" ? new CodexLessonProvider() : new SampleLessonProvider();
}
const sampleChunks = chunkPlainText(SAMPLE_LESSON_TEXT, null).map(({ text }, chunkIndex) => ({
  text,
  chunkIndex,
  id: `water-${chunkIndex}`,
  pageNumber: null,
  filename: null,
  sourceTitle: "USGS · The water cycle",
  sourceKind: "url" as const,
  url: SAMPLE_LESSON_URL,
}));

export async function buildSample(form: FormData) {
  requireDemo();
  const dayCount = Number(form.get("days") ?? 3);
  const parsed = lessonContextFromForm(form, { prefix: "more", dayCount });
  if (!parsed.ok || !parsed.value) throw new Error("Choose between one and five days.");
  const sample = form.get("useSample") === "1";
  const prompt = sample ? SAMPLE_LESSON_TITLE : String(form.get("teaching") ?? "").trim().slice(0, 4000);
  if (!prompt) throw new Error("Enter a topic first.");
  const titleHint = prompt.slice(0, 140);
  const chunks = sample ? sampleChunks : [];
  const context = { ...parsed.value, topic: titleHint, sample, prompt };
  const draft = await planner(sample).generateOutline({ dayCount, titleHint: prompt, chunks, lessonContext: context });
  const topics = [
    "Water on Earth",
    "Where water is stored",
    "Water in the ground and air",
    "How water moves",
    "Sunlight and gravity",
  ];
  const outline = {
    title: draft.title,
    days: draft.days.map((day, index) => ({
      title: !sample ? day.title : dayCount === 1 ? titleHint : topics[Math.floor((index * topics.length) / dayCount)],
      objectives: day.objectives,
      points: day.points.map((point) => point.text),
    })),
  };
  return { context, outline, source: chunks[0]?.sourceTitle ?? "Teacher prompt" };
}

export async function writeSample(input: OutlineInput, context: LessonContext & { sample?: boolean; prompt?: string }): Promise<EditorDeck[]> {
  requireDemo();
  const sample = context.sample === true;
  const chunks = sample ? sampleChunks : [];
  const provider = planner(sample);
  const result = normalizeOutline(input);
  if (!result.ok) throw new Error(result.error);
  const { title, days } = result.value;
  const lessonContext = readLessonContext({ ...context, dayCount: days.length });
  return Promise.all(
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
          citations: slide.citations.map((citation) => {
            const chunk = chunks.find((item) => item.id === citation.chunkId)!;
            return {
              ...citation,
              labelTitle: chunk.sourceTitle,
              kind: chunk.sourceKind,
              url: chunk.url,
              filename: null,
              pageNumber: null,
              chunkIndex: chunk.chunkIndex,
            };
          }),
        })),
      };
    }),
  );
}
