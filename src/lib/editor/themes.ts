import type { CSSProperties } from "react";
import type { EditorSlide, Selection, TextStyle } from "./types";

export const SLIDE_W = 13.333;
export const SLIDE_H = 7.5;

export type ChromeStyle =
  | "top-band"
  | "left-rail"
  | "framed-card"
  | "split-header"
  | "bottom-bar"
  | "corner-tab"
  | "lab-notebook"
  | "broadsheet"
  | "museum-plaque"
  | "blueprint"
  | "botanical"
  | "comic-strip"
  | "index-card"
  | "travel-poster";

export type DeckThemeSpec = {
  name: string;
  background: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accentSoft: string;
  border: string;
  onAccent: string;
  chrome: ChromeStyle;
  heading: string;
  body: string;
  pptxHeading: string;
  pptxBody: string;
};

const nunito = 'var(--font-nunito), Nunito, "Source Sans 3", Arial, sans-serif';
const inter = "var(--font-inter), Inter, Arial, sans-serif";
const lato = 'var(--font-lato), Lato, "Source Sans 3", Arial, sans-serif';
const montserrat = "var(--font-montserrat), Montserrat, Arial, sans-serif";
const poppins = "var(--font-poppins), Poppins, Arial, sans-serif";
const raleway = "var(--font-raleway), Raleway, Arial, sans-serif";
const merriweather = "var(--font-merriweather), Merriweather, Fraunces, Georgia, serif";
const playfair = 'var(--font-playfair), "Playfair Display", Georgia, serif';
const lora = "var(--font-lora), Lora, Georgia, serif";
const georgia = 'Georgia, "Times New Roman", serif';
const trebuchet = '"Trebuchet MS", Arial, sans-serif';
const verdana = "Verdana, Geneva, sans-serif";
const arial = "Arial, Helvetica, sans-serif";
const courier = '"Courier New", Courier, monospace';
const robotoMono = 'var(--font-roboto-mono), "Roboto Mono", "Courier New", monospace';

