import type { CitationRecord } from "../data";
import type { AnimationStep } from "./animations";

import type { DeckThemeId, SlideLayoutId, fonts } from "./themes";

export type FontFamilyId = keyof typeof fonts;
export type TextAlign = "left" | "center" | "right";
export type ListType = "bullet" | "number" | "none";
export type TextStyle = {
  fontFamily?: FontFamilyId;
  /** Numeric font size in pt (8..72). Values > 72 are legacy percentages (70..160) kept for backward compatibility. */
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  color?: string;
  highlight?: boolean;
  highlightColor?: string;
  align?: TextAlign;
  listType?: ListType;
  callout?: boolean;
};

export type SlideElement = {
  style?: TextStyle;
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
  sourceKind: "openverse" | "wikimedia" | "ai" | "upload" | "document";
  sourceLine: string;
  license: string | null;
  creator: string | null;
  landingUrl: string | null;
};
export type DocumentImage = {
  id: string;
  url: string;
  filename: string;
  pageNumber: number | null;
  width: number;
  height: number;
  sourceLine: string;
  alt: string;
};
// Positions are zero-based, matching slides.position.
export type EditorSlide = {
  layout?: SlideLayoutId;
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
export type EditorDeck = { theme?: DeckThemeId; id: string; title: string; slides: EditorSlide[] };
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

export type { DeckThemeId };
