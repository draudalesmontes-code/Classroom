import type { EditorSlide, ImagePick } from "./types";

export function suggestImageDescription(slide: EditorSlide) {
  return (
    slide.elements
      .filter((e) => e.kind !== "image")
      .map((e) => e.text.trim())
      .filter(Boolean)
      .join(". ")
      .replace(/\[\d+\]/g, "")
      .trim()
      .slice(0, 240) || "A clear classroom diagram"
  );
}

export function imageSourceLine(pick: Pick<ImagePick, "sourceKind" | "creator" | "license">) {
  if (pick.sourceKind === "ai") return "AI-generated illustration";
  return [
    pick.creator?.trim(),
    pick.license?.trim(),
    pick.sourceKind === "openverse" ? "Openverse" : "Wikimedia Commons",
  ]
    .filter(Boolean)
    .join(", ");
}

export function orderPicks(picks: ImagePick[]) {
  const priority = { openverse: 0, wikimedia: 1, ai: 2 };
  const sorted = [...picks].sort((a, b) => priority[a.sourceKind] - priority[b.sourceKind]);
  return sorted.filter((p, i) => sorted.findIndex((q) => q.url === p.url) === i).slice(0, 4);
}

export const MONTHLY_IMAGES = 40;
export function imageAllowance(used: number) {
  const left = Math.max(0, MONTHLY_IMAGES - Math.max(0, used));
  return { left, label: left + (left === 1 ? " AI image" : " AI images") + " left this month" };
}

export function illustration(description: string, url: string): ImagePick {
  return {
    url,
    description,
    alt: description,
    sourceKind: "ai",
    creator: null,
    landingUrl: null,
    license: null,
    sourceLine: "AI-generated illustration",
  };
}

// Replacements retain their element id so animation steps still point to the picture.
export function withImage(slide: EditorSlide, image?: ImagePick): EditorSlide {
  const elements = slide.elements.filter((e) => e.kind !== "image");
  const old = slide.elements.find((e) => e.kind === "image");
  if (image) elements.push({ id: old?.id ?? "image", kind: "image", text: image.alt, position: elements.length });
  const animations = image ? slide.animations : slide.animations.filter((a) => a.elementId !== old?.id);
  return { ...slide, elements, animations, image };
}
