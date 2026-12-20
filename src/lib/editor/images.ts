import type { DocumentImage, EditorSlide, ImagePick } from "./types";

export function suggestImageDescription(slide: EditorSlide) {
  const phrases = slide.elements
    .filter((e) => e.kind !== "image")
    .map((e) => {
      const text = e.text
        .replace(/\[\d+\]/g, "")
        .replace(/\s+([.,!?;:])/g, "$1")
        .trim()
        .replace(/[.,;:]+$/, "");
      if (e.kind === "title") return text;
      return text
        .split(/\s+/)
        .filter((word) => !/^(a|an|the|of|to|in|and|on|is|are|form|called|absorbs|surrounds)$/i.test(word))
        .slice(0, 4)
        .join(" ");
    })
    .filter(Boolean);
  return (
    phrases
      .join(", ")
      .slice(0, 140)
      .replace(/[,\s]+$/, "") || "A clear classroom diagram"
  );
}

export function imageAction(slide: EditorSlide) {
  const number = slide.position + 1;
  return slide.image
    ? { title: "Replace image", line: "Will edit: slide " + number + " (1 image)" }
    : { title: "Add image", line: "Will add: 1 image to slide " + number };
}

export function imageSourceLine(pick: Pick<ImagePick, "sourceKind" | "creator" | "license">) {
  if (pick.sourceKind === "ai") return "AI-generated illustration";
  if (pick.sourceKind === "upload") return pick.creator?.trim() || "Uploaded by teacher";
  if (pick.sourceKind === "document") return pick.creator?.trim() || "From lesson document";
  return [
    pick.creator?.trim(),
    pick.license?.trim(),
    pick.sourceKind === "openverse" ? "Openverse" : "Wikimedia Commons",
  ]
    .filter(Boolean)
    .join(", ");
}

export function orderPicks(picks: ImagePick[]) {
  const priority: Record<ImagePick["sourceKind"], number> = {
    openverse: 0,
    wikimedia: 1,
    ai: 2,
    document: 3,
    upload: 4,
  };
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

export const DEFAULT_UPLOAD_SOURCE = "Uploaded by teacher";

export function cleanFilenameAlt(filename: string): string {
  const base = filename
    .split(/[/\\]/)
    .pop()
    ?.replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (base || "Uploaded image").slice(0, 200);
}

export function defaultDocumentSourceLine(filename: string, pageNumber: number | null): string {
  const clean = filename.split(/[/\\]/).pop()?.trim() || "lesson document";
  return pageNumber ? `From ${clean}, page ${pageNumber}` : `From ${clean}`;
}

export function uploadedImage(url: string, alt: string, sourceLine: string): ImagePick {
  const cleanAlt = alt.trim().slice(0, 300) || "Uploaded image";
  const cleanSource = sourceLine.trim().slice(0, 300) || DEFAULT_UPLOAD_SOURCE;
  return {
    url,
    description: cleanAlt,
    alt: cleanAlt,
    sourceKind: "upload",
    creator: null,
    landingUrl: null,
    license: null,
    sourceLine: cleanSource,
  };
}

export function documentImagePick(doc: DocumentImage, sourceLine?: string, alt?: string): ImagePick {
  const cleanAlt = (alt ?? doc.alt).trim().slice(0, 300) || doc.alt || "Image from lesson document";
  const cleanSource =
    (sourceLine ?? doc.sourceLine).trim().slice(0, 300) ||
    defaultDocumentSourceLine(doc.filename, doc.pageNumber);
  return {
    url: doc.url,
    description: cleanAlt,
    alt: cleanAlt,
    sourceKind: "document",
    creator: doc.filename,
    landingUrl: null,
    license: null,
    sourceLine: cleanSource,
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
