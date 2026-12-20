import { LIMITS } from "../limits";
import { claimPool, shortTitle, words } from "./text";
import type { CitationDraft, DeckDraft, OutlineDraft, SlideDraft } from "./types";

export type ChunkRef = { id: string; text: string };

const FILLER_TITLES = [
  "From the reading",
  "A closer look",
  "Read this part",
  "A line to teach",
  "Stay with this idea",
  "Look at the wording",
  "Another piece of the source",
  "Keep this in view",
];

export function repairOutline(draft: OutlineDraft, dayCount: number, chunks: ChunkRef[]): OutlineDraft {
  if (chunks.length === 0) throw new Error("There is no source text to plan from.");
  const pool = claimPool(chunks);
  const incoming = (draft.days ?? []).slice(0, dayCount);
  while (incoming.length < dayCount) {
    const claim = pool[incoming.length % Math.max(pool.length, 1)];
    incoming.push({
      title: shortTitle(claim?.text ?? "Lesson", `Day ${incoming.length + 1}`),
      objectives: "",
      points: [],
    });
  }
  const used = new Set<string>();
  const days = incoming.map((day, index) => {
    const points = (day.points ?? [])
      .map((point) => ({
        text: clip(point.text, LIMITS.maxPoint),
        chunkIds: (point.chunkIds ?? []).filter((id) => chunks.some((chunk) => chunk.id === id)),
      }))
      .filter((point) => point.text.length > 0)
      .slice(0, LIMITS.maxPoints);
    for (const point of points) {
      if (point.chunkIds.length === 0 || overlapScore(point.text, chunkById(chunks, point.chunkIds[0]!)?.text ?? "") === 0) {
        const match = bestChunk(point.text, chunks);
        point.chunkIds = match.score > 0 ? [match.chunk.id] : [nextChunk(chunks, used).id];
      }
      if (overlapScore(point.text, chunkById(chunks, point.chunkIds[0]!)?.text ?? "") === 0) {
        const replacement = nextClaim(pool, used);
        point.text = clip(replacement.text, LIMITS.maxPoint);
        point.chunkIds = [replacement.chunkId];
      }
      used.add(point.text);
    }
    while (points.length < 3) {
      const claim = nextClaim(pool, used);
      points.push({ text: clip(claim.text, LIMITS.maxPoint), chunkIds: [claim.chunkId] });
      used.add(claim.text);
    }
    const title = clip(day.title, LIMITS.maxTitle) || shortTitle(points[0]?.text ?? "", `Day ${index + 1}`);
    const objectives = clip(day.objectives, LIMITS.maxObjective) || `Students can explain ${points[0]?.text ?? "the source"} in their own words.`;
    return { title, objectives, points: points.slice(0, LIMITS.maxPoints) };
  });
  const title = clip(draft.title, LIMITS.maxTitle) || days[0]?.title || "Lesson plan";
  return { title, days };
}

export function repairDeck(deck: DeckDraft, chunks: ChunkRef[], count?: number): DeckDraft {
  const minimum = count ?? LIMITS.minSlides;
  const maximum = count ?? LIMITS.maxSlides;
  if (chunks.length === 0) throw new Error("There is no source text to cite.");
  const pool = claimPool(chunks);
  const slides: SlideDraft[] = [];
  for (const raw of deck.slides ?? []) {
    const built = citeSlide(raw, chunks);
    if (built) slides.push(built);
    if (slides.length === maximum) break;
  }
  let filler = 0;
  while (slides.length < minimum) {
    const claim = pool[filler % Math.max(pool.length, 1)];
    if (!claim) break;
    const title = FILLER_TITLES[filler % FILLER_TITLES.length] ?? "From the reading";
    const bullet = clip(claim.text, LIMITS.maxBullet);
    slides.push({
      title,
      bullets: [bullet],
      notes: `Explain this line from the reading: ${bullet}`,
      citations: [
        { target: "title", targetIndex: 0, chunkId: claim.chunkId, claim: title },
        { target: "bullet", targetIndex: 0, chunkId: claim.chunkId, claim: bullet },
      ],
    });
    filler += 1;
    if (filler > pool.length + minimum) break;
  }
  if (slides.length < minimum) throw new Error("The source is too short to build a deck.");
  return {
    title: clip(deck.title, LIMITS.maxTitle) || slides[0]?.title || "Lesson",
    slides: slides.slice(0, maximum),
  };
}

