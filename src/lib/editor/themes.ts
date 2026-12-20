import type { CSSProperties } from "react";
import type { EditorSlide, Selection, TextStyle } from "./types";

const sans = '"Source Sans 3", system-ui, sans-serif';
const serif = 'Fraunces, Georgia, serif';
export const themes = {
  garden: { name: "Sunny Garden", background: "#FFFDF8", ink: "#2B2A22", accent: "#3F6244", heading: serif, body: sans },
  "warm-paper": { name: "Warm Paper", background: "#FAF6EE", ink: "#2C221A", accent: "#B4532A", heading: "Georgia, Fraunces, serif", body: sans },
  chalkboard: { name: "Chalkboard", background: "#1C352D", ink: "#F5F7F2", accent: "#F2C94C", heading: "Trebuchet MS, system-ui, sans-serif", body: sans },
  ocean: { name: "Ocean Breeze", background: "#F2F8FB", ink: "#0F2D46", accent: "#0E7490", heading: "Georgia, serif", body: sans },
  minimal: { name: "Minimal Studio", background: "#FFFFFF", ink: "#18181B", accent: "#374151", heading: "system-ui, sans-serif", body: "system-ui, sans-serif" },
  "high-contrast": { name: "High Contrast", background: "#0A0A0A", ink: "#FFFFFF", accent: "#FFD60A", heading: "Arial, sans-serif", body: "Arial, sans-serif" },
};
export type DeckThemeId = keyof typeof themes;
export const layouts = {
  "title-cover": "Title Cover", "section-divider": "Section Divider", "title-bullets": "Title & Bullets",
  "two-column": "Two Columns", "callout-quote": "Big Callout", "image-text": "Image + Text",
};
export type SlideLayoutId = keyof typeof layouts;
export const fonts = {
  nunito: ['Nunito, "Source Sans 3", system-ui, sans-serif', "Nunito"],
  georgia: ['Georgia, "Times New Roman", serif', "Georgia Serif"],
  inter: ["Inter, system-ui, -apple-system, sans-serif", "Inter Sans"],
  merriweather: ["Merriweather, Fraunces, Georgia, serif", "Merriweather"],
  mono: ["ui-monospace, SFMono-Regular, Menlo, monospace", "Monospace"],
};

export function themeStyle(id: DeckThemeId = "garden") {
  const t = Object.hasOwn(themes, id) ? themes[id] : themes.garden;
  return { background: t.background, color: t.ink, fontFamily: t.body,
    "--heading": t.heading, "--slide-accent": t.accent, "--slide-ink": t.ink };
}

export function textStyle(style: TextStyle = {}): CSSProperties {
  return {
    fontFamily: style.fontFamily && fonts[style.fontFamily]?.[0],
    fontSize: Math.min(160, Math.max(70, style.fontSize ?? 100)) + "%",
    fontWeight: style.bold == null ? undefined : style.bold ? 900 : 400,
    fontStyle: style.italic ? "italic" : undefined,
    textDecoration: style.underline ? "underline" : undefined,
    ...(style.highlight && { background: "#FFE681", color: "#18181B" }),
  };
}

export function formatTargets(slide: EditorSlide, selection: Selection) {
  return slide.elements.filter(e => {
    if (e.kind === "image") return false;
    if (selection.kind === "elements") return selection.slideId === slide.id && selection.elementIds.includes(e.id);
    if (selection.kind === "text") return selection.slideId === slide.id && selection.elementId === e.id;
    return true;
  });
}

export function formatElements(slide: EditorSlide, selection: Selection, patch: TextStyle) {
  const targets = formatTargets(slide, selection);
  return slide.elements.map(e => targets.includes(e) ? { ...e, style: { ...e.style, ...patch } } : e);
}
