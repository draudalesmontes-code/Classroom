import { UserError } from "../errors";
import { describeTarget, type Target } from "./targets";
import type { EditorDeck, EditorSlide } from "./types";
import { push, type History } from "./history";

export type Proposal =
  | { kind: "add_slide"; afterPosition: number; slide: EditorSlide }
  | { kind: "edit"; targets: Target[] };

export function proposalText(p: Proposal) {
  return p.kind === "add_slide"
    ? "Will add: new slide after slide " + (p.afterPosition + 1)
    : "Will edit: " + p.targets.map(describeTarget).join(", ");
}

// Edit targets carry replacement text (only the replacement fragment for a range).
export function applyProposal(state: History<EditorDeck>, p: Proposal) {
  const deck = state.present;
  if (p.kind === "add_slide") {
    const slides = [...deck.slides];
    if (!slides[p.afterPosition] || slides.some((s) => s.id === p.slide.id))
      throw new UserError("Refresh the slide preview.");
    slides.splice(p.afterPosition + 1, 0, p.slide);
    return push(state, { ...deck, slides: slides.map((slide, position) => ({ ...slide, position })) });
  }
  const slides = deck.slides.map((slide) => {
    const target = p.targets.find((t) => t.slideId === slide.id);
    if (!target) return slide;
    if (slide.locked) throw new UserError("Skipped (locked)");
    const elements = slide.elements.map((e) => {
      const change = target.elements.find((item) => item.id === e.id);
      if (!change || e.kind === "image") return e;
      const r = target.range;
      const text = r ? e.text.slice(0, r.start) + change.text + e.text.slice(r.end) : change.text;
      return { ...e, text };
    });
    return { ...slide, elements };
  });
  return push(state, { ...deck, slides });
}