export const themes = {
  garden: {
    name: "Sunny Garden",
    background: "#FFFDF8",
    surface: "#F3F6EE",
    ink: "#232B21",
    muted: "#4A5848",
    accent: "#2E5A36",
    accentSoft: "#E2EFE4",
    border: "#C5D6C7",
    onAccent: "#FFFFFF",
    chrome: "top-band",
    heading: merriweather,
    body: nunito,
    pptxHeading: "Merriweather",
    pptxBody: "Nunito",
  },
  "warm-paper": {
    name: "Storybook Warm",
    background: "#FAF6EE",
    surface: "#F2E9DA",
    ink: "#2C221A",
    muted: "#5B493B",
    accent: "#A8441F",
    accentSoft: "#F5E2D8",
    border: "#DCC7B4",
    onAccent: "#FFFFFF",
    chrome: "framed-card",
    heading: georgia,
    body: lato,
    pptxHeading: "Georgia",
    pptxBody: "Lato",
  },
  chalkboard: {
    name: "Chalkboard",
    background: "#1B342B",
    surface: "#244338",
    ink: "#F5F7F2",
    muted: "#C8D6CE",
    accent: "#F2C94C",
    accentSoft: "#2D5244",
    border: "#466E5E",
    onAccent: "#111827",
    chrome: "framed-card",
    heading: trebuchet,
    body: nunito,
    pptxHeading: "Trebuchet MS",
    pptxBody: "Nunito",
  },
  ocean: {
    name: "Ocean Atlas",
    background: "#F2F8FB",
    surface: "#E4F1F7",
    ink: "#0F2D46",
    muted: "#355670",
    accent: "#0C6680",
    accentSoft: "#D7EDF5",
    border: "#B3D5E3",
    onAccent: "#FFFFFF",
    chrome: "left-rail",
    heading: georgia,
    body: lato,
    pptxHeading: "Georgia",
    pptxBody: "Lato",
  },
  minimal: {
    name: "Crisp Minimal",
    background: "#FFFFFF",
    surface: "#F4F5F7",
    ink: "#18181B",
    muted: "#52525B",
    accent: "#334155",
    accentSoft: "#E8EDF2",
    border: "#D4D8DF",
    onAccent: "#FFFFFF",
    chrome: "bottom-bar",
    heading: arial,
    body: arial,
    pptxHeading: "Arial",
    pptxBody: "Arial",
  },
  "high-contrast": {
    name: "High Contrast",
    background: "#0A0A0A",
    surface: "#1A1A1A",
    ink: "#FFFFFF",
    muted: "#D4D4D8",
    accent: "#FFD60A",
    accentSoft: "#26230D",
    border: "#52525B",
    onAccent: "#111827",
    chrome: "top-band",
    heading: arial,
    body: arial,
    pptxHeading: "Arial",
    pptxBody: "Arial",
  },
  notebook: {
    name: "Classic Notebook",
    background: "#FCFBF7",
    surface: "#F3F0E6",
    ink: "#1E293B",
    muted: "#475569",
    accent: "#1D4ED8",
    accentSoft: "#DBEAFE",
    border: "#CBD5E1",
    onAccent: "#FFFFFF",
    chrome: "left-rail",
    heading: georgia,
    body: verdana,
    pptxHeading: "Georgia",
    pptxBody: "Verdana",
  },
  "science-lab": {
    name: "Science Lab",
    background: "#F5F9FA",
    surface: "#E6F0F2",
    ink: "#102A33",
    muted: "#3B5862",
    accent: "#0F6E67",
    accentSoft: "#D6F5F0",
    border: "#A7D3D0",
    onAccent: "#FFFFFF",
    chrome: "split-header",
    heading: trebuchet,
    body: lato,
    pptxHeading: "Trebuchet MS",
    pptxBody: "Lato",
  },
  terracotta: {
    name: "Terracotta Studio",
    background: "#FDF8F4",
    surface: "#F6E9DF",
    ink: "#332018",
    muted: "#61453A",
    accent: "#9A3412",
    accentSoft: "#FBE3D4",
    border: "#DFC3B2",
    onAccent: "#FFFFFF",
    chrome: "corner-tab",
    heading: merriweather,
    body: nunito,
    pptxHeading: "Merriweather",
    pptxBody: "Nunito",
  },
  forest: {
    name: "Forest Fieldguide",
    background: "#F4F7F3",
    surface: "#E6EEE4",
    ink: "#1B2B1E",
    muted: "#435947",
    accent: "#2D5A27",
    accentSoft: "#DCEAD8",
    border: "#B8CEB4",
    onAccent: "#FFFFFF",
    chrome: "split-header",
    heading: georgia,
    body: nunito,
    pptxHeading: "Georgia",
    pptxBody: "Nunito",
  },
  astronomy: {
    name: "Midnight Astronomy",
    background: "#10172A",
    surface: "#1B2540",
    ink: "#F8FAFC",
    muted: "#CBD5E1",
    accent: "#7DD3FC",
    accentSoft: "#1E3454",
    border: "#33486B",
    onAccent: "#111827",
    chrome: "bottom-bar",
    heading: trebuchet,
    body: lato,
    pptxHeading: "Trebuchet MS",
    pptxBody: "Lato",
  },
  lavender: {
    name: "Lavender Seminar",
    background: "#FAF8FD",
    surface: "#EFEAF8",
    ink: "#261C38",
    muted: "#53456B",
    accent: "#6D28D9",
    accentSoft: "#E9DFFE",
    border: "#CFC1EB",
    onAccent: "#FFFFFF",
    chrome: "corner-tab",
    heading: merriweather,
    body: lato,
    pptxHeading: "Merriweather",
    pptxBody: "Lato",
  },
  coral: {
    name: "Sunset Coral",
    background: "#FFF7F5",
    surface: "#FDEAE5",
    ink: "#31181A",
    muted: "#64383C",
    accent: "#B42E22",
    accentSoft: "#FCE0DC",
    border: "#E8BDB7",
    onAccent: "#FFFFFF",
    chrome: "top-band",
    heading: poppins,
    body: nunito,
    pptxHeading: "Poppins",
    pptxBody: "Nunito",
  },
  slate: {
    name: "Slate Studio",
    background: "#161E29",
    surface: "#202B3A",
    ink: "#F1F5F9",
    muted: "#CBD5E1",
    accent: "#67E8F9",
    accentSoft: "#1D3744",
    border: "#3B4D63",
    onAccent: "#0F172A",
    chrome: "left-rail",
    heading: montserrat,
    body: inter,
    pptxHeading: "Montserrat",
    pptxBody: "Inter",
  },
  mint: {
    name: "Mint Classroom",
    background: "#F3FBF8",
    surface: "#E1F5EE",
    ink: "#102B24",
    muted: "#32584E",
    accent: "#0D6A52",
    accentSoft: "#D5F2E8",
    border: "#A5D9C7",
    onAccent: "#FFFFFF",
    chrome: "framed-card",
    heading: poppins,
    body: lato,
    pptxHeading: "Poppins",
    pptxBody: "Lato",
  },
  royal: {
    name: "Royal Ink",
    background: "#131B36",
    surface: "#1D284D",
    ink: "#F8FAFC",
    muted: "#CBD5E1",
    accent: "#FBBF24",
    accentSoft: "#2B3459",
    border: "#425180",
    onAccent: "#111827",
    chrome: "corner-tab",
    heading: playfair,
    body: inter,
    pptxHeading: "Playfair Display",
    pptxBody: "Inter",
  },
  goldenrod: {
    name: "Goldenrod Press",
    background: "#FFFDF5",
    surface: "#FBF3DC",
    ink: "#2B210E",
    muted: "#5C4924",
    accent: "#8A5300",
    accentSoft: "#F7E9C4",
    border: "#DEC68D",
    onAccent: "#FFFFFF",
    chrome: "split-header",
    heading: playfair,
    body: lora,
    pptxHeading: "Playfair Display",
    pptxBody: "Lora",
  },
  espresso: {
    name: "Espresso Editorial",
    background: "#211814",
    surface: "#2F231D",
    ink: "#FAF5F0",
    muted: "#D6C7BC",
    accent: "#F6AD55",
    accentSoft: "#3E2F26",
    border: "#5E4A3E",
    onAccent: "#1A120E",
    chrome: "bottom-bar",
    heading: merriweather,
    body: lato,
    pptxHeading: "Merriweather",
    pptxBody: "Lato",
  },
  "lab-notebook": {
    name: "Lab Notebook",
    background: "#F9FBFD",
    surface: "#ECF2F8",
    ink: "#15253B",
    muted: "#3B516E",
    accent: "#B8292F",
    accentSoft: "#FBE8E9",
    border: "#D0DDEB",
    onAccent: "#FFFFFF",
    chrome: "lab-notebook",
    heading: robotoMono,
    body: nunito,
    pptxHeading: "Roboto Mono",
    pptxBody: "Nunito",
  },
  broadsheet: {
    name: "Broadsheet Newspaper",
    background: "#F8F4EA",
    surface: "#EFE8D8",
    ink: "#1A1714",
    muted: "#4B4339",
    accent: "#8E1B1B",
    accentSoft: "#F5E3DF",
    border: "#C7BDA8",
    onAccent: "#FFFFFF",
    chrome: "broadsheet",
    heading: playfair,
    body: lora,
    pptxHeading: "Playfair Display",
    pptxBody: "Lora",
  },
  "museum-plaque": {
    name: "Museum Exhibit Plaque",
    background: "#FAF6EE",
    surface: "#EDE5D6",
    ink: "#1F1B16",
    muted: "#4F463B",
    accent: "#6B4728",
    accentSoft: "#F2E7D8",
    border: "#B8A890",
    onAccent: "#FFFFFF",
    chrome: "museum-plaque",
    heading: montserrat,
    body: lora,
    pptxHeading: "Montserrat",
    pptxBody: "Lora",
  },
  blueprint: {
    name: "Architectural Blueprint",
    background: "#0E2A4D",
    surface: "#153763",
    ink: "#F2F8FF",
    muted: "#B7D3F2",
    accent: "#67E8F9",
    accentSoft: "#163C6B",
    border: "#3B699E",
    onAccent: "#0A1E36",
    chrome: "blueprint",
    heading: robotoMono,
    body: robotoMono,
    pptxHeading: "Roboto Mono",
    pptxBody: "Roboto Mono",
  },
  botanical: {
    name: "Botanical Specimen",
    background: "#FBF7EE",
    surface: "#F1E9D6",
    ink: "#213022",
    muted: "#4A5641",
    accent: "#2A5B3C",
    accentSoft: "#E3EDE4",
    border: "#C2B59B",
    onAccent: "#FFFFFF",
    chrome: "botanical",
    heading: lora,
    body: nunito,
    pptxHeading: "Lora",
    pptxBody: "Nunito",
  },
  "comic-strip": {
    name: "Comic Panel Strip",
    background: "#FFFFFF",
    surface: "#FFF7D6",
    ink: "#111827",
    muted: "#374151",
    accent: "#C81E1E",
    accentSoft: "#E8F0FE",
    border: "#111827",
    onAccent: "#FFFFFF",
    chrome: "comic-strip",
    heading: montserrat,
    body: nunito,
    pptxHeading: "Montserrat",
    pptxBody: "Nunito",
  },
  "index-card": {
    name: "Index Card",
    background: "#FFFFFF",
    surface: "#F4ECE0",
    ink: "#1E2430",
    muted: "#4A5468",
    accent: "#B91C1C",
    accentSoft: "#EAF1FC",
    border: "#BBD0EE",
    onAccent: "#FFFFFF",
    chrome: "index-card",
    heading: courier,
    body: lora,
    pptxHeading: "Courier New",
    pptxBody: "Lora",
  },
  "travel-poster": {
    name: "Vintage Travel Poster",
    background: "#FDF6E7",
    surface: "#F5E6C8",
    ink: "#16323B",
    muted: "#3A545C",
    accent: "#A83B20",
    accentSoft: "#FBE5D8",
    border: "#D8A84E",
    onAccent: "#FFFFFF",
    chrome: "travel-poster",
    heading: raleway,
    body: montserrat,
    pptxHeading: "Raleway",
    pptxBody: "Montserrat",
  },
} as const satisfies Record<string, DeckThemeSpec>;

