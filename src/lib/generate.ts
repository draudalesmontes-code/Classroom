import "server-only";

import { aiStatus, getLessonProvider } from "./ai";
import { isPrompt, type DeckDraft } from "./ai/types";
import {
  claimDay,
  claimOutline,
  failDay,
  finishDay,
  getDeck,
  getPlan,
  insertDeck,
  listChunks,
  listOutline,
  loadLessonContext,
  logUsage,
  noteStage,
  saveOutline,
  setPlanError,
  storeGeneratedOutline,
  usageSince,
} from "./data";
import { UserError } from "./errors";
import type { OutlineInput } from "./forms";
import { normalizeOutline } from "./forms";
import { clampSlideCount, deckSlideTarget, requestedSlides } from "./lesson-context";
import { LIMITS } from "./limits";
import { citationLabel, composeSpeakerNotes } from "./notes";

export async function startOutline(teacherId: string, planId: string, retry: boolean): Promise<{ pending: boolean }> {
  const claim = await claimOutline(teacherId, planId, retry);
  if (claim.state === "missing") throw new UserError("That plan was not found.");
  if (claim.state === "ready") return { pending: false };
  if (claim.state === "pending") return { pending: true };
  if (claim.state === "blocked") throw new UserError(claim.error);
  await noteStage(teacherId, planId, "outline", "running");
  try {
    const plan = await getPlan(teacherId, planId);
    if (!plan) throw new UserError("That plan was not found.");
    const chunks = await listChunks(teacherId, planId);
    if (chunks.length === 0) throw new UserError("This plan has no source text.");
    await assertBudget(teacherId);
    const provider = getLessonProvider((event) => logUsage(teacherId, planId, event));
    const outline = await provider.generateOutline({
      dayCount: plan.dayCount,
      lessonContext: await loadLessonContext(teacherId, planId),
      titleHint: plan.title,
      chunks,
    });
    await storeGeneratedOutline(teacherId, planId, outline);
    await noteStage(teacherId, planId, "outline", "done");
    return { pending: false };
  } catch (error) {
    const message = error instanceof UserError ? error.message : "The outline didn't draft. Try again.";
    await noteStage(teacherId, planId, "outline", "error");
    await setPlanError(teacherId, planId, message, "outlining");
    throw error instanceof UserError ? error : new UserError(message);
  }
}

export async function approveOutline(teacherId: string, planId: string, input: OutlineInput): Promise<void> {
  const plan = await getPlan(teacherId, planId);
  if (!plan) throw new UserError("That plan was not found.");
  const normalized = normalizeOutline(input);
  if (!normalized.ok) throw new UserError(normalized.error);
  await saveOutline(teacherId, planId, normalized.value, true);
}

export async function persistOutline(teacherId: string, planId: string, input: OutlineInput): Promise<void> {
  const plan = await getPlan(teacherId, planId);
  if (!plan) throw new UserError("That plan was not found.");
  const normalized = normalizeOutline(input);
  if (!normalized.ok) throw new UserError(normalized.error);
  await saveOutline(teacherId, planId, normalized.value, false);
}

