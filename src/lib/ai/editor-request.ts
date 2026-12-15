import type { CitationRecord } from "../data";
import { deckSources } from "../editor/citations";
import { resolveTargets, type Target } from "../editor/targets";
import type { EditorDeck, Selection } from "../editor/types";
import { UserError } from "../errors";
import { lessonContextToPrompt, type LessonContext } from "../lesson-context";

// Construct from the teacher's loaded deck, never from client-provided target text.
// Keep citation metadata out of serialized rewrite, animation and image prompts.
const evidence = Symbol("evidence");
export type EditorRequest = {
  [evidence]: {
    sourceIds: string[];
    references: { slideId: string; citation: CitationRecord }[];
  };
  lesson_context: string;
  targets: Target[];
  instruction: string;
};

export function editorRequest(
  deck: EditorDeck,
  selection: Selection,
  currentSlideId: string,
  context: LessonContext | null,
  instruction: string,
): EditorRequest {
  const { targets, disabled, label } = resolveTargets(deck, selection, currentSlideId);
  if (disabled) throw new UserError(label);
  const references = deck.slides
    .filter((s) => !s.locked)
    .flatMap((s) => s.citations.map((citation) => ({ slideId: s.id, citation })));
  return {
    [evidence]: {
      references,
      sourceIds: deckSources(deck).map((c) => c.chunkId),
    },
    instruction,
    lesson_context: lessonContextToPrompt(context && { ...context, sourceFiles: [] }),
    targets: targets.map((t) => ({
      ...t,
      elements: t.elements.map(({ id, kind, position, text }) => ({
        id,
        kind,
        position,
        text: kind === "image" ? "" : t.range ? text.slice(t.range.start, t.range.end) : text,
      })),
    })),
  };
}

export function slideEvidence(input: EditorRequest) {
  const { references, sourceIds } = input[evidence];
  return { references, sourceIds, sources: references.map((r) => r.citation) };
}