export type DeckThemeId = keyof typeof themes;

export const layouts = {
  "title-cover": "Title Cover",
  "section-divider": "Section Divider",
  "title-bullets": "Title & Bullets",
  "two-column": "Two Columns",
  "three-cards": "Three-Point Cards",
  "big-stat": "Big Number / Stat",
  "callout-quote": "Key Quote / Callout",
  steps: "Numbered Steps",
  "image-text": "Text + Image",
  "image-left": "Image + Text",
} as const;

export type SlideLayoutId = keyof typeof layouts;

// [cssFontStack, displayLabel, pptxAndGoogleSlidesFace]
export const fonts = {
  nunito: [nunito, "Nunito", "Nunito"],
  inter: [inter, "Inter", "Inter"],
  lato: [lato, "Lato", "Lato"],
  montserrat: [montserrat, "Montserrat", "Montserrat"],
  poppins: [poppins, "Poppins", "Poppins"],
  raleway: [raleway, "Raleway", "Raleway"],
  merriweather: [merriweather, "Merriweather", "Merriweather"],
  playfair: [playfair, "Playfair Display", "Playfair Display"],
  lora: [lora, "Lora", "Lora"],
  georgia: [georgia, "Georgia", "Georgia"],
  trebuchet: [trebuchet, "Trebuchet MS", "Trebuchet MS"],
  verdana: [verdana, "Verdana", "Verdana"],
  arial: [arial, "Arial", "Arial"],
  mono: [courier, "Courier New", "Courier New"],
  "roboto-mono": [robotoMono, "Roboto Mono", "Roboto Mono"],
} as const;