export async function writeDay(
  teacherId: string,
  planId: string,
  dayIndex: number,
  retry: boolean,
  slideCount?: number,
): Promise<{ pending: boolean }> {
  const plan = await getPlan(teacherId, planId);
  if (!plan) throw new UserError("That plan was not found.");
  if (!Number.isInteger(dayIndex) || dayIndex < 1 || dayIndex > plan.dayCount) {
    throw new UserError("That day isn't part of this plan.");
  }
  const claim = await claimDay(teacherId, planId, dayIndex, retry);
  if (claim.state === "ready") {
    await finishDay(teacherId, planId, dayIndex);
    return { pending: false };
  }
  if (claim.state === "pending") return { pending: true };
  if (claim.state === "blocked") throw new UserError(claim.error);
  try {
    const [chunks, outline] = await Promise.all([listChunks(teacherId, planId), listOutline(teacherId, planId)]);
    const day = outline.find((item) => item.dayIndex === dayIndex);
    if (!day) throw new UserError("Approve the outline before writing decks.");
    if (chunks.length === 0) throw new UserError("This plan has no source text.");
    await assertBudget(teacherId);
    const provider = getLessonProvider((event) => logUsage(teacherId, planId, event));
    const lessonContext = await loadLessonContext(teacherId, planId);
    const deck = await provider.generateDeck({
      planTitle: plan.title || day.title,
      dayIndex,
      dayCount: plan.dayCount,
      lessonContext,
      dayTitle: day.title,
      objectives: day.objectives,
      points: day.points.map((point) => point.text),
      otherDayTitles: outline.filter((item) => item.dayIndex !== dayIndex).map((item) => item.title),
      slideCount: clampSlideCount(slideCount),
      chunks,
    });
    const slides = citedSlides(deck, chunks.filter(c => !isPrompt(c)), Math.min(provider.mode === "codex-local" ? 3 : LIMITS.minSlides, deckSlideTarget({ slideCount: clampSlideCount(slideCount), lessonContext }) ?? LIMITS.minSlides));
    const inserted = await insertDeck(teacherId, planId, dayIndex, deck.title || day.title, slides);
    if (!inserted) {
      const existing = await getDeck(teacherId, planId, dayIndex);
      if (!existing || existing.slides.length === 0) {
        throw new UserError("That day is still being written. Try again in a moment.");
      }
      await finishDay(teacherId, planId, dayIndex);
      return { pending: false };
    }
    await finishDay(teacherId, planId, dayIndex);
    return { pending: false };
  } catch (error) {
    const message = error instanceof UserError ? error.message : "That day's deck didn't write. Try again.";
    await failDay(teacherId, planId, dayIndex, message);
    throw error instanceof UserError ? error : new UserError(message);
  }
}

export async function assertBudget(teacherId: string): Promise<void> {
  if (aiStatus().mode !== "openai") return;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const usage = await usageSince(teacherId, since);
  if (usage.calls >= LIMITS.maxAiCallsPerDay || usage.cost >= LIMITS.maxAiUsdPerDay) {
    throw new UserError("Today's AI limit is reached. The usage page shows the totals for the last 24 hours.");
  }
}

function citedSlides(
  deck: DeckDraft,
  chunks: { id: string; sourceTitle: string; sourceKind: string; url: string | null; filename: string | null; pageNumber: number | null; chunkIndex: number }[],
  minimum: number = LIMITS.minSlides,
) {
  const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  if (deck.slides.length < minimum) throw new UserError("The deck came back too short. Try again.");
  return deck.slides.map((slide) => {
    if (!chunks.length) return { ...slide, citations: [] };
    const citations = slide.citations.filter((citation) => byId.has(citation.chunkId));
    for (let index = 0; index < slide.bullets.length; index += 1) {
      if (!citations.some((citation) => citation.target === "bullet" && citation.targetIndex === index)) {
        throw new UserError("A slide couldn't be tied to your sources. Try again.");
      }
    }
    if (!citations.some((citation) => citation.target === "title")) {
      throw new UserError("A slide couldn't be tied to your sources. Try again.");
    }
    const lines = citations.map((citation) => {
      const chunk = byId.get(citation.chunkId);
      if (!chunk) return null;
      return `${citation.claim} — ${citationLabel(
        { title: chunk.sourceTitle, kind: chunk.sourceKind, url: chunk.url, filename: chunk.filename },
        { pageNumber: chunk.pageNumber, chunkIndex: chunk.chunkIndex },
      )}`;
    }).filter((line): line is string => Boolean(line));
    return {
      title: slide.title,
      bullets: slide.bullets,
      notes: composeSpeakerNotes(slide.notes, lines),
      citations,
    };
  });
}
