import { UserError } from "../errors";
import { textElements, type EditorDeck, type EditorSlide } from "./types";

export function deckSources(deck: EditorDeck) {
  return [...new Map(deck.slides.flatMap((s) => s.citations.map((c) => [c.chunkId, c] as const))).values()];
}

export function citedContent(
  title: string,
  bullets: { text: string; sourceIndex: number }[],
  sources: EditorSlide["citations"],
  sourceIds: string[],
) {
  const citations = bullets.map(({ text, sourceIndex }, targetIndex) => {
    const source = sources[sourceIndex];
    if (!source || !sourceIds.includes(source.chunkId))
      throw new UserError("Couldn’t match each bullet to a deck source. Try again with a cited slide.");
    return {
      ...source,
      claim: text.replace(/\[\d+\]/g, "").trim(),
      target: "bullet" as const,
      targetIndex,
    };
  });
  const lines = citations.map((c) => c.claim + " [" + (sourceIds.indexOf(c.chunkId) + 1) + "]");
  return { elements: textElements(title, lines), citations };
}