export function resolveTheme(id?: DeckThemeId): DeckThemeSpec {
  return id && Object.hasOwn(themes, id) ? themes[id] : themes.garden;
}

export function resolveLayout(slide: Pick<EditorSlide, "layout" | "image">): SlideLayoutId {
  if (slide.image) {
    return slide.layout === "image-left" ? "image-left" : "image-text";
  }
  return slide.layout && Object.hasOwn(layouts, slide.layout) ? slide.layout : "title-bullets";
}

export type ChromeShape =
  | {
      shape: "rect" | "roundRect" | "ellipse";
      x: number;
      y: number;
      w: number;
      h: number;
      fill?: string;
      line?: string;
      linePt?: number;
      radius?: number;
      opacity?: number;
      dash?: "solid" | "dash" | "dot";
    }
  | {
      shape: "line";
      x: number;
      y: number;
      w: number;
      h: number;
      line: string;
      linePt?: number;
      opacity?: number;
      dash?: "solid" | "dash" | "dot";
    };

/**
 * Native 16:9 vector shapes for each template's visual chrome.
 * Shared so both PPTX/Google Slides export and web canvas stay in lockstep.
 */
export function chromeShapes(theme: DeckThemeSpec, layout: SlideLayoutId): ChromeShape[] {
  const fullBleed = layout === "title-cover" || layout === "section-divider";
  switch (theme.chrome) {
    case "top-band":
      return [
        { shape: "rect", x: 0, y: 0, w: SLIDE_W, h: 0.24, fill: theme.accent },
        { shape: "rect", x: 0, y: 0.24, w: SLIDE_W, h: 0.05, fill: theme.border },
      ];
    case "left-rail":
      return [
        { shape: "rect", x: 0, y: 0, w: 0.3, h: SLIDE_H, fill: theme.accent },
        { shape: "rect", x: 0.3, y: 0, w: 0.08, h: SLIDE_H, fill: theme.border },
      ];
    case "framed-card":
      return [
        { shape: "rect", x: 0, y: 0, w: SLIDE_W, h: SLIDE_H, fill: theme.surface },
        {
          shape: "roundRect",
          x: 0.34,
          y: 0.3,
          w: SLIDE_W - 0.68,
          h: SLIDE_H - 0.6,
          fill: theme.background,
          line: theme.border,
          linePt: 1.25,
          radius: 0.14,
        },
        { shape: "rect", x: 0.64, y: 0.3, w: 1.5, h: 0.1, fill: theme.accent },
      ];
    case "split-header":
      if (fullBleed) {
        return [
          { shape: "rect", x: 0, y: 0, w: SLIDE_W, h: 0.18, fill: theme.accent },
          { shape: "rect", x: 0, y: SLIDE_H - 0.18, w: SLIDE_W, h: 0.18, fill: theme.surface },
        ];
      }
      return [
        { shape: "rect", x: 0, y: 0, w: SLIDE_W, h: 1.72, fill: theme.surface },
        { shape: "rect", x: 0, y: 1.72, w: SLIDE_W, h: 0.06, fill: theme.accent },
      ];
    case "bottom-bar":
      return [
        { shape: "rect", x: 0.65, y: 6.96, w: SLIDE_W - 1.3, h: 0.04, fill: theme.border },
        { shape: "rect", x: SLIDE_W - 1.25, y: 6.94, w: 0.6, h: 0.12, fill: theme.accent },
      ];
    case "corner-tab":
      return [
        { shape: "rect", x: 0.65, y: 0, w: 1.65, h: 0.24, fill: theme.accent },
        { shape: "rect", x: 0, y: SLIDE_H - 0.16, w: SLIDE_W, h: 0.16, fill: theme.surface },
      ];
    case "lab-notebook": {
      const shapes: ChromeShape[] = [];
      // Subtle graph-paper grid
      for (let x = 0.8; x < SLIDE_W; x += 0.8) {
        shapes.push({ shape: "line", x, y: 0, w: 0, h: SLIDE_H, line: "#E3ECF5", linePt: 0.6 });
      }
      for (let y = 0.75; y < SLIDE_H; y += 0.75) {
        shapes.push({ shape: "line", x: 0, y, w: SLIDE_W, h: 0, line: "#E3ECF5", linePt: 0.6 });
      }
      // Red left margin rule + experiment header rule
      shapes.push(
        { shape: "line", x: 0.68, y: 0, w: 0, h: SLIDE_H, line: theme.accent, linePt: 1.6 },
        { shape: "line", x: 0.68, y: 0.52, w: SLIDE_W - 1.1, h: 0, line: theme.border, linePt: 1.2 },
        { shape: "rect", x: SLIDE_W - 1.9, y: 0.2, w: 1.48, h: 0.18, fill: theme.accentSoft, line: theme.accent, linePt: 0.75 },
        { shape: "ellipse", x: 0.24, y: 1.65, w: 0.22, h: 0.22, fill: "#E7EEF6", line: theme.border, linePt: 0.8 },
        { shape: "ellipse", x: 0.24, y: 3.64, w: 0.22, h: 0.22, fill: "#E7EEF6", line: theme.border, linePt: 0.8 },
        { shape: "ellipse", x: 0.24, y: 5.63, w: 0.22, h: 0.22, fill: "#E7EEF6", line: theme.border, linePt: 0.8 },
      );
      return shapes;
    }
    case "broadsheet": {
      const shapes: ChromeShape[] = [
        // Dateline strip
        { shape: "rect", x: 0.45, y: 0.2, w: SLIDE_W - 0.9, h: 0.22, fill: theme.surface },
        // Thick + thin double masthead rules
        { shape: "line", x: 0.45, y: 0.48, w: SLIDE_W - 0.9, h: 0, line: theme.ink, linePt: 2.2 },
        { shape: "line", x: 0.45, y: 0.56, w: SLIDE_W - 0.9, h: 0, line: theme.ink, linePt: 0.75 },
        // Accent masthead bar
        { shape: "rect", x: 0.45, y: 0.2, w: 1.35, h: 0.22, fill: theme.accent },
        // Bottom folio rule
        { shape: "line", x: 0.45, y: 7.06, w: SLIDE_W - 0.9, h: 0, line: theme.border, linePt: 1 },
      ];
      if (!fullBleed) {
        shapes.push(
          { shape: "line", x: 0.45, y: 0.66, w: 0, h: 6.3, line: theme.border, linePt: 0.75 },
          { shape: "line", x: SLIDE_W - 0.45, y: 0.66, w: 0, h: 6.3, line: theme.border, linePt: 0.75 },
        );
      }
      return shapes;
    }
    case "museum-plaque":
      return [
        // Warm gallery-wall backdrop
        { shape: "rect", x: 0, y: 0, w: SLIDE_W, h: SLIDE_H, fill: "#DFD5C3" },
        // Centered cream exhibit plaque
        {
          shape: "rect",
          x: 0.44,
          y: 0.38,
          w: SLIDE_W - 0.88,
          h: SLIDE_H - 0.76,
          fill: theme.background,
          line: theme.border,
          linePt: 1.5,
        },
        // Inner thin double border
        {
          shape: "rect",
          x: 0.56,
          y: 0.5,
          w: SLIDE_W - 1.12,
          h: SLIDE_H - 1.0,
          line: theme.accent,
          linePt: 0.75,
        },
        // Bottom exhibit caption bar
        { shape: "rect", x: 0.57, y: 6.66, w: SLIDE_W - 1.14, h: 0.33, fill: theme.surface },
        { shape: "line", x: 0.57, y: 6.66, w: SLIDE_W - 1.14, h: 0, line: theme.border, linePt: 0.75 },
        // Corner mounting pins
        { shape: "ellipse", x: 0.66, y: 0.6, w: 0.1, h: 0.1, fill: theme.accent },
        { shape: "ellipse", x: SLIDE_W - 0.76, y: 0.6, w: 0.1, h: 0.1, fill: theme.accent },
        { shape: "ellipse", x: 0.66, y: 6.46, w: 0.1, h: 0.1, fill: theme.accent },
        { shape: "ellipse", x: SLIDE_W - 0.76, y: 6.46, w: 0.1, h: 0.1, fill: theme.accent },
      ];
    case "blueprint": {
      const shapes: ChromeShape[] = [];
      // Fine blueprint grid
      for (let x = 0.8; x < SLIDE_W; x += 0.8) {
        shapes.push({ shape: "line", x, y: 0, w: 0, h: SLIDE_H, line: "#183B68", linePt: 0.55 });
      }
      for (let y = 0.75; y < SLIDE_H; y += 0.75) {
        shapes.push({ shape: "line", x: 0, y, w: SLIDE_W, h: 0, line: "#183B68", linePt: 0.55 });
      }
      // Outer technical border
      shapes.push(
        { shape: "rect", x: 0.36, y: 0.32, w: SLIDE_W - 0.72, h: SLIDE_H - 0.64, line: theme.accent, linePt: 1.1 },
        // Bottom-right engineering title block
        { shape: "rect", x: SLIDE_W - 3.35, y: 6.58, w: 2.99, h: 0.6, fill: theme.surface, line: theme.accent, linePt: 1 },
        { shape: "line", x: SLIDE_W - 3.35, y: 6.88, w: 2.99, h: 0, line: theme.border, linePt: 0.75 },
        { shape: "line", x: SLIDE_W - 1.55, y: 6.58, w: 0, h: 0.6, line: theme.border, linePt: 0.75 },
        // Corner registration marks
        { shape: "line", x: 0.18, y: 0.32, w: 0.14, h: 0, line: theme.accent, linePt: 1 },
        { shape: "line", x: 0.36, y: 0.14, w: 0, h: 0.14, line: theme.accent, linePt: 1 },
        { shape: "line", x: SLIDE_W - 0.32, y: 0.32, w: 0.14, h: 0, line: theme.accent, linePt: 1 },
        { shape: "line", x: SLIDE_W - 0.36, y: 0.14, w: 0, h: 0.14, line: theme.accent, linePt: 1 },
        { shape: "line", x: 0.18, y: SLIDE_H - 0.32, w: 0.14, h: 0, line: theme.accent, linePt: 1 },
        { shape: "line", x: 0.36, y: SLIDE_H - 0.28, w: 0, h: 0.14, line: theme.accent, linePt: 1 },
      );
      return shapes;
    }
    case "botanical":
      return [
        // Outer & inner specimen plate frame
        { shape: "rect", x: 0.34, y: 0.3, w: SLIDE_W - 0.68, h: SLIDE_H - 0.6, line: theme.border, linePt: 1.25 },
        { shape: "rect", x: 0.44, y: 0.4, w: SLIDE_W - 0.88, h: SLIDE_H - 0.8, line: theme.accent, linePt: 0.75 },
        // Top-right catalog-number tag
        {
          shape: "roundRect",
          x: SLIDE_W - 1.9,
          y: 0.22,
          w: 1.32,
          h: 0.3,
          fill: theme.accentSoft,
          line: theme.accent,
          linePt: 0.8,
          radius: 0.08,
        },
        // Bottom-right pinned herbarium specimen label card
        {
          shape: "rect",
          x: SLIDE_W - 3.15,
          y: 6.46,
          w: 2.58,
          h: 0.56,
          fill: theme.surface,
          line: theme.border,
          linePt: 1,
        },
        { shape: "line", x: SLIDE_W - 2.95, y: 6.74, w: 2.18, h: 0, line: theme.border, linePt: 0.75 },
        { shape: "ellipse", x: SLIDE_W - 1.91, y: 6.39, w: 0.12, h: 0.12, fill: theme.accent },
      ];
    case "comic-strip": {
      const shapes: ChromeShape[] = [
        // Top yellow comic caption banner
        { shape: "rect", x: 0.34, y: 0.3, w: SLIDE_W - 0.68, h: 0.32, fill: "#FACC15", line: theme.border, linePt: 2 },
        // Bold black outer panel frame
        { shape: "rect", x: 0.34, y: 0.62, w: SLIDE_W - 0.68, h: 6.56, line: theme.border, linePt: 2.4 },
        // Bottom panel divider + primary accent blocks
        { shape: "rect", x: 0.34, y: 6.9, w: 2.4, h: 0.28, fill: "#1D4ED8", line: theme.border, linePt: 1.8 },
        { shape: "rect", x: 2.74, y: 6.9, w: 1.6, h: 0.28, fill: theme.accent, line: theme.border, linePt: 1.8 },
        { shape: "line", x: 4.34, y: 6.9, w: SLIDE_W - 4.68, h: 0, line: theme.border, linePt: 1.8 },
      ];
      // Subtle corner halftone dots (top-right and bottom-right)
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4 - r; c++) {
          shapes.push({
            shape: "ellipse",
            x: SLIDE_W - 0.62 - c * 0.18,
            y: 0.78 + r * 0.18,
            w: 0.08,
            h: 0.08,
            fill: "#FDE047",
          });
          shapes.push({
            shape: "ellipse",
            x: SLIDE_W - 0.62 - c * 0.18,
            y: 6.66 - r * 0.18,
            w: 0.08,
            h: 0.08,
            fill: "#DBEAFE",
          });
        }
      }
      return shapes;
    }
    case "index-card": {
      const shapes: ChromeShape[] = [
        // Warm desk backdrop
        { shape: "rect", x: 0, y: 0, w: SLIDE_W, h: SLIDE_H, fill: "#E7DBC8" },
        // White index card
        {
          shape: "roundRect",
          x: 0.42,
          y: 0.36,
          w: SLIDE_W - 0.84,
          h: SLIDE_H - 0.72,
          fill: theme.background,
          line: "#CBBBA3",
          linePt: 1.25,
          radius: 0.08,
        },
        // Red top rule
        { shape: "line", x: 0.43, y: 1.16, w: SLIDE_W - 0.86, h: 0, line: "#DC2626", linePt: 1.6 },
      ];
      // Blue horizontal ruled lines
      for (let y = 1.78; y <= 6.8; y += 0.62) {
        shapes.push({ shape: "line", x: 0.43, y, w: SLIDE_W - 0.86, h: 0, line: "#D6E5FA", linePt: 0.8 });
      }
      // Top punched hole circle
      shapes.push({
        shape: "ellipse",
        x: SLIDE_W / 2 - 0.17,
        y: 0.5,
        w: 0.34,
        h: 0.34,
        fill: "#E7DBC8",
        line: "#BFA98E",
        linePt: 1.1,
      });
      return shapes;
    }
    case "travel-poster":
      return [
        // Terracotta top accent strip
        { shape: "rect", x: 0, y: 0, w: SLIDE_W, h: 0.24, fill: theme.accent },
        // Large retro sun circle in top-right corner
        { shape: "ellipse", x: SLIDE_W - 1.72, y: 0.42, w: 1.32, h: 1.32, fill: "#F2C15A" },
        { shape: "ellipse", x: SLIDE_W - 1.48, y: 0.66, w: 0.84, h: 0.84, fill: "#E59F3E" },
        // Layered retro poster color blocks at bottom
        { shape: "rect", x: 0, y: 6.34, w: SLIDE_W, h: 0.26, fill: "#E5A93C" },
        { shape: "rect", x: 0, y: 6.6, w: SLIDE_W, h: 0.9, fill: "#164E63" },
        // Crisp poster accent rule
        { shape: "line", x: 0.65, y: 6.18, w: SLIDE_W - 1.3, h: 0, line: theme.accent, linePt: 1.5 },
      ];
  }
}

