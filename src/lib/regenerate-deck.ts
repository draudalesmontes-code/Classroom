import type { DeckDraft, DeckRequest, SourceChunkInput } from "./ai/types";
import { regenerationPlan, cleanNotes, type DeckOutline, type RegeneratedSlide } from "./editor/context-files";
import { textElements } from "./editor/types";
import { UserError } from "./errors";
import { clampSlideCount, emptyLessonContext, type LessonContext } from "./lesson-context";

export type RegenerateInput = {
  outline: DeckOutline;
  notes: string;
  chunks: SourceChunkInput[];
  lessonContext: LessonContext | null;
  planTitle?: string;
  teacherPrompt?: string;
  dayIndex: number;
  dayCount: number;
  day?: { title: string; objectives: string; points: string[] } | null;
  otherDayTitles?: string[];
};

/** Writes fresh content for the deck's unlocked slides only, using the latest context. */
export async function regenerateUnlocked(
  provider: { generateDeck(input: DeckRequest): Promise<DeckDraft> },
  input: RegenerateInput,
): Promise<RegeneratedSlide[]> {
  const plan = regenerationPlan(input.outline);
  if (plan.blocked) throw new UserError(plan.summary);
  const notes = cleanNotes(input.notes);
  const lessonContext: LessonContext = { ...(input.lessonContext ?? emptyLessonContext()), priorKnowledge: notes || null };
  const unlockedTitles = input.outline.slides.filter((slide) => !slide.locked).map((slide) => slide.title).filter(Boolean);
  const lockedTitles = input.outline.slides.filter((slide) => slide.locked).map((slide) => slide.title).filter(Boolean);
  const points = input.day?.points.length ? input.day.points : unlockedTitles.length ? unlockedTitles : [input.outline.title];
  const objectives = [
    input.day?.objectives ?? "",
    lockedTitles.length ? `These slides are kept as-is, so don't repeat them: ${lockedTitles.join("; ")}.` : "",
  ].filter(Boolean).join(" ");
  const draft = await provider.generateDeck({
    planTitle: input.planTitle || input.outline.title,
    teacherPrompt: [input.teacherPrompt, notes && `Extra instructions: ${notes}`].filter(Boolean).join("\n") || undefined,
    dayTitle: input.day?.title || input.outline.title,
    objectives: objectives || input.outline.title,
    points,
    dayIndex: input.dayIndex,
    dayCount: input.dayCount,
    lessonContext,
    slideCount: clampSlideCount(plan.unlocked),
    chunks: input.chunks,
    otherDayTitles: input.otherDayTitles ?? [],
  });
  if (!draft.slides.length) throw new UserError("The regenerated slides came back empty. Try again.");
  const byId = new Map(input.chunks.map((chunk) => [chunk.id, chunk]));
  return draft.slides.slice(0, plan.unlocked).map((slide) => ({
    layout: slide.layout,
    notes: slide.notes,
    elements: textElements(slide.title, slide.bullets),
    citations: slide.citations.flatMap((citation) => {
      const chunk = byId.get(citation.chunkId);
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
  }));
}
