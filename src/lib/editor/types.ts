import type { CitationRecord } from "../data";
import type { AnimationStep } from "./animations";

export type SlideElement = {
  id: string;
  kind: "title" | "body" | "bullet" | "image";
  text: string;
  position: number;
  bbox?: { x: number; y: number; width: number; height: number };
};
export type ImagePick = {
  url: string;
  alt: string;
  description: string;
  sourceKind: "openverse" | "wikimedia" | "ai";
  sourceLine: string;
  license: string | null;
  creator: string | null;
  landingUrl: string | null;
};
// Positions are zero-based, matching slides.position.
export type EditorSlide = {
  id: string;
  position: number;
  locked: boolean;
  marked?: boolean;
  elements: SlideElement[];
  notes: string;
  image?: ImagePick;
  citations: CitationRecord[];
  animations: AnimationStep[];
};
export type EditorDeck = { id: string; title: string; slides: EditorSlide[] };
export type Selection =
  | { kind: "none" }
  | { kind: "slides"; slideIds: string[] }
  | { kind: "elements"; slideId: string; elementIds: string[] }
  | { kind: "text"; slideId: string; elementId: string; start: number; end: number };

export function textElements(title: string, bullets: string[]): SlideElement[] {
  return [
    { id: "title", kind: "title", text: title, position: 0 },
    ...(bullets.length
      ? bullets.map((text, i) => ({
          id: "b" + i,
          kind: "bullet" as const,
          text,
          position: i + 1,
        }))
      : [{ id: "body", kind: "body" as const, text: "", position: 1 }]),
  ];
}