export function themeStyle(id: DeckThemeId = "garden"): CSSProperties {
  const t = resolveTheme(id);
  return {
    background: t.background,
    color: t.ink,
    fontFamily: t.body,
    "--heading": t.heading,
    "--body-font": t.body,
    "--slide-bg": t.background,
    "--slide-surface": t.surface,
    "--slide-ink": t.ink,
    "--slide-muted": t.muted,
    "--slide-accent": t.accent,
    "--slide-accent-soft": t.accentSoft,
    "--slide-border": t.border,
    "--slide-on-accent": t.onAccent,
  } as CSSProperties;
}

export const FONT_SIZE_PRESETS = [12, 14, 16, 18, 20, 24, 28, 32, 36, 44, 54, 64] as const;

export const TEXT_COLOR_SWATCHES = [
  { label: "Charcoal", hex: "#18181B" },
  { label: "Slate", hex: "#334155" },
  { label: "Crimson", hex: "#B91C1C" },
  { label: "Rust", hex: "#C2410C" },
  { label: "Amber", hex: "#B45309" },
  { label: "Forest", hex: "#15803D" },
  { label: "Teal", hex: "#0F766E" },
  { label: "Navy", hex: "#1D4ED8" },
  { label: "Indigo", hex: "#4338CA" },
  { label: "Plum", hex: "#7E22CE" },
  { label: "White", hex: "#FFFFFF" },
] as const;

