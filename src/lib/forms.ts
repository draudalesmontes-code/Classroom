import { LIMITS } from "./limits";
import { clampSlideCount } from "./lesson-context";

export type OutlineInput = {
  title: string;
  days: { title: string; objectives: string; points: string[]; slideCount?: number }[];
};

export type SlideCitationInput = {
  target: "title" | "bullet";
  targetIndex: number;
  chunkId: string;
  claim: string;
};

export type SlideInput = {
  title: string;
  bullets: string[];
  notes: string;
  citations: SlideCitationInput[];
};

export function normalizeOutline(
  input: OutlineInput,
): { ok: true; value: OutlineInput } | { ok: false; error: string } {
  if (!input || !Array.isArray(input.days)) return { ok: false, error: "The outline was empty." };
  if (input.days.length < LIMITS.minDays || input.days.length > LIMITS.maxDays) {
    return { ok: false, error: "Choose between 1 and 5 days." };
  }
  const title = cleanLine(input.title, LIMITS.maxTitle);
  const days = input.days.map((day, index) => {
    const points = (day.points ?? []).map((point) => cleanLine(point, LIMITS.maxPoint)).filter(Boolean).slice(0, LIMITS.maxPoints);
    return {
      title: cleanLine(day.title, LIMITS.maxTitle),
      objectives: cleanBlock(day.objectives, LIMITS.maxObjective),
      points,
      slideCount: clampSlideCount(day.slideCount),
      index,
    };
  });
  for (const day of days) {
    if (!day.title) return { ok: false, error: `Day ${day.index + 1} needs a title.` };
    if (day.points.length === 0) return { ok: false, error: `Day ${day.index + 1} needs at least one key point.` };
  }
  return {
    ok: true,
    value: {
      title,
      days: days.map(({ title: dayTitle, objectives, points, slideCount }) => ({ title: dayTitle, objectives, points, ...(slideCount ? { slideCount } : {}) })),
    },
  };
}

export function normalizeSlide(input: SlideInput): { ok: true; value: SlideInput } | { ok: false; error: string } {
  const title = cleanLine(input.title, LIMITS.maxTitle);
  if (!title) return { ok: false, error: "The slide needs a title." };
  const bullets = (input.bullets ?? []).map((bullet) => cleanLine(bullet, LIMITS.maxBullet)).filter(Boolean).slice(0, LIMITS.maxBullets);
  if (bullets.length === 0) return { ok: false, error: "Keep at least one bullet." };
  const notes = cleanBlock(input.notes, LIMITS.maxNotes);
  const citations = (input.citations ?? [])
    .filter((citation) => citation.target === "title" || citation.target === "bullet")
    .map((citation) => ({
      target: citation.target,
      targetIndex: citation.target === "title" ? 0 : Math.floor(Number(citation.targetIndex)),
      chunkId: String(citation.chunkId ?? ""),
      claim: cleanLine(citation.claim, LIMITS.maxClaim),
    }))
    .filter((citation) => {
      if (citation.target === "title") return citation.targetIndex === 0;
      return citation.targetIndex >= 0 && citation.targetIndex < bullets.length;
    });
  return { ok: true, value: { title, bullets, notes, citations } };
}

function cleanLine(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanBlock(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .trim()
    .slice(0, max);
}
