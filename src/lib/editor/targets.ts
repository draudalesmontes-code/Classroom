import type { AnimationStep } from "./animations";
import type { EditorDeck, Selection, SlideElement } from "./types";

export type Target = {
  slideId: string;
  position: number;
  elements: SlideElement[];
  range?: { start: number; end: number };
};

function targetDetail(target: Target) {
  const parts: string[] = [];
  for (const kind of ["title", "body", "bullet", "image"]) {
    const count = target.elements.filter((e) => e.kind === kind).length;
    if (!count) continue;
    if (count === 1 && (kind === "title" || kind === "body")) parts.push(kind);
    else parts.push(count + " " + (count === 1 ? kind : kind === "body" ? "bodies" : kind + "s"));
  }
  const first = target.elements[0];
  const location = first?.kind === "bullet" ? "bullet " + first.position : first?.kind;
  return target.range ? "highlighted text in " + location : parts.join(", ");
}

export function describeTarget(target: Target) {
  const detail = targetDetail(target);
  return "slide " + (target.position + 1) + " (" + (detail || "no steps") + ")";
}

export function animationTargets(
  targets: Target[],
  animations: { slideId: string; steps: AnimationStep[] }[],
) {
  return targets.map((target) => {
    const steps = animations.find((a) => a.slideId === target.slideId)?.steps ?? [];
    const elements = target.elements.filter((e) => steps.some((step) => step.elementId === e.id));
    return { ...target, elements, range: elements.length ? target.range : undefined };
  });
}

export function animateButtonLabel(
  targets: Target[],
  animations: { slideId: string; steps: AnimationStep[] }[],
  fallback: string,
) {
  if (targets.length !== 1) return fallback;
  const [animated] = animationTargets(targets, animations);
  if (!animated.elements.length) return fallback;
  if (animated.elements.length === targets[0].elements.length && fallback === "Animate slide " + (animated.position + 1)) {
    return fallback;
  }
  return "Animate " + targetDetail(animated);
}

export function describeAnimations(
  targets: Target[],
  animations: { slideId: string; steps: AnimationStep[] }[],
) {
  return "Will edit: " + animationTargets(targets, animations).map(describeTarget).join(", ");
}

export function resolveTargets(
  deck: EditorDeck,
  selection: Selection,
  currentSlideId: string,
  action: "Regenerate" | "Animate" = "Regenerate",
) {
  const ids =
    selection.kind === "slides"
      ? selection.slideIds
      : [selection.kind === "none" ? currentSlideId : selection.slideId];
  const targets: Target[] = [];
  const skippedLocked: string[] = [];
  for (const slide of deck.slides) {
    if (!ids.includes(slide.id)) continue;
    if (slide.locked) {
      skippedLocked.push(slide.id);
      continue;
    }
    let elements = slide.elements;
    let range;
    if (selection.kind === "elements") elements = elements.filter((e) => selection.elementIds.includes(e.id));
    if (selection.kind === "text") {
      const { start, end } = selection;
      elements = elements.filter(
        (e) =>
          e.kind !== "image" &&
          e.id === selection.elementId &&
          Number.isInteger(start) &&
          Number.isInteger(end) &&
          start >= 0 &&
          end > start &&
          end <= e.text.length,
      );
      range = { start, end };
    }
    if (elements.length) targets.push({ slideId: slide.id, position: slide.position, elements, range });
  }
  const n = skippedLocked.length;
  const note = n ? n + " locked slide" + (n === 1 ? "" : "s") + " skipped" : "";
  const disabled = !targets.length;
  const count = targets[0]?.elements.length ?? 0;
  const scope =
    selection.kind === "text"
      ? "highlighted text"
      : selection.kind === "elements"
        ? count + (count === 1 ? " text box" : " text boxes")
        : targets.length === 1
          ? "slide " + (targets[0]!.position + 1)
          : targets.length + " slides";
  const label = disabled ? (n ? "Skipped (locked)" : "No selection") : action + " " + scope;
  const description =
    targets.length && selection.kind === "elements" && !targets[0].elements.some((e) => e.kind === "image")
      ? "slide " + (targets[0].position + 1) + " (" + scope + ")"
      : targets.map(describeTarget).join(", ");
  return {
    targets,
    skippedLocked,
    label,
    disabled,
    note,
    willEdit: disabled ? label : "Will edit: " + description,
  };
}