export function bestChunk(text: string, chunks: ChunkRef[]): { chunk: ChunkRef; score: number } {
  let winner = chunks[0]!;
  let best = -1;
  for (const chunk of chunks) {
    const score = overlapScore(text, chunk.text);
    if (score > best) {
      best = score;
      winner = chunk;
    }
  }
  return { chunk: winner, score: Math.max(best, 0) };
}

function citeSlide(raw: SlideDraft, chunks: ChunkRef[]): SlideDraft | null {
  const title = clip(raw.title, LIMITS.maxTitle);
  const bullets = (raw.bullets ?? []).map((bullet) => clip(bullet, LIMITS.maxBullet)).filter(Boolean).slice(0, 5);
  if (!title || bullets.length === 0) return null;
  const citations: CitationDraft[] = [];
  const titleCitation = matchCitation(raw.citations ?? [], "title", 0, title, chunks);
  if (!titleCitation) return null;
  citations.push(titleCitation);
  const kept: string[] = [];
  for (let index = 0; index < bullets.length; index += 1) {
    const bullet = bullets[index]!;
    const citation = matchCitation(raw.citations ?? [], "bullet", index, bullet, chunks);
    if (!citation) continue;
    citations.push({ ...citation, targetIndex: kept.length, claim: bullet });
    kept.push(bullet);
  }
  if (kept.length === 0) return null;
  return {
    title,
    bullets: kept,
    notes: clip(raw.notes, 1500),
    citations,
  };
}

function matchCitation(
  citations: CitationDraft[],
  target: "title" | "bullet",
  index: number,
  claim: string,
  chunks: ChunkRef[],
): CitationDraft | null {
  const given = citations.find((citation) => citation.target === target && citation.targetIndex === index);
  if (given && chunks.some((chunk) => chunk.id === given.chunkId)) {
    const chunk = chunkById(chunks, given.chunkId);
    if (chunk && (overlapScore(claim, chunk.text) > 0 || target === "title")) {
      return { target, targetIndex: index, chunkId: given.chunkId, claim: clip(claim, LIMITS.maxClaim) };
    }
  }
  const match = bestChunk(claim, chunks);
  if (target === "bullet" && match.score === 0) return null;
  return { target, targetIndex: index, chunkId: match.chunk.id, claim: clip(claim, LIMITS.maxClaim) };
}

function overlapScore(claim: string, chunk: string): number {
  const hay = chunk.toLowerCase();
  let score = 0;
  for (const word of words(claim)) {
    if (hay.includes(word)) score += 1;
  }
  return score;
}

function chunkById(chunks: ChunkRef[], id: string): ChunkRef | undefined {
  return chunks.find((chunk) => chunk.id === id);
}

function nextChunk(chunks: ChunkRef[], used: Set<string>): ChunkRef {
  return chunks[used.size % chunks.length] ?? chunks[0]!;
}

function nextClaim(pool: { text: string; chunkId: string }[], used: Set<string>): { text: string; chunkId: string } {
  const fresh = pool.find((claim) => !used.has(claim.text));
  if (fresh) return fresh;
  const claim = pool[used.size % Math.max(pool.length, 1)];
  return claim ?? { text: "Use the source to explain today's idea.", chunkId: pool[0]?.chunkId ?? "" };
}

function clip(value: string | undefined, max: number): string {
  return (value ?? "").replace(/\u0000/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

