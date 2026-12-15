import { resolveTargets, type Target } from "../editor/targets";
import type { EditorDeck, Selection } from "../editor/types";
import { UserError } from "../errors";
import { lessonContextToPrompt, type LessonContext } from "../lesson-context";

// Construct from the teacher's loaded deck, never from client-provided target text.
const resolved = Symbol("resolved");
export type EditorRequest = {
  [resolved]: true;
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
  return {
    [resolved]: true,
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