export const HIGHLIGHT_SWATCHES = [
  { label: "Yellow", hex: "#FFE681" },
  { label: "Mint", hex: "#BBF7D0" },
  { label: "Sky", hex: "#BAE6FD" },
  { label: "Peach", hex: "#FED7AA" },
  { label: "Lavender", hex: "#E9D5FF" },
  { label: "Pink", hex: "#FBCFE8" },
] as const;

/** Resolve numeric font size in pt for display/export (handles legacy >72 percentage values). */
export function resolveFontSizePt(fontSize: number | undefined, defaultPt: number): number {
  if (fontSize == null) return defaultPt;
  if (fontSize > 72) return Math.round(defaultPt * (Math.min(160, fontSize) / 100));
  return Math.round(Math.min(72, Math.max(8, fontSize)));
}

export function textStyle(style: TextStyle = {}): CSSProperties {
  const decoration = [style.underline ? "underline" : "", style.strikethrough ? "line-through" : ""]
    .filter(Boolean)
    .join(" ");
  const hl = style.highlightColor || (style.highlight ? "#FFE681" : undefined);
  let fontSize: string | undefined;
  if (style.fontSize != null) {
    if (style.fontSize > 72) {
      fontSize = Math.min(160, style.fontSize) + "%";
    } else {
      const pt = Math.min(72, Math.max(8, style.fontSize));
      fontSize = (pt / 9.6).toFixed(3) + "cqw";
    }
  }
  return {
    fontFamily: style.fontFamily && fonts[style.fontFamily]?.[0],
    fontSize,
    fontWeight: style.bold == null ? undefined : style.bold ? 900 : 400,
    fontStyle: style.italic ? "italic" : undefined,
    textDecoration: decoration || undefined,
    textAlign: style.align,
    ...(hl ? { background: hl, color: style.color || "#18181B" } : style.color ? { color: style.color } : {}),
  };
}

export function formatTargets(slide: EditorSlide, selection: Selection) {
  return slide.elements.filter((e) => {
    if (e.kind === "image") return false;
    if (selection.kind === "elements") return selection.slideId === slide.id && selection.elementIds.includes(e.id);
    if (selection.kind === "text") return selection.slideId === slide.id && selection.elementId === e.id;
    return true;
  });
}

export function formatElements(slide: EditorSlide, selection: Selection, patch: TextStyle) {
  const targets = formatTargets(slide, selection);
  return slide.elements.map((e) => (targets.includes(e) ? { ...e, style: { ...e.style, ...patch } } : e));
}
