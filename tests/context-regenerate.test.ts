import assert from "node:assert/strict";
import test from "node:test";
import type { SourceChunkInput } from "../src/lib/ai/types";
import {
  addContextSource,
  cleanNotes,
  deckOutline,
  mergeRegenerated,
  regenerationPlan,
  removeContextSource,
  setContextNotes,
  MAX_CONTEXT_SOURCES,
  type ContextState,
} from "../src/lib/editor/context-files";
import { textElements, type EditorDeck, type EditorSlide } from "../src/lib/editor/types";
import { regenerateUnlocked } from "../src/lib/regenerate-deck";

function slide(id: string, position: number, locked: boolean, title = id): EditorSlide {
  return {
    id,
    position,
    locked,
    elements: textElements(title, ["old point"]),
    notes: "old notes",
    citations: [],
    animations: [{ elementId: "b0", effect: "fade", start: "click", direction: null, durationMs: 500 } as EditorSlide["animations"][number]],
  };
}

const deck: EditorDeck = {
  id: "d",
  title: "Cells",
  theme: "garden" as EditorDeck["theme"],
  slides: [slide("a", 0, false), slide("b", 1, true, "Kept"), slide("c", 2, false), slide("d", 3, true, "Also kept")],
};

const fresh = (title: string) => ({ elements: textElements(title, ["new point"]), notes: "new notes", citations: [] });

test("regeneration plan summarizes unlocked and locked slides", () => {
  const plan = regenerationPlan(deck);
  assert.equal(plan.unlocked, 2);
  assert.equal(plan.locked, 2);
  assert.equal(plan.blocked, false);
  assert.equal(plan.summary, "Will regenerate 2 unlocked slides · 2 locked slides will stay untouched");
});

test("merge replaces only unlocked slides and keeps locked ones in place", () => {
  const merged = mergeRegenerated(deck, [fresh("New A"), fresh("New C")]);
  assert.deepEqual(merged.slides.map((s) => s.id), ["a", "b", "c", "d"]);
  assert.equal(merged.slides[0].elements[0].text, "New A");
  assert.equal(merged.slides[2].elements[0].text, "New C");
  assert.equal(merged.slides[1], deck.slides[1]);
  assert.equal(merged.slides[3], deck.slides[3]);
  assert.equal(merged.theme, deck.theme);
  assert.equal(merged.slides[0].position, 0);
  assert.equal(merged.slides[0].notes, "new notes");
});

test("merge keeps teacher images and leaves extra unlocked slides when drafts run short", () => {
  const withImage: EditorDeck = {
    ...deck,
    slides: [
      { ...deck.slides[0], elements: [...deck.slides[0].elements, { id: "img", kind: "image", text: "", position: 9 } as EditorSlide["elements"][number]] },
      ...deck.slides.slice(1),
    ],
  };
  const merged = mergeRegenerated(withImage, [fresh("Only one")]);
  assert.ok(merged.slides[0].elements.some((e) => e.id === "img"));
  assert.equal(merged.slides[2], withImage.slides[2]);
});

test("regeneration is blocked when every slide is locked", async () => {
  const locked = { ...deck, slides: deck.slides.map((s) => ({ ...s, locked: true })) };
  const plan = regenerationPlan(locked);
  assert.equal(plan.blocked, true);
  assert.equal(plan.summary, "All slides are locked—unlock at least one slide to regenerate.");
  assert.throws(() => mergeRegenerated(locked, [fresh("x")]), /All slides are locked/);
  let called = false;
  await assert.rejects(
    regenerateUnlocked({ async generateDeck() { called = true; return { title: "", slides: [] }; } }, {
      outline: deckOutline(locked), notes: "", chunks: [], lessonContext: null, dayIndex: 1, dayCount: 1,
    }),
    /All slides are locked/,
  );
  assert.equal(called, false);
});

test("regenerateUnlocked asks for the unlocked count with the new notes", async () => {
  let request: Parameters<Parameters<typeof regenerateUnlocked>[0]["generateDeck"]>[0] | undefined;
  const slides = await regenerateUnlocked(
    {
      async generateDeck(input) {
        request = input;
        return { title: "t", slides: Array.from({ length: 6 }, (_, i) => ({ title: "S" + i, bullets: ["x"], notes: "", citations: [] })) };
      },
    },
    { outline: deckOutline(deck), notes: "  Focus on mitochondria  ", chunks: [], lessonContext: null, dayIndex: 1, dayCount: 1 },
  );
  assert.equal(slides.length, 2);
  assert.equal(request?.lessonContext?.priorKnowledge, "Focus on mitochondria");
  assert.match(request?.objectives ?? "", /Kept/);
});

const chunk = (id: string, filename: string): SourceChunkInput => ({
  id, text: "t", pageNumber: 1, chunkIndex: 0, sourceTitle: filename, sourceKind: "pdf", url: null, filename,
});

test("context files add and remove cleanly with their chunks and document images", () => {
  const empty: ContextState = { sources: [], chunks: [], documentImages: [], notes: "" };
  const image = { id: "i1", url: "data:", filename: "unit.pdf", pageNumber: 1, width: 1, height: 1, sourceLine: "From unit.pdf, page 1", alt: "" };
  const one = addContextSource(empty, {
    source: { id: "src-1", kind: "pdf", title: "unit", url: null, filename: "unit.pdf" },
    chunks: [chunk("src-1-0", "unit.pdf"), chunk("src-1-1", "unit.pdf")],
    documentImages: [image],
  });
  const two = addContextSource(one, {
    source: { id: "src-10", kind: "text", title: "notes", url: null, filename: "notes.txt" },
    chunks: [chunk("src-10-0", "notes.txt")],
    documentImages: [],
  });
  assert.equal(two.sources.length, 2);
  assert.throws(() => addContextSource(two, { source: { id: "x", kind: "pdf", title: "unit", url: null, filename: "unit.pdf" }, chunks: [], documentImages: [] }), /already attached/);
  const removed = removeContextSource(two, "src-1");
  assert.deepEqual(removed.sources.map((s) => s.id), ["src-10"]);
  assert.deepEqual(removed.chunks.map((c) => c.id), ["src-10-0"]);
  assert.equal(removed.documentImages.length, 0);
  assert.equal(removeContextSource(removed, "missing"), removed);
  let full = empty;
  for (let i = 0; i < MAX_CONTEXT_SOURCES; i += 1) {
    full = addContextSource(full, { source: { id: "s" + i, kind: "url", title: "L" + i, url: "https://e.com/" + i, filename: null }, chunks: [], documentImages: [] });
  }
  assert.throws(() => addContextSource(full, { source: { id: "z", kind: "url", title: "z", url: "https://z.com", filename: null }, chunks: [], documentImages: [] }), /Remove one first/);
});

test("context notes are trimmed and capped", () => {
  const state = setContextNotes({ sources: [], chunks: [], documentImages: [], notes: "" }, "  more examples\r\n please ");
  assert.equal(state.notes, "more examples\n please");
  assert.equal(cleanNotes("x".repeat(5000)).length, 2000);
});
