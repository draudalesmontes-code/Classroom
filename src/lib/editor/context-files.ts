import type { SourceChunkInput, SourceKind } from "../ai/types";
import type { DocumentImage, EditorDeck, EditorSlide } from "./types";

/** One attached file or link, shown as a removable row in Context & files. */
export type ContextSource = {
  id: string;
  kind: SourceKind;
  title: string;
  url: string | null;
  filename: string | null;
};

/** Everything a regeneration reads besides the deck itself. */
export type ContextState = {
  sources: ContextSource[];
  chunks: SourceChunkInput[];
  documentImages: DocumentImage[];
  notes: string;
};

export type AddedContext = { source: ContextSource; chunks: SourceChunkInput[]; documentImages: DocumentImage[] };

export const MAX_CONTEXT_SOURCES = 8;
export const MAX_CONTEXT_NOTES = 2000;

/** Chunk ids are "<source id>-<n>", so a source owns exactly the chunks with that prefix. */
export function chunkBelongsTo(chunk: Pick<SourceChunkInput, "id">, sourceId: string): boolean {
  return chunk.id.startsWith(sourceId + "-");
}

export function sameSource(a: ContextSource, b: ContextSource): boolean {
  if (a.url && b.url) return a.url === b.url;
  if (a.filename && b.filename) return a.filename === b.filename;
  return false;
}

export function addContextSource(state: ContextState, added: AddedContext): ContextState {
  if (state.sources.some((source) => sameSource(source, added.source))) {
    throw new Error(`${added.source.filename ?? added.source.title} is already attached.`);
  }
  if (state.sources.length >= MAX_CONTEXT_SOURCES) {
    throw new Error(`Attach up to ${MAX_CONTEXT_SOURCES} files and links. Remove one first.`);
  }
  const seen = new Set(state.documentImages.map((image) => image.id));
  return {
    ...state,
    sources: [...state.sources, added.source],
    chunks: [...state.chunks, ...added.chunks],
    documentImages: [...state.documentImages, ...added.documentImages.filter((image) => !seen.has(image.id))],
  };
}

export function removeContextSource(state: ContextState, sourceId: string): ContextState {
  const source = state.sources.find((item) => item.id === sourceId);
  if (!source) return state;
  return {
    ...state,
    sources: state.sources.filter((item) => item.id !== sourceId),
    chunks: state.chunks.filter((chunk) => !chunkBelongsTo(chunk, sourceId)),
    documentImages: source.filename
      ? state.documentImages.filter((image) => image.filename !== source.filename)
      : state.documentImages,
  };
}

export function cleanNotes(notes: string): string {
  return notes.replace(/\r\n/g, "\n").trim().slice(0, MAX_CONTEXT_NOTES);
}

export function setContextNotes(state: ContextState, notes: string): ContextState {
  return { ...state, notes: cleanNotes(notes) };
}

/** What the regenerate request needs to know about the deck; images stay on the client. */
export type DeckOutline = { title: string; slides: { title: string; locked: boolean }[] };

export function deckOutline(deck: EditorDeck): DeckOutline {
  return {
    title: deck.title,
    slides: deck.slides.map((slide) => ({
      title: slide.elements.find((element) => element.kind === "title")?.text ?? "",
      locked: slide.locked,
    })),
  };
}

export type RegenerationPlan = { unlocked: number; locked: number; blocked: boolean; summary: string };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function regenerationPlan(deck: { slides: { locked: boolean }[] }): RegenerationPlan {
  const unlocked = deck.slides.filter((slide) => !slide.locked).length;
  const locked = deck.slides.length - unlocked;
  if (unlocked === 0) {
    return { unlocked, locked, blocked: true, summary: "All slides are locked—unlock at least one slide to regenerate." };
  }
  return {
    unlocked,
    locked,
    blocked: false,
    summary: `Will regenerate ${plural(unlocked, "unlocked slide")} · ${plural(locked, "locked slide")} will stay untouched`,
  };
}

export type RegeneratedSlide = Pick<EditorSlide, "elements" | "notes" | "citations" | "layout">;

/**
 * Replaces unlocked slides, in order, with fresh drafts. Locked slides keep their exact
 * content and position; images the teacher placed and the deck theme are kept.
 */
export function mergeRegenerated(deck: EditorDeck, drafts: RegeneratedSlide[]): EditorDeck {
  if (regenerationPlan(deck).blocked) throw new Error("All slides are locked—unlock at least one slide to regenerate.");
  let next = 0;
  const slides = deck.slides.map((slide) => {
    if (slide.locked) return slide;
    const draft = drafts[next++];
    if (!draft) return slide;
    const images = slide.elements.filter((element) => element.kind === "image");
    const elements = [
      ...draft.elements.filter((element) => element.kind !== "image"),
      ...images.map((element, offset) => ({ ...element, position: draft.elements.length + offset })),
    ];
    const ids = new Set(elements.map((element) => element.id));
    return {
      ...slide,
      layout: draft.layout ?? slide.layout,
      elements,
      notes: draft.notes,
      citations: draft.citations,
      animations: slide.animations.filter((step) => ids.has(step.elementId)),
    };
  });
  return { ...deck, slides };
}
