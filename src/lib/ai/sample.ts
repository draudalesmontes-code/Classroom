import { isPrompt } from "./types";
import { MockEditor } from "./mock-editor";
import { requestedSlides } from "../lesson-context";
import { repairDeck, repairOutline, bestChunk } from "./repair";
import { claimPool, shortTitle } from "./text";
import type { DeckDraft, DeckRequest, LessonProvider, OutlineDraft, OutlineRequest, SlideDraft } from "./types";

export class SampleLessonProvider extends MockEditor implements LessonProvider {
  readonly mode = "sample" as const;
  readonly model = "sample-planner";

  async generateOutline(input: OutlineRequest): Promise<OutlineDraft> {
    const chunks = input.chunks.map((chunk) => ({ id: chunk.id, text: chunk.text }));
    if (input.chunks.every(isPrompt)) {
      const title = input.titleHint.slice(0, 140) || input.chunks[0]?.text || "Lesson";
      const days = Array.from({ length: input.dayCount }, (_, i) => ({
        title: input.dayCount === 1 ? title : `${title.slice(0, 125)} · Day ${i + 1}`,
        objectives: input.lessonContext?.learningGoals || `Explain ${title} using an example.`,
        points: [`What do we know about ${title}?`, "Compare two examples.", "Explain your reasoning to a partner."].map(text => ({text, chunkIds: []})),
      }));
      return { title, days };
    }
    const pool = claimPool(chunks);
    const days = Array.from({ length: input.dayCount }, (_, index) => {
      const slice = take(pool, index, input.dayCount, 4);
      const points = slice.map((claim) => ({ text: claim.text, chunkIds: [claim.chunkId] }));
      return {
        title: shortTitle(points[0]?.text ?? input.titleHint, `Day ${index + 1}`),
        objectives:
          input.lessonContext?.learningGoals ||
          (points[0]
            ? `Students can explain this idea from the source: ${points[0].text}`
            : "Students can explain the source in their own words."),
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
    if (input.chunks.every(isPrompt)) {
      const prompts = [input.objectives, ...input.points, "What questions remain?", "Summarize your learning."].filter(Boolean);
      return { title: input.dayTitle, slides: Array.from({length: requestedSlides(input.lessonContext) ?? 8}, (_, i) => ({
        title: i ? prompts[(i - 1) % prompts.length] : input.dayTitle,
        bullets: [input.dayTitle, prompts[i % prompts.length]],
        notes: input.objectives, citations: [],
      })) };
    }
    const pool = rotate(claimPool(chunks), input.dayIndex, input.dayCount);
    const slides: SlideDraft[] = [];
    const approved = input.points
      .map((point) => {
        const match = bestChunk(point, chunks);
        return match.score > 0 ? { text: point, chunkId: match.chunk.id } : null;
      })
      .filter((point): point is { text: string; chunkId: string } => point !== null);
    const count = requestedSlides(input.lessonContext);
    const density = input.lessonContext?.textDensity;
    const size = density === "light" ? 1 : density === "detailed" ? 3 : 2;
    const groups: { text: string; chunkId: string }[][] = [];
    const limit = count ?? 10;
    const perSlide = Math.max(density ? size : 3, Math.ceil(approved.length / limit));
    for (let i = 0; i < approved.length; i += perSlide) groups.push(approved.slice(i, i + perSlide));
    const remaining = pool.filter((claim) => !approved.some((point) => point.text === claim.text));
    const stride = count
      ? Math.min(size, Math.max(1, Math.floor(remaining.length / Math.max(1, limit - groups.length))))
      : size;
    for (let i = 0; i < remaining.length && groups.length < limit; i += stride) {
      groups.push(remaining.slice(i, i + stride));
    }
    groups.forEach((group, index) => {
      const bullets = group.map((claim) => claim.text).slice(0, 3);
      const title = index === 0 ? input.dayTitle : shortTitle(bullets[0] ?? input.dayTitle, input.dayTitle);
      slides.push({
        title,
        bullets,
        notes:
          index === 0
            ? `Open with the goal for the day. ${input.objectives}`
            : `Talk through each line, starting with this idea: ${bullets[0] ?? ""}`,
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
    return repairDeck({ title: input.dayTitle, slides }, chunks, count);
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
