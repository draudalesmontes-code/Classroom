import { LIMITS } from "../limits";
import { repairDeck, repairOutline, bestChunk } from "./repair";
import { claimPool, shortTitle } from "./text";
import type { DeckDraft, DeckRequest, LessonProvider, OutlineDraft, OutlineRequest, RegenRequest, SlideDraft } from "./types";

export class SampleLessonProvider implements LessonProvider {
  readonly mode = "sample" as const;
  readonly model = "sample-planner";

  async generateOutline(input: OutlineRequest): Promise<OutlineDraft> {
    const chunks = input.chunks.map((chunk) => ({ id: chunk.id, text: chunk.text }));
    const pool = claimPool(chunks);
    const days = Array.from({ length: input.dayCount }, (_, index) => {
      const slice = take(pool, index, input.dayCount, 4);
      const points = slice.map((claim) => ({ text: claim.text, chunkIds: [claim.chunkId] }));
      return {
        title: shortTitle(points[0]?.text ?? input.titleHint, `Day ${index + 1}`),
        objectives: points[0]
          ? `Students can explain this idea from the source: ${points[0].text}`
          : "Students can explain the source in their own words.",
        points,
      };
    });
    return repairOutline(
      { title: input.titleHint || input.chunks[0]?.sourceTitle || "Lesson plan", days },
      input.dayCount,
      chunks,
    );
  }

  async generateDeck(input: DeckRequest): Promise<DeckDraft> {
    const chunks = input.chunks.map((chunk) => ({ id: chunk.id, text: chunk.text }));
    const pool = rotate(claimPool(chunks), input.dayIndex, input.dayCount);
    const slides: SlideDraft[] = [];
    const opening = input.points
      .map((point) => {
        const match = bestChunk(point, chunks);
        return match.score > 0 ? { text: point, chunkId: match.chunk.id } : null;
      })
      .filter((point): point is { text: string; chunkId: string } => point !== null)
      .slice(0, 3);
    const groups: { text: string; chunkId: string }[][] = [];
    if (opening.length > 0) groups.push(opening);
    for (let index = 0; index < pool.length && groups.length < 10; index += 2) {
      groups.push(pool.slice(index, index + 2));
    }
    groups.slice(0, 10).forEach((group, index) => {
      const bullets = group.map((claim) => claim.text).slice(0, 3);
      const title = index === 0 ? input.dayTitle : shortTitle(bullets[0] ?? input.dayTitle, input.dayTitle);
      slides.push({
        title,
        bullets,
        notes:
          index === 0
            ? `Open with the goal for the day. ${input.objectives}`
            : `Talk through each line, then ask a student to say it back: ${bullets[0] ?? ""}`,
        citations: [
          { target: "title", targetIndex: 0, chunkId: group[0]?.chunkId ?? chunks[0]!.id, claim: title },
          ...bullets.map((bullet, bulletIndex) => ({
            target: "bullet" as const,
            targetIndex: bulletIndex,
            chunkId: group[bulletIndex]?.chunkId ?? group[0]!.chunkId,
            claim: bullet,
          })),
        ],
      });
    });
    return repairDeck({ title: input.dayTitle, slides }, chunks);
  }

  async regenerateSlides(input: RegenRequest): Promise<DeckDraft> {
    const chunks = input.chunks.map((chunk) => ({ id: chunk.id, text: chunk.text }));
    const slides: SlideDraft[] = input.slides.slice(0, LIMITS.maxSlides).map((slide) => ({
      title: slide.title,
      bullets: slide.bullets,
      notes: slide.notes,
      citations: [],
    }));
    return repairDeck({ title: input.dayTitle, slides }, chunks);
  }
}

function take<T>(items: T[], dayIndex: number, dayCount: number, count: number): T[] {
  if (items.length === 0) return [];
  const start = Math.floor((dayIndex * items.length) / dayCount);
  const out: T[] = [];
  for (let index = 0; index < count; index += 1) out.push(items[(start + index) % items.length]!);
  return out;
}

function rotate<T>(items: T[], dayIndex: number, dayCount: number): T[] {
  if (items.length === 0) return [];
  const start = Math.floor(((dayIndex - 1) * items.length) / dayCount);
  return items.slice(start).concat(items.slice(0, start));
}
