Canvas "Homeroom home screen: three warm design directions" (https://cursor.com/canvas/store-02abf431-7579-41c9-b6cd-2c203b009649/8e2dc411-2dfd-4902-ba94-97e63d69ebda):

import { Page, Section, Text, Segmented, Table, Fragment, useState, useGrokTheme, type CSSProperties, type ChangeEvent, type ReactNode } from "grok/canvas";

type Dir = "A" | "B" | "C";
type Visit = "first" | "returning";
type Mode = "one" | "week";

type Theme = {
  dir: Dir;
  bg: string; bgImage: string; surface: string; surfaceAlt: string; ink: string; muted: string;
  line: string; primary: string; primaryInk: string; primaryShadow: string;
  accent: string; accentSoft: string; side: string;
  display: string; hand: string; body: string;
  radius: number; cardShadow: string; boxShadow: string;
};

const PAPER_NOISE = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.45  0 0 0 0 0.36  0 0 0 0 0.22  0 0 0 0.10 0'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>\")";

const THEMES: Record<Dir, Theme> = {
  A: {
    dir: "A",
    bg: "#F6EEDC", bgImage: PAPER_NOISE, surface: "#FFFDF6", surfaceAlt: "#F3E9D2", ink: "#3A2E22", muted: "#6B5A45",
    line: "#D9C9A8", primary: "#B5462A", primaryInk: "#FFF9F0", primaryShadow: "0 4px 0 #8C331D, 0 8px 16px rgba(120,60,30,0.18)",
    accent: "#2F5E8A", accentSoft: "#E3EDF6", side: "#F1E6CF",
    display: "'Caveat', 'Segoe Print', 'Bradley Hand', cursive", hand: "'Caveat', 'Segoe Print', cursive",
    body: "'Nunito', 'Segoe UI', system-ui, sans-serif",
    radius: 6, cardShadow: "0 2px 3px rgba(90,60,30,0.10), 0 10px 22px rgba(90,60,30,0.12)", boxShadow: "0 3px 0 #E2D3B2, 0 14px 30px rgba(90,60,30,0.14)",
  },
  B: {
    dir: "B",
    bg: "#FFF4DC", bgImage: "radial-gradient(circle at 8% 0%, #FFE3A3 0%, rgba(255,227,163,0) 38%), radial-gradient(circle at 100% 10%, #FFD2C2 0%, rgba(255,210,194,0) 34%)",
    surface: "#FFFFFF", surfaceAlt: "#FFF1CF", ink: "#2E2419", muted: "#66523C",
    line: "#F0DDB8", primary: "#C8431F", primaryInk: "#FFFFFF", primaryShadow: "0 5px 0 #9A3014, 0 12px 22px rgba(200,67,31,0.25)",
    accent: "#0E6E63", accentSoft: "#D8F1EC", side: "#FFC94A",
    display: "'Nunito', 'Segoe UI Rounded', system-ui, sans-serif", hand: "'Nunito', system-ui, sans-serif",
    body: "'Nunito', 'Segoe UI', system-ui, sans-serif",
    radius: 22, cardShadow: "0 6px 0 rgba(120,80,20,0.08), 0 14px 28px rgba(140,90,20,0.14)", boxShadow: "0 8px 0 #F2D89C, 0 20px 40px rgba(140,90,20,0.16)",
  },
  C: {
    dir: "C",
    bg: "#F4EFE6", bgImage: "none", surface: "#FBF8F2", surfaceAlt: "#EDE6D8", ink: "#26201A", muted: "#665B4E",
    line: "#DDD3C2", primary: "#1F4A38", primaryInk: "#FBF8F2", primaryShadow: "0 10px 24px rgba(31,74,56,0.22)",
    accent: "#1F4A38", accentSoft: "#E2EBE4", side: "#EFE9DD",
    display: "'Instrument Serif', 'Iowan Old Style', Georgia, serif", hand: "'Instrument Serif', Georgia, serif",
    body: "'Karla', 'Segoe UI', system-ui, sans-serif",
    radius: 4, cardShadow: "0 1px 2px rgba(60,45,25,0.06), 0 16px 36px rgba(60,45,25,0.10)", boxShadow: "0 2px 4px rgba(60,45,25,0.05), 0 24px 50px rgba(60,45,25,0.10)",
  },
};

const DIRECTIONS: { id: Dir; tab: string; tradeoff: string; best: string }[] = [
  {
    id: "A", tab: "1 · Paper & pencil",
    tradeoff: "Feels handmade and familiar, like a teacher's own planner, which lowers the fear of new software. The craft details (tape, doodles, handwriting) need restraint so they never compete with reading the slides, and the handwriting font is kept to headings only.",
    best: "Teachers who love planners, sticky notes and printed handouts.",
  },
  {
    id: "B", tab: "2 · Sunny classroom",
    tradeoff: "The boldest and most welcoming: big greeting, chunky buttons and simple line icons for each section make everything obvious at a glance. So much color can feel childish to some teachers, and slide thumbnails have to stay the most colorful thing on the cards.",
    best: "Teachers who feel uneasy with new software, like a first test with your mom.",
  },
  {
    id: "C", tab: "3 · Editorial calm",
    tradeoff: "Quiet, grown-up and confident, with generous whitespace and magazine-style deck cards that make the slides themselves the hero. It is less playful and gives fewer visual cues, so the build box has to stay unmistakably the place to start.",
    best: "Teachers who want a polished, professional tool that feels considered.",
  },
];

type SectionDef = { id: string; name: string; tape: string; block: string; icon: string };
type LessonCtx = { topic: string; level: string; lang: string; density: string; goals: string; sources: string; minutes: number | null; onlyMine: boolean; days: number | null };
const EMPTY_CTX: LessonCtx = { topic: "", level: "", lang: "", density: "", goals: "", sources: "", minutes: null, onlyMine: false, days: null };
const SECTIONS: SectionDef[] = [
  { id: "bio", name: "Biology 3rd period", tape: "rgba(150, 205, 170, 0.78)", block: "#1F8A7A", icon: "leaf" },
  { id: "cells", name: "Unit 2: Cells", tape: "rgba(250, 190, 140, 0.82)", block: "#E0643A", icon: "cell" },
  { id: "es", name: "Spanish 2º ESO", tape: "rgba(170, 190, 230, 0.82)", block: "#3C6FB0", icon: "chat" },
];

type Art = "leaf" | "cell" | "water" | "book" | "sun" | "atom";
type Item = { id: string; kind: "week" | "deck"; title: string; section: string; meta: string; days?: number; nextDay?: number; art: Art; kicker: string };
const ITEMS: Item[] = [
  { id: "photo", kind: "week", title: "Photosynthesis week", section: "bio", meta: "5 linked decks · edited today", days: 5, nextDay: 3, art: "leaf", kicker: "Week plan · Biology" },
  { id: "osmosis", kind: "deck", title: "Osmosis and diffusion", section: "cells", meta: "11 slides · edited yesterday", art: "cell", kicker: "Single deck · Cells" },
  { id: "water", kind: "week", title: "The water cycle", section: "bio", meta: "3 linked decks · edited Fri", days: 3, art: "water", kicker: "Week plan · Biology" },
  { id: "verbos", kind: "deck", title: "Verbos irregulares en pretérito", section: "es", meta: "14 slides · edited Thu", art: "book", kicker: "Single deck · Spanish" },
  { id: "membrane", kind: "deck", title: "Cell membrane transport", section: "cells", meta: "9 slides · edited Dec 8", art: "atom", kicker: "Single deck · Cells" },
  { id: "sun", kind: "deck", title: "Ecosystems and food chains", section: "bio", meta: "12 slides · edited Dec 4", art: "sun", kicker: "Single deck · Biology" },
];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const SECTION_NAME: Record<string, string> = { none: "No section yet", bio: "Biology 3rd period", cells: "Unit 2: Cells", es: "Spanish 2º ESO" };

const FONT_CSS = "@import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500;600;700&family=Instrument+Serif:ital@0;1&family=Karla:wght@400;500;600;700&family=Nunito:wght@400;600;700;800;900&display=swap');" +
  ".hm button:focus-visible, .hm input:focus-visible, .hm select:focus-visible, .hm a:focus-visible { outline: 3px solid #2F5E8A; outline-offset: 2px; }" +
  ".hm input::placeholder { color: #7A6850; opacity: 1; }" +
  ".hmC input::placeholder { color: #6E6254; }" + ".hmS input::placeholder { color: var(--sn-muted); opacity: 1; }" + "@container (max-width: 760px) { .hm-shell { grid-template-columns: 1fr !important; } .hm-shell > div:first-child { border-right: none !important; } } .hm { container-type: inline-size; }";

function Icon({ name, size = 20, color = "currentColor", sw = 2 }: { name: string; size?: number; color?: string; sw?: number }) {
  const c = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: color, strokeWidth: sw, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "clip": return <svg {...c}><path d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L10.2 17.7a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" /></svg>;
    case "chevron": return <svg {...c}><path d="m6 9 6 6 6-6" /></svg>;
    case "folder": return <svg {...c}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>;
    case "plus": return <svg {...c}><path d="M12 5v14M5 12h14" /></svg>;
    case "check": return <svg {...c}><path d="m5 12 4 4 10-10" /></svg>;
    case "spark": return <svg {...c}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>;
    case "arrow": return <svg {...c}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
    case "play": return <svg {...c}><path d="M7 5v14l11-7z" /></svg>;
    case "pencil": return <svg {...c}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>;
    case "leaf": return <svg {...c}><path d="M5 19c0-8 5-14 14-14 0 9-5 14-14 14z" /><path d="M5 19c3-4 6-7 10-9" /></svg>;
    case "cell": return <svg {...c}><circle cx="12" cy="12" r="8.5" /><circle cx="12.5" cy="11.5" r="3" /><circle cx="8" cy="9" r="1" /><circle cx="15.5" cy="15.5" r="1" /></svg>;
    case "chat": return <svg {...c}><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 4z" /><path d="M8 9h8M8 12h5" /></svg>;
    case "home": return <svg {...c}><path d="M4 11 12 4l8 7" /><path d="M6 9.5V20h12V9.5" /><path d="M10 20v-6h4v6" /></svg>;
    case "help": return <svg {...c}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7" /><path d="M12 17h.01" /></svg>;
    case "book": return <svg {...c}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" /><path d="M8 7.5h8" /></svg>;
    case "wave": return <svg {...c}><path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11" /><path d="M11 10.5V5a1.5 1.5 0 0 1 3 0v5.5" /><path d="M14 10.5V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5.2-3l-1.6-2.8a1.5 1.5 0 0 1 2.5-1.6L8 14" /><path d="M18.5 3.5c1 .6 1.6 1.5 1.7 2.6M20.5 2c1.2.9 1.9 2.2 2 3.7" /></svg>;
    case "back": return <svg {...c}><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>;
    default: return null;
  }
}


/* ---------- Sunny classroom palettes (CSS variables) ---------- */

type PaletteId = "current" | "ocean" | "garden" | "berry" | "chalk";
type Thumb = { bg: string; a: string; b: string; c: string; title: string };
type Palette = { id: PaletteId; name: string; desc: string; swatches: [string, string, string]; vars: Record<string, string>; thumbs: Record<Art, Thumb> };

const SUNNY_VARS_THEME: Theme = {
  ...THEMES.B,
  bg: "var(--sn-bg)", bgImage: "var(--sn-bgimage)", surface: "var(--sn-surface)", surfaceAlt: "var(--sn-soft)",
  ink: "var(--sn-ink)", muted: "var(--sn-muted)", line: "var(--sn-border)",
  primary: "var(--sn-primary)", primaryInk: "var(--sn-primaryink)", primaryShadow: "var(--sn-primaryshadow)",
  accent: "var(--sn-accent)", accentSoft: "var(--sn-accentsoft)", side: "var(--sn-side)",
  cardShadow: "var(--sn-cardshadow)", boxShadow: "var(--sn-boxshadow)",
};

const THUMBS_CURRENT: Record<Art, Thumb> = {
  leaf: { bg: "#DDF0D8", a: "#2E7D4F", b: "#7DBE8B", c: "#F6C453", title: "#1F5A38" },
  cell: { bg: "#E4E9FB", a: "#4A5FC1", b: "#A3AFF0", c: "#F29E8E", title: "#33428F" },
  water: { bg: "#D9F0FA", a: "#1C7EA8", b: "#86C8E3", c: "#FFD166", title: "#155E80" },
  book: { bg: "#FBE6D6", a: "#B5532A", b: "#E9A582", c: "#F2C14E", title: "#8A3C1C" },
  sun: { bg: "#FFF1C9", a: "#D9901A", b: "#F2CF73", c: "#3E8E5A", title: "#8A5A08" },
  atom: { bg: "#EFE4FA", a: "#7048B6", b: "#BFA6E6", c: "#F2A65A", title: "#53328C" },
};

const PALETTES: Palette[] = [
  {
    id: "current", name: "Current", desc: "yellow, coral, teal", swatches: ["#FFC94A", "#C8431F", "#0E6E63"],
    vars: {
      "--sn-bg": "#FFF4DC",
      "--sn-bgimage": "radial-gradient(circle at 8% 0%, #FFE3A3 0%, rgba(255,227,163,0) 38%), radial-gradient(circle at 100% 10%, #FFD2C2 0%, rgba(255,210,194,0) 34%)",
      "--sn-surface": "#FFFFFF", "--sn-soft": "#FFF1CF", "--sn-ink": "#2E2419", "--sn-muted": "#66523C",
      "--sn-bgink": "#2E2419", "--sn-bgmuted": "#66523C",
      "--sn-primary": "#C8431F", "--sn-primaryink": "#FFFFFF", "--sn-primarydeep": "#9A3014",
      "--sn-primaryshadow": "0 5px 0 #9A3014, 0 12px 22px rgba(200,67,31,0.25)",
      "--sn-accent": "#0E6E63", "--sn-accentink": "#0B5A51", "--sn-accentsoft": "#D8F1EC", "--sn-accentshadow": "#A9D8CF", "--sn-accentdeep": "#B7E0D8",
      "--sn-side": "#FFC94A", "--sn-sideink": "#3A2606", "--sn-sidemuted": "#5A3E08", "--sn-sideactive": "#FFFFFF", "--sn-sideshadow": "rgba(160,110,10,0.25)",
      "--sn-sideicon": "#FFFFFF", "--sn-sidecount": "rgba(255,255,255,0.7)", "--sn-sidedash": "#8A6410", "--sn-sidenew": "rgba(255,255,255,0.35)", "--sn-sidedeco": "rgba(255,255,255,0.28)",
      "--sn-icon1": "#BFE9DF", "--sn-icon2": "#FFD2C2", "--sn-icon3": "#CFE0F7",
      "--sn-segbg": "#FFE9B8", "--sn-segon": "#FFC02E", "--sn-segonink": "#3A2606", "--sn-segshadow": "#E0A010",
      "--sn-border": "#F0D9A8", "--sn-input": "#FFFBF1", "--sn-attach": "#FFE08A", "--sn-attachshadow": "#E8C25A",
      "--sn-step1": "#FFC02E", "--sn-step2": "#FF9A76", "--sn-step3": "#7ED0C3", "--sn-stepink": "#2E2419",
      "--sn-cardshadow": "0 6px 0 rgba(120,80,20,0.08), 0 14px 28px rgba(140,90,20,0.14)",
      "--sn-boxshadow": "0 8px 0 #F2D89C, 0 20px 40px rgba(140,90,20,0.16)",
    },
    thumbs: THUMBS_CURRENT,
  },
  {
    id: "ocean", name: "Ocean", desc: "navy, sky blue, sand", swatches: ["#163A5F", "#8CC8EC", "#E9D8B4"],
    vars: {
      "--sn-bg": "#F8F0DF",
      "--sn-bgimage": "radial-gradient(circle at 8% 0%, #E9D8B4 0%, rgba(233,216,180,0) 40%), radial-gradient(circle at 100% 10%, #CFE8F7 0%, rgba(207,232,247,0) 36%)",
      "--sn-surface": "#FFFFFF", "--sn-soft": "#F1E7D2", "--sn-ink": "#14283D", "--sn-muted": "#4E5D6C",
      "--sn-bgink": "#14283D", "--sn-bgmuted": "#4E5D6C",
      "--sn-primary": "#163A5F", "--sn-primaryink": "#FFFFFF", "--sn-primarydeep": "#0C2540",
      "--sn-primaryshadow": "0 5px 0 #0C2540, 0 12px 22px rgba(22,58,95,0.25)",
      "--sn-accent": "#1B5E86", "--sn-accentink": "#154C6E", "--sn-accentsoft": "#D9EEF9", "--sn-accentshadow": "#A9D3EA", "--sn-accentdeep": "#B9DDF0",
      "--sn-side": "#163A5F", "--sn-sideink": "#F4F8FC", "--sn-sidemuted": "#C9D9EA", "--sn-sideactive": "rgba(255,255,255,0.16)", "--sn-sideshadow": "rgba(0,0,0,0.25)",
      "--sn-sideicon": "#FFFFFF", "--sn-sidecount": "rgba(255,255,255,0.22)", "--sn-sidedash": "#9DB8D3", "--sn-sidenew": "rgba(255,255,255,0.08)", "--sn-sidedeco": "rgba(255,255,255,0.08)",
      "--sn-icon1": "#BFE0F5", "--sn-icon2": "#E9D8B4", "--sn-icon3": "#D6E4F2",
      "--sn-segbg": "#E4EEF6", "--sn-segon": "#8CC8EC", "--sn-segonink": "#0C2540", "--sn-segshadow": "#5FA6D1",
      "--sn-border": "#D9C9A6", "--sn-input": "#FFFCF5", "--sn-attach": "#CFE8F7", "--sn-attachshadow": "#9CC9E3",
      "--sn-step1": "#8CC8EC", "--sn-step2": "#E9D8B4", "--sn-step3": "#B9DDF0", "--sn-stepink": "#0C2540",
      "--sn-cardshadow": "0 6px 0 rgba(22,58,95,0.08), 0 14px 28px rgba(22,58,95,0.14)",
      "--sn-boxshadow": "0 8px 0 #E3D3B0, 0 20px 40px rgba(22,58,95,0.14)",
    },
    thumbs: {
      leaf: { bg: "#DCEAF4", a: "#1F5F8B", b: "#7FB3D5", c: "#E9D8B4", title: "#163A5F" },
      cell: { bg: "#E3EDF7", a: "#234E7A", b: "#9DBFE0", c: "#E2C58F", title: "#163A5F" },
      water: { bg: "#D6EEF9", a: "#17638F", b: "#86C5E6", c: "#E9D8B4", title: "#12496B" },
      book: { bg: "#F3E9D3", a: "#1E4A73", b: "#C9B48A", c: "#8CC8EC", title: "#163A5F" },
      sun: { bg: "#F6EBD3", a: "#C9A45C", b: "#E2CD9F", c: "#2C6E9B", title: "#6E5420" },
      atom: { bg: "#E6EAF5", a: "#2E4A7D", b: "#A6B6DA", c: "#E2C58F", title: "#233A66" },
    },
  },
  {
    id: "garden", name: "Garden", desc: "sage green, terracotta, cream", swatches: ["#B7C9A8", "#B5532F", "#FBF4E4"],
    vars: {
      "--sn-bg": "#FBF4E4",
      "--sn-bgimage": "radial-gradient(circle at 8% 0%, #DCE6D0 0%, rgba(220,230,208,0) 40%), radial-gradient(circle at 100% 10%, #F3DCCB 0%, rgba(243,220,203,0) 36%)",
      "--sn-surface": "#FFFDF8", "--sn-soft": "#EEF2E6", "--sn-ink": "#2B2A22", "--sn-muted": "#5C5A4C",
      "--sn-bgink": "#2B2A22", "--sn-bgmuted": "#5C5A4C",
      "--sn-primary": "#A8462A", "--sn-primaryink": "#FFFFFF", "--sn-primarydeep": "#7E321C",
      "--sn-primaryshadow": "0 5px 0 #7E321C, 0 12px 22px rgba(168,70,42,0.25)",
      "--sn-accent": "#3F6244", "--sn-accentink": "#345439", "--sn-accentsoft": "#E1EAD8", "--sn-accentshadow": "#BDD0B0", "--sn-accentdeep": "#C9D8BC",
      "--sn-side": "#B7C9A8", "--sn-sideink": "#1F3322", "--sn-sidemuted": "#33492F", "--sn-sideactive": "#FFFDF8", "--sn-sideshadow": "rgba(40,70,40,0.22)",
      "--sn-sideicon": "#FFFDF8", "--sn-sidecount": "rgba(255,253,248,0.75)", "--sn-sidedash": "#4F6B4A", "--sn-sidenew": "rgba(255,253,248,0.4)", "--sn-sidedeco": "rgba(255,253,248,0.35)",
      "--sn-icon1": "#E1EAD8", "--sn-icon2": "#F3D3C4", "--sn-icon3": "#FBF4E4",
      "--sn-segbg": "#E6EDDD", "--sn-segon": "#C9D8BC", "--sn-segonink": "#1F3322", "--sn-segshadow": "#9DB48F",
      "--sn-border": "#CFC6AE", "--sn-input": "#FFFDF8", "--sn-attach": "#DCE6D0", "--sn-attachshadow": "#B7C9A8",
      "--sn-step1": "#C9D8BC", "--sn-step2": "#EBB39C", "--sn-step3": "#F1E4C8", "--sn-stepink": "#1F3322",
      "--sn-cardshadow": "0 6px 0 rgba(60,80,50,0.08), 0 14px 28px rgba(60,80,50,0.14)",
      "--sn-boxshadow": "0 8px 0 #E2DCC6, 0 20px 40px rgba(60,80,50,0.14)",
    },
    thumbs: {
      leaf: { bg: "#E1EAD8", a: "#3F6244", b: "#8FAA80", c: "#D98A64", title: "#2F4B33" },
      cell: { bg: "#E8EBDD", a: "#4C6B50", b: "#AFC3A4", c: "#D98A64", title: "#344D38" },
      water: { bg: "#E3EDE4", a: "#3C6A62", b: "#9BC2B4", c: "#E0A382", title: "#2C504A" },
      book: { bg: "#F6E3D7", a: "#A8462A", b: "#DDA288", c: "#8FAA80", title: "#7E321C" },
      sun: { bg: "#F3EBD3", a: "#B08A3E", b: "#DCC68E", c: "#4F7A4A", title: "#6E5420" },
      atom: { bg: "#ECE8DC", a: "#5E5A7A", b: "#B3AEC8", c: "#D98A64", title: "#45415E" },
    },
  },
  {
    id: "berry", name: "Berry", desc: "plum, raspberry, blush", swatches: ["#5E2A5A", "#B8325E", "#F8DCE4"],
    vars: {
      "--sn-bg": "#FDF1F4",
      "--sn-bgimage": "radial-gradient(circle at 8% 0%, #F8DCE4 0%, rgba(248,220,228,0) 40%), radial-gradient(circle at 100% 10%, #EAD9EC 0%, rgba(234,217,236,0) 36%)",
      "--sn-surface": "#FFFFFF", "--sn-soft": "#FBE7ED", "--sn-ink": "#3A1E36", "--sn-muted": "#6B4F66",
      "--sn-bgink": "#3A1E36", "--sn-bgmuted": "#6B4F66",
      "--sn-primary": "#B8325E", "--sn-primaryink": "#FFFFFF", "--sn-primarydeep": "#8C2246",
      "--sn-primaryshadow": "0 5px 0 #8C2246, 0 12px 22px rgba(184,50,94,0.25)",
      "--sn-accent": "#5E2A5A", "--sn-accentink": "#5E2A5A", "--sn-accentsoft": "#F3E1F0", "--sn-accentshadow": "#DCBED8", "--sn-accentdeep": "#E4C9E0",
      "--sn-side": "#5E2A5A", "--sn-sideink": "#FDF1F4", "--sn-sidemuted": "#F0CFEA", "--sn-sideactive": "rgba(255,255,255,0.16)", "--sn-sideshadow": "rgba(0,0,0,0.25)",
      "--sn-sideicon": "#FFFFFF", "--sn-sidecount": "rgba(255,255,255,0.22)", "--sn-sidedash": "#D9A9CF", "--sn-sidenew": "rgba(255,255,255,0.08)", "--sn-sidedeco": "rgba(255,255,255,0.08)",
      "--sn-icon1": "#F8DCE4", "--sn-icon2": "#EAD9EC", "--sn-icon3": "#F6E3EE",
      "--sn-segbg": "#F8E3EA", "--sn-segon": "#F3B9CB", "--sn-segonink": "#5A1530", "--sn-segshadow": "#D98AA4",
      "--sn-border": "#E6C3CF", "--sn-input": "#FFF9FB", "--sn-attach": "#F8DCE4", "--sn-attachshadow": "#E4B4C4",
      "--sn-step1": "#F3B9CB", "--sn-step2": "#D9B3D6", "--sn-step3": "#F8DCE4", "--sn-stepink": "#4A1A3A",
      "--sn-cardshadow": "0 6px 0 rgba(94,42,90,0.08), 0 14px 28px rgba(94,42,90,0.14)",
      "--sn-boxshadow": "0 8px 0 #F0D3DC, 0 20px 40px rgba(94,42,90,0.14)",
    },
    thumbs: {
      leaf: { bg: "#F3E3EE", a: "#6E3A6A", b: "#B98BB4", c: "#E27A9A", title: "#5E2A5A" },
      cell: { bg: "#EEE4F5", a: "#5E3A86", b: "#B7A2D6", c: "#E27A9A", title: "#4A2A6E" },
      water: { bg: "#F6E4EE", a: "#8A3A6E", b: "#D6A0C2", c: "#F3B9CB", title: "#6E2A56" },
      book: { bg: "#FBE3E8", a: "#B8325E", b: "#E39AB0", c: "#C79AC4", title: "#8C2246" },
      sun: { bg: "#F9E8DC", a: "#C27A4A", b: "#E6BC9C", c: "#8A3A6E", title: "#7E4A26" },
      atom: { bg: "#F1E4F3", a: "#7A3A80", b: "#C4A2C8", c: "#E27A9A", title: "#5E2A64" },
    },
  },
  {
    id: "chalk", name: "Chalkboard", desc: "deep slate green, chalk white, mustard", swatches: ["#22382F", "#F3F1E6", "#E3B341"],
    vars: {
      "--sn-bg": "#22382F",
      "--sn-bgimage": "radial-gradient(circle at 8% 0%, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0) 40%), radial-gradient(circle at 100% 10%, rgba(227,179,65,0.10) 0%, rgba(227,179,65,0) 36%)",
      "--sn-surface": "#2C463B", "--sn-soft": "#345144", "--sn-ink": "#F3F1E6", "--sn-muted": "#CFD8CC",
      "--sn-bgink": "#F6F4EA", "--sn-bgmuted": "#D3DCCF",
      "--sn-primary": "#E3B341", "--sn-primaryink": "#1E2A20", "--sn-primarydeep": "#A8821F",
      "--sn-primaryshadow": "0 5px 0 #A8821F, 0 12px 22px rgba(0,0,0,0.30)",
      "--sn-accent": "#F0CE78", "--sn-accentink": "#F0CE78", "--sn-accentsoft": "#34503F", "--sn-accentshadow": "#1B2D25", "--sn-accentdeep": "#1B2D25",
      "--sn-side": "#1B2D25", "--sn-sideink": "#F3F1E6", "--sn-sidemuted": "#D8CFAB", "--sn-sideactive": "rgba(243,241,230,0.14)", "--sn-sideshadow": "rgba(0,0,0,0.30)",
      "--sn-sideicon": "#F3F1E6", "--sn-sidecount": "rgba(243,241,230,0.2)", "--sn-sidedash": "#B9C4B6", "--sn-sidenew": "rgba(243,241,230,0.06)", "--sn-sidedeco": "rgba(243,241,230,0.06)",
      "--sn-icon1": "#DCE8D8", "--sn-icon2": "#F3E3B8", "--sn-icon3": "#E6E2F0",
      "--sn-segbg": "#1B2D25", "--sn-segon": "#E3B341", "--sn-segonink": "#1E2A20", "--sn-segshadow": "#A8821F",
      "--sn-border": "#8FA394", "--sn-input": "#1F332A", "--sn-attach": "#3C5949", "--sn-attachshadow": "#1B2D25",
      "--sn-step1": "#E3B341", "--sn-step2": "#F3F1E6", "--sn-step3": "#A9C7B2", "--sn-stepink": "#1E2A20",
      "--sn-cardshadow": "0 6px 0 rgba(0,0,0,0.22), 0 14px 28px rgba(0,0,0,0.28)",
      "--sn-boxshadow": "0 8px 0 #1B2D25, 0 20px 40px rgba(0,0,0,0.30)",
    },
    thumbs: {
      leaf: { bg: "#E4EBDD", a: "#3E6B45", b: "#8FB08A", c: "#E3B341", title: "#2C4F33" },
      cell: { bg: "#E6E6EE", a: "#4A527E", b: "#A3A8C8", c: "#D9A23A", title: "#363C60" },
      water: { bg: "#DFEAE8", a: "#2F6668", b: "#8DB9B6", c: "#E3B341", title: "#234C4E" },
      book: { bg: "#F1E8D6", a: "#8A5A2A", b: "#CBA77C", c: "#E3B341", title: "#6A431E" },
      sun: { bg: "#F3EBCF", a: "#B8902E", b: "#DDC684", c: "#3E6B45", title: "#6E5420" },
      atom: { bg: "#EAE5EE", a: "#5E4A78", b: "#B2A4C4", c: "#D9A23A", title: "#463660" },
    },
  },
];

function paletteVars(p: Palette): CSSProperties {
  const out: Record<string, string> = { ...p.vars };
  (Object.keys(p.thumbs) as Art[]).forEach((k) => {
    const th = p.thumbs[k];
    out["--th-" + k + "-bg"] = th.bg;
    out["--th-" + k + "-a"] = th.a;
    out["--th-" + k + "-b"] = th.b;
    out["--th-" + k + "-c"] = th.c;
    out["--th-" + k + "-title"] = th.title;
  });
  return out as CSSProperties;
}

function PaletteSwitcher({ value, onChange }: { value: PaletteId; onChange: (p: PaletteId) => void }) {
  const theme = useGrokTheme();
  return (
    <div role="radiogroup" aria-label="Sunny classroom color palette" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <span style={{ fontSize: 14, fontWeight: 600, color: theme.text.secondary }}>Sunny classroom palette:</span>
      {PALETTES.map((p) => {
        const on = p.id === value;
        return (
          <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(p.id)} title={p.name + " · " + p.desc} style={{
            minHeight: 44, padding: "6px 14px 6px 10px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
            border: on ? "2px solid " + theme.text.primary : "1.5px solid " + theme.text.secondary,
            background: on ? "rgba(127,127,127,0.16)" : "transparent", color: theme.text.primary,
            display: "inline-flex", alignItems: "center", gap: 10,
          }}>
            <span aria-hidden="true" style={{ display: "inline-flex" }}>
              {p.swatches.map((c, i) => (
                <span key={c} style={{ width: 20, height: 20, borderRadius: 999, background: c, border: "1.5px solid rgba(0,0,0,0.18)", marginLeft: i === 0 ? 0 : -6 }} />
              ))}
            </span>
            <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1.15 }}>
              <span style={{ fontSize: 14.5, fontWeight: on ? 700 : 600 }}>{p.name}</span>
              <span style={{ fontSize: 12, color: theme.text.secondary }}>{p.desc}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- illustrations ---------- */

function SlideArt({ kind, sketch, tint, hideSun }: { kind: Art; sketch?: boolean; tint?: boolean; hideSun?: boolean }) {
  const P: Record<Art, { bg: string; a: string; b: string; c: string; title: string }> = {
    leaf: { bg: "#DDF0D8", a: "#2E7D4F", b: "#7DBE8B", c: "#F6C453", title: "#1F5A38" },
    cell: { bg: "#E4E9FB", a: "#4A5FC1", b: "#A3AFF0", c: "#F29E8E", title: "#33428F" },
    water: { bg: "#D9F0FA", a: "#1C7EA8", b: "#86C8E3", c: "#FFD166", title: "#155E80" },
    book: { bg: "#FBE6D6", a: "#B5532A", b: "#E9A582", c: "#F2C14E", title: "#8A3C1C" },
    sun: { bg: "#FFF1C9", a: "#D9901A", b: "#F2CF73", c: "#3E8E5A", title: "#8A5A08" },
    atom: { bg: "#EFE4FA", a: "#7048B6", b: "#BFA6E6", c: "#F2A65A", title: "#53328C" },
  };
  const base = P[kind];
  const p = tint
    ? { bg: "var(--th-" + kind + "-bg)", a: "var(--th-" + kind + "-a)", b: "var(--th-" + kind + "-b)", c: "var(--th-" + kind + "-c)", title: "var(--th-" + kind + "-title)" }
    : base;
  const stroke = sketch ? "#4A3B2A" : "none";
  const sw = sketch ? 1.6 : 0;
  return (
    <svg viewBox="0 0 320 180" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ display: "block" }}>
      <rect width="320" height="180" fill={sketch ? "#FFFDF4" : p.bg} />
      {sketch && <g opacity="0.55">{[44, 68, 92, 116, 140, 164].map((y) => <line key={y} x1="0" x2="320" y1={y} y2={y} stroke="#B9D3EA" strokeWidth="1" />)}<line x1="34" x2="34" y1="0" y2="180" stroke="#E7A3A3" strokeWidth="1.2" /></g>}
      <rect x="44" y="26" width="132" height="14" rx="7" fill={sketch ? "#4A3B2A" : p.title} opacity={sketch ? 0.8 : 1} />
      <rect x="44" y="54" width="96" height="7" rx="3.5" fill={p.a} opacity="0.75" />
      <rect x="44" y="70" width="112" height="7" rx="3.5" fill={p.a} opacity="0.55" />
      <rect x="44" y="86" width="80" height="7" rx="3.5" fill={p.a} opacity="0.55" />
      {kind === "leaf" && (
        <g stroke={stroke} strokeWidth={sw}>
          {!hideSun && <circle cx="246" cy="60" r="20" fill={p.c} />}
          <path d="M246 84v66" stroke={p.a} strokeWidth="5" fill="none" />
          <path d="M246 118c-30-4-44-22-44-40 26 0 42 16 44 40z" fill={p.a} />
          <path d="M246 132c28-4 42-20 42-38-24 0-40 15-42 38z" fill={p.b} />
          <path d="M196 150h100" stroke="#8A6A45" strokeWidth="4" fill="none" />
        </g>
      )}
      {kind === "cell" && (
        <g stroke={stroke} strokeWidth={sw}>
          <ellipse cx="242" cy="96" rx="58" ry="46" fill={p.b} />
          <ellipse cx="242" cy="96" rx="48" ry="37" fill="#F4F6FF" />
          <circle cx="246" cy="94" r="18" fill={p.a} />
          <circle cx="212" cy="80" r="7" fill={p.c} />
          <circle cx="270" cy="112" r="6" fill={p.c} />
          <circle cx="222" cy="116" r="5" fill={p.a} opacity="0.6" />
        </g>
      )}
      {kind === "water" && (
        <g stroke={stroke} strokeWidth={sw}>
          {!hideSun && <circle cx="276" cy="44" r="18" fill={p.c} />}
          <path d="M190 70c10 0 12-12 24-12s12 12 26 12 12-10 24-10" stroke={p.b} strokeWidth="0" fill="none" />
          <ellipse cx="222" cy="66" rx="30" ry="14" fill="#FFFFFF" />
          <ellipse cx="246" cy="60" rx="20" ry="13" fill="#FFFFFF" />
          <path d="M186 150c0-30 30-30 40-56 30 10 70 16 74 56z" fill={p.b} />
          <path d="M180 150h124" stroke={p.a} strokeWidth="5" fill="none" />
          <path d="M232 96c-4 8-6 12-6 15a6 6 0 0 0 12 0c0-3-2-7-6-15z" fill={p.a} />
        </g>
      )}
      {kind === "book" && (
        <g stroke={stroke} strokeWidth={sw}>
          <path d="M192 58c18-8 38-8 52 2 14-10 34-10 52-2v86c-18-8-38-8-52 2-14-10-34-10-52-2z" fill="#FFFFFF" />
          <path d="M244 60v86" stroke={p.a} strokeWidth="3" fill="none" />
          <rect x="204" y="78" width="30" height="5" rx="2.5" fill={p.b} stroke="none" />
          <rect x="204" y="92" width="26" height="5" rx="2.5" fill={p.b} stroke="none" />
          <rect x="256" y="78" width="28" height="5" rx="2.5" fill={p.b} stroke="none" />
          <rect x="256" y="92" width="22" height="5" rx="2.5" fill={p.b} stroke="none" />
          {!hideSun && <circle cx="284" cy="44" r="12" fill={p.c} />}
        </g>
      )}
      {kind === "sun" && (
        <g stroke={stroke} strokeWidth={sw}>
          {!hideSun && <circle cx="276" cy="46" r="18" fill={p.a} />}
          <path d="M186 150c10-40 30-60 56-60s46 20 56 60z" fill={p.b} />
          <path d="M206 150c6-24 18-38 34-38" stroke={p.c} strokeWidth="4" fill="none" />
          <circle cx="222" cy="118" r="9" fill={p.c} />
          <circle cx="262" cy="124" r="11" fill="#C8643A" />
          <path d="M180 150h124" stroke="#8A6A45" strokeWidth="4" fill="none" />
        </g>
      )}
      {kind === "atom" && (
        <g fill="none" stroke={p.a} strokeWidth="3.5">
          <ellipse cx="244" cy="96" rx="60" ry="22" />
          <ellipse cx="244" cy="96" rx="60" ry="22" transform="rotate(60 244 96)" />
          <ellipse cx="244" cy="96" rx="60" ry="22" transform="rotate(-60 244 96)" />
          <circle cx="244" cy="96" r="11" fill={p.c} stroke={stroke} />
          <circle cx="300" cy="84" r="5" fill={p.a} stroke="none" />
        </g>
      )}
    </svg>
  );
}

function Doodle({ kind, color, size = 40 }: { kind: "star" | "arrow" | "underline" | "sparkle" | "loop"; color: string; size?: number }) {
  if (kind === "underline") return <svg width={size * 3} height={size * 0.35} viewBox="0 0 180 20" aria-hidden="true"><path d="M4 12c30-8 60 6 90-2s60-4 82 2" stroke={color} strokeWidth="3" fill="none" strokeLinecap="round" /></svg>;
  if (kind === "arrow") return <svg width={size * 1.6} height={size} viewBox="0 0 64 40" aria-hidden="true"><path d="M4 8c18 2 34 10 46 24" stroke={color} strokeWidth="2.5" fill="none" strokeLinecap="round" /><path d="M40 30l11 3-2-12" stroke={color} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  if (kind === "star") return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4l4.5 10.5L36 16l-8.5 7.5L30 35l-10-6-10 6 2.5-11.5L4 16l11.5-1.5z" stroke={color} strokeWidth="2.2" fill="none" strokeLinejoin="round" /></svg>;
  if (kind === "loop") return <svg width={size * 1.4} height={size} viewBox="0 0 56 40" aria-hidden="true"><path d="M6 30c10-20 30-26 40-14 6 8-6 16-12 8-4-6 6-14 16-10" stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" /></svg>;
  return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 6v10M20 24v10M6 20h10M24 20h10" stroke={color} strokeWidth="2.4" strokeLinecap="round" /></svg>;
}

function Tape({ color, rotate = -3, width = 84, top = -12, left }: { color: string; rotate?: number; width?: number; top?: number; left?: number | string }) {
  return (
    <span aria-hidden="true" style={{
      position: "absolute", top, left: left ?? "50%", width, height: 24, marginLeft: typeof left === "number" ? 0 : -width / 2,
      background: color, transform: "rotate(" + rotate + "deg)", boxShadow: "0 1px 2px rgba(80,50,20,0.12)",
      clipPath: "polygon(2% 0, 98% 3%, 100% 50%, 97% 100%, 3% 97%, 0 48%)",
      backgroundImage: "repeating-linear-gradient(90deg, rgba(255,255,255,0.18) 0 6px, rgba(255,255,255,0) 6px 12px)",
    }} />
  );
}

/* ---------- shared bits ---------- */

type MState = {
  mode: Mode; setMode: (m: Mode) => void;
  days: number; setDays: (n: number) => void;
  more: boolean; setMore: (b: boolean) => void;
  saveTo: string; setSaveTo: (s: string) => void;
  onlyMine: boolean; setOnlyMine: (b: boolean) => void;
  topic: string; setTopic: (s: string) => void;
  filter: string; setFilter: (s: string) => void;
  manual: boolean; setManual: (b: boolean) => void;
  manualStep: "form" | "preview"; setManualStep: (v: "form" | "preview") => void;
  ctx: LessonCtx; setCtx: (c: LessonCtx) => void;
  ctxSkipped: boolean; setCtxSkipped: (b: boolean) => void;
  minutes: number; setMinutes: (n: number) => void;
};

function CitedBadge({ t }: { t: Theme }) {
  const paper = t.dir === "A";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5, padding: paper ? "2px 9px" : "4px 10px",
      borderRadius: paper ? 3 : 999, background: paper ? "rgba(150,205,170,0.55)" : t.accentSoft, color: paper ? "#234A33" : t.accent,
      fontSize: paper ? 17 : 12.5, fontWeight: paper ? 600 : 700, whiteSpace: "nowrap",
      fontFamily: paper ? t.hand : t.body, transform: paper ? "rotate(-2deg)" : "none",
      letterSpacing: t.dir === "C" ? 0.3 : 0,
    }}>
      <Icon name="check" size={13} color={paper ? "#234A33" : t.accent} sw={2.6} /> Sources cited
    </span>
  );
}

function BuildBox({ t, s }: { t: Theme; s: MState }) {
  const paper = t.dir === "A";
  const sunny = t.dir === "B";
  const edit = t.dir === "C";
  const segWrap: CSSProperties = {
    display: "inline-flex", gap: 4, padding: 5,
    background: paper ? "#EFE3C8" : sunny ? "var(--sn-segbg)" : "#EAE3D5",
    borderRadius: sunny ? 999 : paper ? 8 : 999,
    border: paper ? "1.5px dashed #C9B48C" : "none",
  };
  const segBtn = (m: Mode, label: string): ReactNode => {
    const on = s.mode === m;
    return (
      <button type="button" aria-pressed={on} onClick={() => s.setMode(m)} style={{
        minHeight: 46, padding: "0 22px", borderRadius: sunny ? 999 : paper ? 6 : 999, border: "none", cursor: "pointer",
        background: on ? (sunny ? "var(--sn-segon)" : t.surface) : "transparent",
        color: on ? (sunny ? "var(--sn-segonink)" : t.ink) : t.muted,
        fontSize: paper ? 20 : 16, fontWeight: on ? 800 : 600,
        fontFamily: paper ? t.hand : t.body,
        boxShadow: on ? (sunny ? "0 3px 0 var(--sn-segshadow)" : "0 2px 6px rgba(80,55,25,0.14)") : "none",
      }}>{label}</button>
    );
  };
  const fieldLabel: CSSProperties = {
    display: "block", marginBottom: 7, color: t.ink,
    fontSize: paper ? 22 : edit ? 13 : 15,
    fontWeight: paper ? 700 : 700,
    fontFamily: paper ? t.hand : t.body,
    letterSpacing: edit ? 1.2 : 0,
    textTransform: edit ? "uppercase" : "none",
  };
  const selectStyle: CSSProperties = {
    minHeight: 48, padding: "0 14px", width: "100%", boxSizing: "border-box",
    borderRadius: sunny ? 16 : paper ? 6 : 6, color: t.ink, fontSize: 16, fontFamily: t.body, fontWeight: 600,
    border: paper ? "none" : sunny ? "2px solid var(--sn-border)" : "none",
    borderBottom: paper ? "2px solid #8C7656" : undefined,
    background: paper ? "transparent" : sunny ? "var(--sn-input)" : "#F3EEE4",
    boxShadow: sunny ? "none" : edit ? "inset 0 0 0 1px #E2D9C8" : "none",
  };

  return (
    <div style={{
      position: "relative", background: t.surface, borderRadius: sunny ? 30 : paper ? 4 : 10, padding: sunny ? 30 : edit ? 36 : 30,
      boxShadow: t.boxShadow,
      backgroundImage: paper ? "repeating-linear-gradient(to bottom, transparent 0 35px, rgba(120,160,200,0.28) 35px 36px)" : "none",
      borderLeft: paper ? "none" : "none",
    }}>
      {paper && (
        <>
          <Tape color="rgba(246, 196, 120, 0.8)" rotate={-4} width={110} left={40} top={-12} />
          <Tape color="rgba(160, 205, 180, 0.8)" rotate={5} width={110} left="88%" top={-12} />
          <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 46, borderRight: "1.5px solid rgba(214,120,120,0.55)" }} />
          {[60, 150, 240, 330].map((y) => <span key={y} aria-hidden="true" style={{ position: "absolute", left: 14, top: y, width: 16, height: 16, borderRadius: 999, background: t.bg, boxShadow: "inset 0 2px 3px rgba(80,50,20,0.25)" }} />)}
        </>
      )}
      <div style={{ paddingLeft: paper ? 34 : 0 }}>
        <div style={{ display: "flex", justifyContent: edit ? "flex-start" : "center", alignItems: "center", gap: 14, marginBottom: 20, flexWrap: "wrap" }}>
          <div role="group" aria-label="Build one deck or a week" style={segWrap}>
            {segBtn("one", "One deck")}
            {segBtn("week", "A week")}
          </div>
          {paper && <span style={{ fontFamily: t.hand, fontSize: 21, color: t.accent, transform: "rotate(-3deg)", display: "inline-flex", alignItems: "center", gap: 4 }}>pick one <Icon name="pencil" size={18} color={t.accent} /></span>}
        </div>

        <label htmlFor={"topic-" + t.dir} style={{ ...fieldLabel, fontSize: paper ? 26 : edit ? 13 : 17 }}>What are you teaching?</label>
        <div style={{ position: "relative" }}>
          <input
            id={"topic-" + t.dir}
            value={s.topic}
            onChange={(e: ChangeEvent<HTMLInputElement>) => s.setTopic(e.target.value)}
            placeholder="e.g. The water cycle for 6th grade, or paste a link / drop a PDF"
            style={{
              width: "100%", boxSizing: "border-box", minHeight: 66, padding: "16px 68px 16px 18px", fontSize: 18,
              borderRadius: sunny ? 20 : paper ? 4 : 8, color: t.ink, fontFamily: t.body, fontWeight: 600,
              border: sunny ? "2.5px solid var(--sn-border)" : paper ? "none" : "none",
              borderBottom: paper ? "2.5px solid #6B5A45" : undefined,
              background: paper ? "rgba(255,255,255,0.55)" : sunny ? "var(--sn-input)" : "#F3EEE4",
              boxShadow: edit ? "inset 0 0 0 1px #E2D9C8" : "none",
            }}
          />
          <button type="button" aria-label="Attach a link or PDF" title="Attach a link or PDF" style={{
            position: "absolute", right: 9, top: 9, width: 48, height: 48, borderRadius: sunny ? 16 : paper ? 6 : 8, cursor: "pointer",
            border: "none", background: sunny ? "var(--sn-attach)" : paper ? "#F3E6C8" : "#E6DECF", color: t.ink,
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: sunny ? "0 3px 0 var(--sn-attachshadow)" : "none",
          }}>
            <Icon name="clip" size={23} color={t.ink} />
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 9, color: t.muted, fontSize: paper ? 18 : 14, fontFamily: paper ? t.hand : t.body, fontWeight: 600 }}>
          <Icon name="clip" size={15} color={t.muted} /> Links and PDFs welcome · up to 3 links and 2 files
        </div>

        {s.mode === "week" && (
          <div style={{ marginTop: 22 }}>
            <div style={{ ...fieldLabel, marginBottom: 10 }}>How many days?</div>
            <div role="group" aria-label="How many days" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              {[1, 2, 3, 4, 5].map((n) => {
                const on = s.days === n;
                return (
                  <button key={n} type="button" aria-pressed={on} onClick={() => s.setDays(n)} style={{
                    width: sunny ? 58 : 54, height: sunny ? 56 : 52, cursor: "pointer",
                    borderRadius: sunny ? 18 : paper ? 999 : 6,
                    border: paper ? (on ? "2.5px solid " + t.primary : "2px solid #8C7656") : on ? "none" : sunny ? "2.5px solid var(--sn-border)" : "1px solid #D8CDBB",
                    background: on ? t.primary : paper ? "rgba(255,255,255,0.6)" : sunny ? "var(--sn-input)" : t.surface,
                    color: on ? t.primaryInk : t.ink,
                    fontSize: paper ? 26 : edit ? 22 : 19, fontWeight: 800,
                    fontFamily: paper ? t.hand : edit ? t.display : t.body,
                    boxShadow: on && sunny ? "0 4px 0 var(--sn-primarydeep)" : "none",
                    transform: paper && on ? "rotate(-4deg)" : "none",
                  }}>{n}</button>
                );
              })}
              <span style={{ color: t.muted, fontSize: paper ? 19 : 14, marginLeft: 4, fontFamily: paper ? t.hand : t.body, fontWeight: 600 }}>Up to 5 decks, one per school day</span>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 18, alignItems: "flex-end", flexWrap: "wrap", marginTop: 22 }}>
          <div style={{ flex: "1 1 170px", minWidth: 160 }}>
            <label htmlFor={"save-" + t.dir} style={fieldLabel}>Save to section</label>
            <select id={"save-" + t.dir} value={s.saveTo} onChange={(e: ChangeEvent<HTMLSelectElement>) => s.setSaveTo(e.target.value)} style={selectStyle}>
              <option value="none">No section yet</option>
              {SECTIONS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              <option value="new">+ New section…</option>
            </select>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", flex: "0 0 auto" }}>
          <button type="button" style={{
            minHeight: 58, padding: paper ? "0 24px" : "0 32px", cursor: "pointer",
            borderRadius: sunny ? 20 : paper ? 8 : 999, border: "none",
            background: t.primary, color: t.primaryInk, boxShadow: t.primaryShadow,
            fontSize: paper ? 26 : edit ? 18 : 18, fontWeight: paper ? 700 : 800,
            fontFamily: paper ? t.hand : t.body,
            display: "inline-flex", alignItems: "center", gap: 10, flex: "0 0 auto",
            transform: paper ? "rotate(-1deg)" : "none",
            letterSpacing: edit ? 0.3 : 0,
          }}>
            {paper ? <Icon name="pencil" size={22} color={t.primaryInk} /> : <Icon name="spark" size={20} color={t.primaryInk} />}
            {s.mode === "week" ? "Build my week" : "Build my deck"}
          </button>
          <button type="button" onClick={() => { if (s.manual) { s.setManual(false); } else { s.setManualStep("form"); s.setManual(true); } }} aria-expanded={s.manual} style={{
            minHeight: 58, padding: "0 24px", cursor: "pointer", flex: "0 0 auto",
            borderRadius: sunny ? 20 : paper ? 8 : 999,
            border: paper ? "2.5px solid #6B5A45" : sunny ? "2.5px solid var(--sn-accent)" : "1.5px solid " + t.accent,
            background: sunny ? "var(--sn-accentsoft)" : paper ? "#FFFDF6" : "transparent",
            color: sunny ? "var(--sn-accentink)" : paper ? t.ink : t.accent,
            boxShadow: sunny ? "0 4px 0 var(--sn-accentshadow)" : paper ? "0 3px 0 #D9C9A8" : "none",
            fontSize: paper ? 25 : 17, fontWeight: paper ? 700 : 800,
            fontFamily: paper ? t.hand : t.body,
            display: "inline-flex", alignItems: "center", gap: 10,
            transform: paper ? "rotate(0.8deg)" : "none",
          }}>
            <Icon name="pencil" size={paper ? 22 : 19} color={sunny ? "var(--sn-accentink)" : paper ? t.ink : t.accent} />
            Build it myself
          </button>
          </div>
        </div>
        <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
          <span style={{
            fontSize: paper ? 19 : 13.5, color: t.muted, fontWeight: 600, fontFamily: paper ? t.hand : t.body,
            display: "block", textAlign: "right",
          }}>
            Prefer to plan it yourself? <strong style={{ color: t.ink }}>Build it myself</strong> opens {s.mode === "week" ? "a blank week outline where you add your own days and slides" : "a blank deck you fill in slide by slide"}.
          </span>
        </div>
        {s.manual && s.manualStep === "form" && (
          <div role="group" aria-label="Lesson context" style={{
            marginTop: 14, padding: sunny ? 22 : 20,
            borderRadius: sunny ? 20 : paper ? 4 : 8,
            background: paper ? "#FFFDF6" : sunny ? "var(--sn-surface)" : t.surface,
            border: paper ? "2px dashed #C9B48C" : sunny ? "2px solid var(--sn-border)" : "none",
            boxShadow: edit ? "0 10px 28px rgba(60,45,25,0.10), inset 0 0 0 1px #E2D9C8" : paper ? "0 8px 20px rgba(90,60,30,0.12)" : sunny ? "0 6px 0 var(--sn-accentdeep)" : "none",
          }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
              <div>
                <div style={{ fontFamily: paper || edit ? t.display : t.body, fontSize: paper ? 30 : edit ? 28 : 21, fontWeight: paper ? 700 : edit ? 400 : 900, color: t.ink, display: "flex", alignItems: "center", gap: 8 }}>
                  <Icon name="pencil" size={paper ? 24 : 20} color={t.ink} /> Lesson context
                  <span style={{ fontSize: paper ? 18 : 12.5, fontWeight: 600, color: t.muted, fontFamily: paper ? t.hand : t.body, padding: "2px 9px", borderRadius: 999, background: t.surfaceAlt }}>optional</span>
                </div>
                <div style={{ fontSize: paper ? 20 : 14.5, color: t.muted, marginTop: 4, fontFamily: paper ? t.hand : t.body, fontWeight: 600 }}>
                  Add context now so AI help later fits your lesson. You'll build the slides yourself.
                </div>
              </div>
              <button type="button" aria-label="Close lesson context" onClick={() => s.setManual(false)} style={{ minWidth: 44, minHeight: 44, border: "none", background: "transparent", cursor: "pointer", color: t.muted, fontSize: 22, fontFamily: t.body }}>×</button>
            </div>

            <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor={"ctx-topic-" + t.dir} style={fieldLabel}>Topic</label>
                <input id={"ctx-topic-" + t.dir} value={s.ctx.topic} onChange={(e: ChangeEvent<HTMLInputElement>) => s.setCtx({ ...s.ctx, topic: e.target.value })} placeholder="e.g. The water cycle" style={selectStyle} />
              </div>
              <div>
                <label htmlFor={"ctx-level-" + t.dir} style={fieldLabel}>Level or grade</label>
                <select id={"ctx-level-" + t.dir} value={s.ctx.level} onChange={(e: ChangeEvent<HTMLSelectElement>) => s.setCtx({ ...s.ctx, level: e.target.value })} style={selectStyle}>
                  <option value="">Choose…</option><option>5th grade</option><option>6th grade (1º ESO)</option><option>2º ESO</option><option>High school</option>
                </select>
              </div>
              <div>
                <label htmlFor={"ctx-lang-" + t.dir} style={fieldLabel}>Slide language</label>
                <select id={"ctx-lang-" + t.dir} value={s.ctx.lang} onChange={(e: ChangeEvent<HTMLSelectElement>) => s.setCtx({ ...s.ctx, lang: e.target.value })} style={selectStyle}>
                  <option value="">Choose…</option><option>English</option><option>Español</option>
                </select>
              </div>
              <div>
                <label htmlFor={"ctx-density-" + t.dir} style={fieldLabel}>Text density</label>
                <select id={"ctx-density-" + t.dir} value={s.ctx.density} onChange={(e: ChangeEvent<HTMLSelectElement>) => s.setCtx({ ...s.ctx, density: e.target.value })} style={selectStyle}>
                  <option value="">Choose…</option><option>Light</option><option>Balanced</option><option>Detailed</option>
                </select>
              </div>
              {s.mode === "week" && (
                <div>
                  <div style={fieldLabel}>How many days?</div>
                  <div role="group" aria-label="How many days (optional)" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {[1, 2, 3, 4, 5].map((n) => {
                      const on = s.ctx.days === n;
                      return (
                        <button key={n} type="button" aria-pressed={on} onClick={() => s.setCtx({ ...s.ctx, days: on ? null : n })} style={{
                          width: 46, height: 46, cursor: "pointer", borderRadius: sunny ? 14 : paper ? 999 : 6,
                          border: on ? "2px solid " + t.primary : "1.5px solid " + (paper ? "#8C7656" : sunny ? "var(--sn-border)" : "#CFC6B4"),
                          background: on ? t.primary : "transparent", color: on ? t.primaryInk : t.ink,
                          fontSize: paper ? 22 : 16, fontWeight: 800, fontFamily: paper ? t.hand : t.body,
                        }}>{n}</button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div style={{ gridColumn: "1 / -1" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <label htmlFor={"ctx-len-" + t.dir} style={fieldLabel}>Class length</label>
                  <output htmlFor={"ctx-len-" + t.dir} style={{ fontSize: paper ? 21 : 14.5, fontWeight: 800, color: s.ctx.minutes === null ? t.muted : t.ink, fontFamily: paper ? t.hand : t.body, background: t.surfaceAlt, padding: "3px 10px", borderRadius: 999, marginBottom: 6, whiteSpace: "nowrap" }}>
                    {s.ctx.minutes === null ? "Not set" : s.ctx.minutes + " min · ~" + Math.max(3, Math.round(s.ctx.minutes / 3.75)) + " slides"}
                  </output>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <input id={"ctx-len-" + t.dir} type="range" min={15} max={90} step={5} value={s.ctx.minutes ?? 45}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => s.setCtx({ ...s.ctx, minutes: Number(e.target.value) })}
                    onPointerDown={() => { if (s.ctx.minutes === null) s.setCtx({ ...s.ctx, minutes: 45 }); }}
                    aria-valuetext={s.ctx.minutes === null ? "Not set" : s.ctx.minutes + " minutes"}
                    style={{ flex: "1 1 220px", height: 44, margin: 0, cursor: "pointer", accentColor: t.primary, opacity: s.ctx.minutes === null ? 0.55 : 1 }} />
                  {s.ctx.minutes !== null && (
                    <button type="button" onClick={() => s.setCtx({ ...s.ctx, minutes: null })} style={{ minHeight: 44, padding: "0 10px", border: "none", background: "transparent", color: t.accent, cursor: "pointer", fontSize: paper ? 19 : 14, fontWeight: 700, fontFamily: paper ? t.hand : t.body }}>Clear</button>
                  )}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", color: t.muted, fontSize: paper ? 17 : 12.5, fontWeight: 600, fontFamily: paper ? t.hand : t.body }}>
                  <span>15 min</span><span>90 min</span>
                </div>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor={"ctx-goals-" + t.dir} style={fieldLabel}>Learning goals</label>
                <input id={"ctx-goals-" + t.dir} value={s.ctx.goals} onChange={(e: ChangeEvent<HTMLInputElement>) => s.setCtx({ ...s.ctx, goals: e.target.value })} placeholder="e.g. Explain evaporation and condensation" style={selectStyle} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor={"ctx-sources-" + t.dir} style={fieldLabel}>Sources (links or files)</label>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <input id={"ctx-sources-" + t.dir} value={s.ctx.sources} onChange={(e: ChangeEvent<HTMLInputElement>) => s.setCtx({ ...s.ctx, sources: e.target.value })} placeholder="Paste a link, e.g. https://…" style={{ ...selectStyle, flex: "1 1 240px", width: "auto" }} />
                  <button type="button" style={{
                    minHeight: 48, padding: "0 16px", cursor: "pointer", borderRadius: sunny ? 14 : paper ? 6 : 8,
                    border: "1.5px dashed " + (paper ? "#8C7656" : sunny ? "var(--sn-border)" : "#B8AD9A"), background: "transparent", color: t.ink,
                    fontSize: paper ? 20 : 15, fontWeight: 700, fontFamily: paper ? t.hand : t.body, display: "inline-flex", alignItems: "center", gap: 8,
                  }}><Icon name="clip" size={18} color={t.ink} /> Attach files</button>
                </div>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <button type="button" role="switch" aria-checked={s.ctx.onlyMine} onClick={() => s.setCtx({ ...s.ctx, onlyMine: !s.ctx.onlyMine })} style={{
                  minHeight: 44, display: "inline-flex", alignItems: "center", gap: 12, border: "none", background: "transparent", cursor: "pointer",
                  color: t.ink, fontSize: paper ? 20 : 15, fontWeight: 700, fontFamily: paper ? t.hand : t.body, padding: 0,
                }}>
                  <span style={{ width: 50, height: 28, borderRadius: 999, background: s.ctx.onlyMine ? t.primary : "#B5A68E", position: "relative", display: "inline-block", flex: "0 0 auto" }}>
                    <span style={{ position: "absolute", top: 3, left: s.ctx.onlyMine ? 25 : 3, width: 22, height: 22, borderRadius: 999, background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,0.25)" }} />
                  </span>
                  Use only my sources
                </button>
              </div>
            </div>

            <div style={{ marginTop: 18, display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button type="button" onClick={() => { s.setCtxSkipped(true); s.setManualStep("preview"); }} style={{
                minHeight: 50, padding: "0 22px", cursor: "pointer", borderRadius: sunny ? 16 : paper ? 6 : 999,
                border: "1.5px solid " + (paper ? "#8C7656" : sunny ? "var(--sn-border)" : "#B8AD9A"), background: "transparent", color: t.ink,
                fontSize: paper ? 23 : 16, fontWeight: 700, fontFamily: paper ? t.hand : t.body,
              }}>Skip</button>
              <button type="button" onClick={() => { s.setCtxSkipped(false); s.setManualStep("preview"); }} style={{
                minHeight: 50, padding: "0 24px", cursor: "pointer", border: "none", borderRadius: sunny ? 16 : paper ? 6 : 999,
                background: t.primary, color: t.primaryInk, boxShadow: t.primaryShadow,
                fontSize: paper ? 24 : 16, fontWeight: paper ? 700 : 800, fontFamily: paper ? t.hand : t.body,
                display: "inline-flex", alignItems: "center", gap: 8,
              }}>{s.mode === "week" ? "Start my blank week" : "Start my blank deck"} <Icon name="arrow" size={17} color={t.primaryInk} /></button>
            </div>
          </div>
        )}
        {s.manual && s.manualStep === "preview" && (() => {
          const c = s.ctx;
          const parts: string[] = [];
          if (!s.ctxSkipped) {
            if (c.topic.trim()) parts.push(c.topic.trim());
            if (c.level) parts.push(c.level);
            if (s.mode === "week" && c.days) parts.push(c.days + (c.days === 1 ? " day" : " days"));
            if (c.minutes !== null) parts.push(c.minutes + " min");
            if (c.lang) parts.push(c.lang);
            if (c.density) parts.push(c.density + " text");
            if (c.goals.trim()) parts.push("Goals: " + c.goals.trim());
            if (c.sources.trim()) parts.push("Sources: " + c.sources.trim());
            if (c.onlyMine) parts.push("Only my sources");
          }
          return (
          <div role="status" style={{
            marginTop: 14, padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap",
            borderRadius: sunny ? 18 : paper ? 4 : 8,
            background: paper ? "#FFF8E6" : sunny ? "var(--sn-soft)" : t.surfaceAlt,
            border: paper ? "2px dashed #C9B48C" : "none",
            boxShadow: edit ? "inset 0 0 0 1px #E2D9C8" : "none",
          }}>
            <span aria-hidden="true" style={{ width: 42, height: 42, borderRadius: sunny ? 14 : paper ? 4 : 999, background: t.surface, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto", boxShadow: "0 1px 3px rgba(60,40,20,0.15)" }}>
              <Icon name="pencil" size={20} color={t.ink} />
            </span>
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div style={{ fontFamily: paper || edit ? t.display : t.body, fontSize: paper ? 25 : edit ? 22 : 16.5, fontWeight: paper ? 700 : edit ? 400 : 800, color: t.ink }}>
                {s.mode === "week" ? "Blank week outline" : "Blank deck"}
              </div>
              <div style={{ fontSize: paper ? 19 : 14.5, color: t.muted, marginTop: 2, fontFamily: paper ? t.hand : t.body, fontWeight: 600 }}>
                {s.mode === "week" ? "Add your own days (up to 5) and slides for each day. No AI drafting, you're in charge." : "Start with an empty slide and add your own text, images and sources. No AI drafting."}
              </div>
              <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{
                  display: "inline-flex", alignItems: "center", gap: 6, padding: paper ? "2px 10px" : "4px 11px", borderRadius: paper ? 3 : 999,
                  background: t.surface, color: t.ink, fontSize: paper ? 18 : 13, fontWeight: 700, fontFamily: paper ? t.hand : t.body,
                  boxShadow: "0 1px 2px rgba(60,40,20,0.14)", transform: paper ? "rotate(-1.5deg)" : "none",
                }}>
                  <Icon name="check" size={13} color={t.ink} sw={2.6} /> Lesson context{parts.length ? ": " + parts.join(" · ") : s.ctxSkipped ? ": skipped" : ": none added"}
                </span>
                <button type="button" onClick={() => s.setManualStep("form")} style={{ minHeight: 36, padding: "0 8px", border: "none", background: "transparent", color: t.accent, cursor: "pointer", fontSize: paper ? 18 : 13.5, fontWeight: 700, fontFamily: paper ? t.hand : t.body, textDecoration: "underline", textUnderlineOffset: 3 }}>Edit context</button>
              </div>
            </div>
            <button type="button" style={{
              minHeight: 46, padding: "0 18px", cursor: "pointer", border: "none",
              borderRadius: sunny ? 14 : paper ? 6 : 999, background: t.ink, color: t.surface,
              fontSize: paper ? 22 : 15, fontWeight: 700, fontFamily: paper ? t.hand : t.body,
              display: "inline-flex", alignItems: "center", gap: 8,
            }}>
              {s.mode === "week" ? "Open blank outline" : "Open blank deck"} <Icon name="arrow" size={17} color={t.surface} />
            </button>
            <button type="button" aria-label="Close" onClick={() => s.setManual(false)} style={{ minWidth: 44, minHeight: 44, border: "none", background: "transparent", cursor: "pointer", color: t.muted, fontSize: 22, fontFamily: t.body }}>×</button>
          </div>
          );
        })()}

        <div style={{ marginTop: 16 }}>
          <button type="button" aria-expanded={s.more} onClick={() => s.setMore(!s.more)} style={{
            minHeight: 44, padding: "0 4px", border: "none", background: "transparent", color: paper ? t.accent : t.accent, cursor: "pointer",
            fontSize: paper ? 21 : 15, fontWeight: 700, fontFamily: paper ? t.hand : t.body,
            display: "inline-flex", alignItems: "center", gap: 6, textDecoration: edit ? "underline" : "none", textUnderlineOffset: 4,
          }}>
            <span style={{ display: "inline-flex", transform: s.more ? "rotate(180deg)" : "none" }}><Icon name="chevron" size={18} color={t.accent} /></span>
            More options
            {paper && <span style={{ color: t.muted, fontWeight: 500, marginLeft: 4 }}>· grade, length, language…</span>}
          </button>
          {s.more && (
            <div style={{ marginTop: 10, padding: 18, borderRadius: sunny ? 20 : paper ? 4 : 8, background: t.surfaceAlt, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 16 }}>
              <div><label style={fieldLabel}>Level or grade</label><select style={selectStyle} defaultValue="6"><option value="6">6th grade (1º ESO)</option><option>5th grade</option><option>2º ESO</option><option>High school</option></select></div>
              <div><label style={fieldLabel}>Slide language</label><select style={selectStyle} defaultValue="en"><option value="en">English</option><option>Español</option></select></div>
              <div><label style={fieldLabel}>Text density</label><select style={selectStyle} defaultValue="b"><option value="b">Balanced</option><option>Light</option><option>Detailed</option></select></div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={fieldLabel}>Learning goals <span style={{ fontWeight: 500, color: t.muted, textTransform: "none", letterSpacing: 0 }}>(optional, we suggest some if you leave it blank)</span></label>
                <input placeholder="e.g. Explain evaporation and condensation" style={selectStyle} />
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <label htmlFor={"len-" + t.dir} style={fieldLabel}>Class length</label>
                  <output htmlFor={"len-" + t.dir} style={{ fontSize: paper ? 21 : 14.5, fontWeight: 800, color: t.ink, fontFamily: paper ? t.hand : t.body, background: t.surface, padding: "3px 10px", borderRadius: 999, boxShadow: "0 1px 2px rgba(60,40,20,0.12)", marginBottom: 6, whiteSpace: "nowrap" }}>
                    {s.minutes} min · ~{Math.max(3, Math.round(s.minutes / 3.75))} slides
                  </output>
                </div>
                <input id={"len-" + t.dir} type="range" min={15} max={90} step={5} value={s.minutes} onChange={(e: ChangeEvent<HTMLInputElement>) => s.setMinutes(Number(e.target.value))}
                  aria-valuetext={s.minutes + " minutes, about " + Math.max(3, Math.round(s.minutes / 3.75)) + " slides"}
                  style={{ width: "100%", height: 44, margin: 0, cursor: "pointer", accentColor: t.primary }} />
                <div style={{ display: "flex", justifyContent: "space-between", color: t.muted, fontSize: paper ? 17 : 12.5, fontWeight: 600, fontFamily: paper ? t.hand : t.body }}>
                  <span>15 min</span><span>90 min</span>
                </div>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <button type="button" role="switch" aria-checked={s.onlyMine} onClick={() => s.setOnlyMine(!s.onlyMine)} style={{
                  minHeight: 44, display: "inline-flex", alignItems: "center", gap: 12, border: "none", background: "transparent", cursor: "pointer",
                  color: t.ink, fontSize: paper ? 20 : 15, fontWeight: 700, fontFamily: paper ? t.hand : t.body, padding: 0,
                }}>
                  <span style={{ width: 50, height: 28, borderRadius: 999, background: s.onlyMine ? t.primary : "#B5A68E", position: "relative", display: "inline-block", flex: "0 0 auto" }}>
                    <span style={{ position: "absolute", top: 3, left: s.onlyMine ? 25 : 3, width: 22, height: 22, borderRadius: 999, background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,0.25)" }} />
                  </span>
                  Use only my sources
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- sections ---------- */

function PaperSections({ t, s, first }: { t: Theme; s: MState; first: boolean }) {
  const tapes = SECTIONS;
  return (
    <div style={{ marginTop: 38 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <span style={{ fontFamily: t.hand, fontSize: 28, fontWeight: 700, color: t.ink }}>My sections</span>
        <Doodle kind="loop" color="#8C7656" size={26} />
      </div>
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center" }}>
        {!first && (
          <button type="button" aria-pressed={s.filter === "all"} onClick={() => s.setFilter("all")} style={{
            minHeight: 46, padding: "4px 20px", border: "none", cursor: "pointer", background: s.filter === "all" ? "rgba(120,110,95,0.28)" : "rgba(200,190,170,0.45)",
            fontFamily: t.hand, fontSize: 23, fontWeight: 700, color: t.ink, transform: "rotate(-1.5deg)",
            clipPath: "polygon(2% 0, 98% 3%, 100% 50%, 97% 100%, 3% 97%, 0 48%)",
          }}>All decks · {ITEMS.length}</button>
        )}
        {!first && tapes.map((x, i) => {
          const on = s.filter === x.id;
          return (
            <button key={x.id} type="button" aria-pressed={on} onClick={() => s.setFilter(on ? "all" : x.id)} style={{
              minHeight: 46, padding: "4px 22px", border: "none", cursor: "pointer", background: x.tape,
              outline: on ? "2.5px solid " + t.primary : "none", outlineOffset: 2,
              fontFamily: t.hand, fontSize: 23, fontWeight: 700, color: "#2F2619", transform: "rotate(" + (i % 2 === 0 ? 1.8 : -2.2) + "deg)",
              clipPath: "polygon(2% 0, 98% 3%, 100% 50%, 97% 100%, 3% 97%, 0 48%)",
              boxShadow: "0 2px 4px rgba(80,50,20,0.12)",
            }}>{x.name} · {countIn(x.id)}</button>
          );
        })}
        <button type="button" style={{
          minHeight: 46, padding: "4px 18px", cursor: "pointer", background: "transparent", border: "2px dashed #9C8662", borderRadius: 4,
          fontFamily: t.hand, fontSize: 22, fontWeight: 700, color: t.accent, display: "inline-flex", alignItems: "center", gap: 6,
        }}><Icon name="plus" size={18} color={t.accent} /> New section</button>
      </div>
      {first && <div style={{ marginTop: 10, fontFamily: t.hand, fontSize: 20, color: t.muted }}>Make a section for each class or unit, like “Biology 3rd period”.</div>}
    </div>
  );
}

function SunnySections({ t, s, first }: { t: Theme; s: MState; first: boolean }) {
  const item = (label: string, icon: string, on: boolean, onClick: () => void, count?: number, color?: string) => (
    <button type="button" aria-pressed={on} onClick={onClick} style={{
      width: "100%", minHeight: 56, padding: "6px 12px", borderRadius: 18, border: "none", cursor: "pointer", textAlign: "left",
      background: on ? "var(--sn-sideactive)" : "transparent", color: "var(--sn-sideink)", fontFamily: t.body, fontSize: 16, fontWeight: 800,
      display: "flex", alignItems: "center", gap: 12, boxShadow: on ? "0 4px 0 var(--sn-sideshadow)" : "none",
    }}>
      <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 14, background: color ?? "var(--sn-sideicon)", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto", boxShadow: "0 2px 0 rgba(0,0,0,0.08)" }}><Icon name={icon} size={22} color="var(--sn-sideink)" /></span>
      <span style={{ flex: 1, minWidth: 0 }}>{label}</span>
      {count !== undefined && <span style={{ background: "var(--sn-sidecount)", borderRadius: 999, padding: "2px 9px", fontSize: 13.5 }}>{count}</span>}
    </button>
  );
  return (
    <div style={{ background: t.side, padding: "22px 16px", display: "flex", flexDirection: "column", gap: 8, position: "relative", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 8px 14px" }}>
        <span aria-hidden="true" style={{ width: 42, height: 42, borderRadius: 14, background: "var(--sn-primary)", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 3px 0 var(--sn-primarydeep)" }}><Icon name="book" size={24} color="var(--sn-primaryink)" /></span>
        <span style={{ fontSize: 24, fontWeight: 900, color: "var(--sn-sideink)", letterSpacing: -0.3 }}>Homeroom</span>
      </div>
      <Fragment key="home">{item("Home", "home", s.filter === "all", () => s.setFilter("all"))}</Fragment>
      <div style={{ margin: "16px 10px 4px", fontSize: 13, fontWeight: 900, letterSpacing: 1.2, textTransform: "uppercase", color: "var(--sn-sidemuted)" }}>My sections</div>
      {!first && SECTIONS.map((x) => item(x.name, x.icon, s.filter === x.id, () => s.setFilter(s.filter === x.id ? "all" : x.id), countIn(x.id), x.id === "bio" ? "var(--sn-icon1)" : x.id === "cells" ? "var(--sn-icon2)" : "var(--sn-icon3)"))}
      <button type="button" style={{
        width: "100%", minHeight: 54, borderRadius: 18, border: "2.5px dashed var(--sn-sidedash)", background: "var(--sn-sidenew)", cursor: "pointer",
        color: "var(--sn-sideink)", fontFamily: t.body, fontSize: 16, fontWeight: 800, display: "flex", alignItems: "center", gap: 10, padding: "0 14px",
      }}><Icon name="plus" size={20} color="var(--sn-sideink)" sw={2.6} /> New section</button>
      {first && <div style={{ padding: "4px 10px", fontSize: 14.5, fontWeight: 700, color: "var(--sn-sidemuted)", lineHeight: 1.45 }}>Group decks by class or unit here, like “Unit 2: Cells”.</div>}
      <div style={{ flex: 1, minHeight: 40 }} />
      <div aria-hidden="true" style={{ position: "absolute", right: -30, bottom: -30, width: 120, height: 120, borderRadius: 999, background: "var(--sn-sidedeco)" }} />
      <button type="button" style={{ minHeight: 48, border: "none", background: "transparent", cursor: "pointer", textAlign: "left", padding: "0 12px", color: "var(--sn-sideink)", fontFamily: t.body, fontSize: 16, fontWeight: 800, position: "relative", display: "flex", alignItems: "center", gap: 10 }}><Icon name="help" size={20} color="var(--sn-sideink)" /> How it works</button>
    </div>
  );
}

function EditorialSections({ t, s, first }: { t: Theme; s: MState; first: boolean }) {
  const row = (label: string, on: boolean, onClick: () => void, num?: string) => (
    <button type="button" aria-pressed={on} onClick={onClick} style={{
      width: "100%", minHeight: 46, padding: "6px 0", border: "none", borderBottom: "1px solid " + t.line, background: "transparent", cursor: "pointer",
      textAlign: "left", display: "flex", alignItems: "baseline", gap: 12, color: on ? t.accent : t.ink, fontFamily: t.body,
    }}>
      {num && <span style={{ fontFamily: t.display, fontStyle: "italic", fontSize: 18, color: t.muted, width: 22 }}>{num}</span>}
      <span style={{ flex: 1, fontSize: 16, fontWeight: on ? 700 : 500 }}>{label}</span>
      {on && <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: t.accent }} />}
    </button>
  );
  return (
    <div style={{ padding: "34px 28px", borderRight: "1px solid " + t.line, display: "flex", flexDirection: "column", background: t.side }}>
      <div style={{ fontFamily: t.display, fontSize: 30, color: t.ink, letterSpacing: 0.2 }}>Homeroom</div>
      <div style={{ fontSize: 12, letterSpacing: 1.6, textTransform: "uppercase", color: t.muted, marginTop: 2 }}>Lesson slides, with sources</div>
      <div style={{ marginTop: 40, fontSize: 12, letterSpacing: 1.8, textTransform: "uppercase", color: t.muted, fontWeight: 700 }}>Sections</div>
      <div style={{ marginTop: 8 }}>
        {!first && row("All decks", s.filter === "all", () => s.setFilter("all"), "00")}
        {!first && SECTIONS.map((x, i) => row(x.name, s.filter === x.id, () => s.setFilter(s.filter === x.id ? "all" : x.id), "0" + (i + 1)))}
        <button type="button" style={{ minHeight: 46, marginTop: 6, padding: 0, border: "none", background: "transparent", cursor: "pointer", color: t.accent, fontFamily: t.body, fontSize: 15.5, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Icon name="plus" size={17} color={t.accent} /> New section
        </button>
      </div>
      {first && <div style={{ marginTop: 8, fontFamily: t.display, fontStyle: "italic", fontSize: 19, color: t.muted, lineHeight: 1.4 }}>Your classes and units will be listed here.</div>}
      <div style={{ flex: 1, minHeight: 40 }} />
      <a href="#how" onClick={(e) => e.preventDefault()} style={{ color: t.muted, fontSize: 15, minHeight: 44, display: "inline-flex", alignItems: "center", fontFamily: t.body }}>How it works</a>
    </div>
  );
}

function countIn(id: string) {
  return ITEMS.filter((x) => x.section === id).length;
}

/* ---------- cards ---------- */

function DayChips({ t, item }: { t: Theme; item: Item }) {
  const n = item.days ?? 5;
  const paper = t.dir === "A";
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {DAYS.slice(0, n).map((d, i) => {
        const isNext = item.nextDay === i + 1;
        const done = item.nextDay !== undefined && i + 1 < item.nextDay;
        return (
          <span key={d} style={{
            minWidth: 44, textAlign: "center", padding: paper ? "2px 9px" : "5px 10px",
            borderRadius: paper ? 3 : t.dir === "B" ? 12 : 999,
            fontSize: paper ? 18 : 13, fontWeight: 700,
            fontFamily: paper ? t.hand : t.body,
            border: paper ? "1.5px solid " + (isNext ? t.primary : "#B8A582") : "none",
            background: isNext ? t.primary : done ? t.surfaceAlt : t.dir === "B" ? "var(--sn-soft)" : "#EFE9DD",
            color: isNext ? t.primaryInk : t.ink,
          }}>{done && !paper ? <Icon name="check" size={12} color={t.ink} sw={2.6} /> : null}{done && !paper ? " " : ""}{d}{isNext ? " · next" : ""}</span>
        );
      })}
    </div>
  );
}

function DeckCard({ t, item, index }: { t: Theme; item: Item; index: number }) {
  const sec = SECTIONS.find((x) => x.id === item.section);
  const week = item.kind === "week";
  const paper = t.dir === "A";
  const sunny = t.dir === "B";
  const edit = t.dir === "C";
  const tilt = paper ? [-1.4, 1.1, -0.8, 1.5, -1.2, 0.9][index % 6] : 0;

  const thumb = (
    <div style={{ position: "relative", width: week && !edit ? "100%" : undefined, alignSelf: "stretch", aspectRatio: week && !edit ? undefined : "16 / 9", minHeight: week && !edit ? 190 : undefined, background: t.surfaceAlt, overflow: "hidden", borderRadius: sunny ? 16 : 0 }}>
      {week ? (
        <div style={{ position: "absolute", inset: 0 }}>
          <div style={{ position: "absolute", left: 30, top: 28, right: 12, bottom: 12, borderRadius: 6, overflow: "hidden", opacity: 0.6, boxShadow: "0 2px 6px rgba(60,40,20,0.15)", transform: "rotate(3deg)" }}><SlideArt kind={item.art} sketch={paper} tint={sunny} hideSun={sunny} /></div>
          <div style={{ position: "absolute", left: 20, top: 20, right: 22, bottom: 22, borderRadius: 6, overflow: "hidden", opacity: 0.85, boxShadow: "0 2px 6px rgba(60,40,20,0.15)", transform: "rotate(-2deg)" }}><SlideArt kind={item.art} sketch={paper} tint={sunny} hideSun={sunny} /></div>
          <div style={{ position: "absolute", left: 10, top: 12, right: 32, bottom: 30, borderRadius: 6, overflow: "hidden", boxShadow: "0 4px 10px rgba(60,40,20,0.18)" }}><SlideArt kind={item.art} sketch={paper} tint={sunny} hideSun={sunny} /></div>
        </div>
      ) : (
        <SlideArt kind={item.art} sketch={paper} tint={sunny} hideSun={sunny} />
      )}
    </div>
  );

  if (edit) {
    return (
      <div style={{ gridColumn: week ? "span 2" : "span 1", display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
        <div style={{ position: "relative", aspectRatio: week ? "32 / 11" : "16 / 10", borderRadius: 3, overflow: "hidden", boxShadow: t.cardShadow, background: t.surface }}>
          {week ? (
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 6, height: "100%" }}>
              <SlideArt kind={item.art} />
              <div style={{ display: "grid", gridTemplateRows: "1fr 1fr", gap: 6 }}>
                <div style={{ overflow: "hidden" }}><SlideArt kind="sun" /></div>
                <div style={{ overflow: "hidden" }}><SlideArt kind="water" /></div>
              </div>
            </div>
          ) : <SlideArt kind={item.art} />}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 11.5, letterSpacing: 1.6, textTransform: "uppercase", color: t.muted, fontWeight: 700 }}>{item.kicker}</div>
          <div style={{ fontFamily: t.display, fontSize: week ? 30 : 25, lineHeight: 1.1, color: t.ink }}>{item.title}</div>
          {week && <DayChips t={t} item={item} />}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 2 }}>
            <span style={{ color: t.muted, fontSize: 13.5 }}>{item.meta}</span>
            <CitedBadge t={t} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      position: "relative", background: paper ? "#FFFDF6" : t.surface, borderRadius: sunny ? 24 : 3,
      gridColumn: week ? "span 2" : "span 1", display: "flex", flexDirection: week ? "row" : "column",
      boxShadow: t.cardShadow, minWidth: 0, transform: "rotate(" + tilt + "deg)",
      padding: paper ? 10 : sunny ? 10 : 0, gap: paper || sunny ? 0 : 0,
      backgroundImage: paper ? "repeating-linear-gradient(to bottom, transparent 0 27px, rgba(120,160,200,0.0) 27px 28px)" : "none",
    }}>
      {paper && <Tape color={sec?.tape ?? "rgba(200,190,170,0.6)"} rotate={index % 2 === 0 ? -6 : 5} width={70} top={-11} left={week ? 60 : "50%"} />}
      <div style={{ display: "flex", flexDirection: week ? "row" : "column", flex: 1, minWidth: 0, gap: 0 }}>
        <div style={{ flex: week ? "0 0 44%" : "0 0 auto", display: "flex", minWidth: 0 }}>{thumb}</div>
        <div style={{ padding: sunny ? "14px 10px 8px" : 12, display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: t.muted, fontSize: paper ? 18 : 13.5, fontFamily: paper ? t.hand : t.body, fontWeight: 700 }}>
            {sunny ? <Icon name={sec?.icon ?? "folder"} size={17} color={t.muted} /> : <span style={{ width: 10, height: 10, borderRadius: 3, background: sec?.block }} />}
            {SECTION_NAME[item.section]}
          </div>
          <div style={{ fontSize: paper ? 27 : 18, fontWeight: paper ? 700 : 800, color: t.ink, lineHeight: paper ? 1.05 : 1.3, fontFamily: paper ? t.hand : t.body }}>{item.title}</div>
          {week && (
            <>
              <div style={{ fontSize: paper ? 18 : 13.5, color: t.muted, fontFamily: paper ? t.hand : t.body, fontWeight: 600 }}>Week · {item.days} linked day decks</div>
              <DayChips t={t} item={item} />
            </>
          )}
          <div style={{ marginTop: "auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
            <span style={{ color: t.muted, fontSize: paper ? 17 : 13, fontFamily: paper ? t.hand : t.body }}>{item.meta}</span>
            <CitedBadge t={t} />
          </div>
        </div>
      </div>
    </div>
  );
}

function ContinueCard({ t }: { t: Theme }) {
  const paper = t.dir === "A";
  const sunny = t.dir === "B";
  const edit = t.dir === "C";
  return (
    <div style={{
      position: "relative", display: "flex", gap: 22, alignItems: "center", flexWrap: "wrap",
      padding: sunny ? 22 : edit ? 26 : 22, marginTop: 30,
      borderRadius: sunny ? 28 : paper ? 4 : 8,
      background: paper ? "#FFFDF6" : sunny ? "var(--sn-accentsoft)" : "#1F4A38",
      boxShadow: paper ? t.cardShadow : sunny ? "0 6px 0 var(--sn-accentdeep), 0 16px 30px rgba(20,40,60,0.14)" : "0 18px 40px rgba(31,74,56,0.25)",
      transform: paper ? "rotate(-0.6deg)" : "none",
      color: edit ? "#FBF8F2" : t.ink,
    }}>
      {paper && <Tape color="rgba(250, 190, 140, 0.85)" rotate={-8} width={90} top={-12} left={70} />}
      <div style={{ width: edit ? 220 : 170, aspectRatio: "16 / 9", borderRadius: sunny ? 18 : 4, overflow: "hidden", flex: "0 0 auto", boxShadow: "0 4px 12px rgba(40,30,15,0.18)", transform: paper ? "rotate(1.5deg)" : "none" }}>
        <SlideArt kind="leaf" sketch={paper} tint={sunny} hideSun={sunny} />
      </div>
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <div style={{
          fontSize: paper ? 22 : 12.5, fontWeight: paper ? 700 : 800, letterSpacing: paper ? 0 : 1.4, textTransform: paper ? "none" : "uppercase",
          color: paper ? t.primary : sunny ? "var(--sn-accentink)" : "#CFE3D6", fontFamily: paper ? t.hand : t.body,
        }}>{paper ? <><Icon name="back" size={20} color={t.primary} /> Continue this week's plan</> : "Continue this week's plan"}</div>
        <div style={{ fontFamily: t.display, fontSize: paper ? 36 : edit ? 38 : 26, fontWeight: sunny ? 900 : paper ? 700 : 400, marginTop: 4, lineHeight: 1.1 }}>Photosynthesis week</div>
        <div style={{ fontSize: paper ? 22 : 16, marginTop: 6, fontFamily: paper ? t.hand : t.body, fontWeight: 600, color: edit ? "#E6EFE9" : t.ink }}>Day 3 of 5 · next up: <strong>Wednesday</strong> · Biology 3rd period</div>
        <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
          {DAYS.map((d, i) => (
            <span key={d} title={d} style={{ width: 40, height: 9, borderRadius: 999, background: i < 2 ? (edit ? "#9CC4AC" : t.accent) : i === 2 ? (edit ? "#F2C14E" : t.primary) : edit ? "rgba(255,255,255,0.25)" : "rgba(255,255,255,0.8)" }} />
          ))}
        </div>
      </div>
      <button type="button" style={{
        minHeight: 54, padding: "0 24px", cursor: "pointer", border: "none",
        borderRadius: sunny ? 18 : paper ? 8 : 999,
        background: edit ? "#F2C14E" : t.primary, color: edit ? "#26201A" : t.primaryInk,
        boxShadow: sunny ? "0 4px 0 var(--sn-primarydeep)" : paper ? "0 3px 0 #8C331D" : "none",
        fontSize: paper ? 24 : 16.5, fontWeight: paper ? 700 : 800, fontFamily: paper ? t.hand : t.body,
        display: "inline-flex", alignItems: "center", gap: 8,
      }}>
        Open Wednesday <Icon name="arrow" size={18} color={edit ? "#26201A" : t.primaryInk} />
      </button>
    </div>
  );
}

function FirstVisitBelow({ t }: { t: Theme }) {
  const paper = t.dir === "A";
  const sunny = t.dir === "B";
  const edit = t.dir === "C";
  const steps = [
    { n: 1, title: "Add your topic and sources", detail: "Type a topic, or paste links and PDFs." },
    { n: 2, title: "We draft cited slides", detail: "Every slide shows where its facts and images came from." },
    { n: 3, title: "Edit and export PDF", detail: "Adjust any slide, then download the deck." },
  ];
  return (
    <div style={{ marginTop: 30 }}>
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        {paper && <span style={{ fontFamily: t.hand, fontSize: 21, color: t.muted, transform: "rotate(-2deg)" }}>not sure yet?</span>}
        <button type="button" style={{
          minHeight: 52, padding: "0 26px", cursor: "pointer",
          borderRadius: sunny ? 18 : paper ? 6 : 999,
          border: paper ? "2px solid #6B5A45" : sunny ? "none" : "1.5px solid " + t.accent,
          background: sunny ? "var(--sn-segon)" : "transparent", color: sunny ? "var(--sn-segonink)" : paper ? t.ink : t.accent,
          boxShadow: sunny ? "0 4px 0 var(--sn-segshadow)" : "none",
          fontSize: paper ? 24 : 16.5, fontWeight: paper ? 700 : 800, fontFamily: paper ? t.hand : t.body,
          display: "inline-flex", alignItems: "center", gap: 8,
        }}>
          <Icon name="play" size={18} color={sunny ? "var(--sn-segonink)" : paper ? t.ink : t.accent} /> Try a sample lesson
        </button>
      </div>
      <div style={{ marginTop: 10, textAlign: "center", color: t.muted, fontSize: paper ? 19 : 14, fontFamily: paper ? t.hand : t.body, fontWeight: 600 }}>See a 3-day photosynthesis lesson built for you</div>

      <div style={{ marginTop: 40, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: sunny ? 16 : 22 }}>
        {steps.map((st) => (
          <div key={st.n} style={{
            display: "flex", gap: 14, alignItems: "flex-start", textAlign: "left",
            padding: sunny ? 16 : edit ? "16px 0 0" : 6,
            borderTop: edit ? "1px solid " + t.ink : "none",
            background: sunny ? "var(--sn-surface)" : "transparent", borderRadius: sunny ? 20 : 0,
            boxShadow: sunny ? "0 4px 0 rgba(160,110,10,0.10)" : "none",
          }}>
            {edit ? (
              <span style={{ fontFamily: t.display, fontStyle: "italic", fontSize: 34, color: t.accent, lineHeight: 1 }}>{["I", "II", "III"][st.n - 1]}</span>
            ) : (
              <span style={{
                width: sunny ? 40 : 36, height: sunny ? 40 : 36, borderRadius: 999, flex: "0 0 auto", display: "inline-flex", alignItems: "center", justifyContent: "center",
                background: sunny ? ["var(--sn-step1)", "var(--sn-step2)", "var(--sn-step3)"][st.n - 1] : "transparent",
                border: paper ? "2px solid #6B5A45" : "none",
                color: paper ? t.ink : sunny ? "var(--sn-stepink)" : "#2E2419", fontWeight: 800, fontSize: paper ? 22 : 16, fontFamily: paper ? t.hand : t.body,
              }}>{st.n}</span>
            )}
            <div>
              <div style={{ fontSize: paper ? 23 : edit ? 20 : 16.5, fontWeight: paper ? 700 : edit ? 400 : 800, color: t.ink, fontFamily: paper || edit ? t.display : t.body, lineHeight: 1.2 }}>{st.title}</div>
              <div style={{ fontSize: paper ? 18 : 14, color: t.muted, marginTop: 3, lineHeight: 1.45, fontFamily: paper ? t.hand : t.body, fontWeight: 500 }}>{st.detail}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 22, textAlign: "center" }}>
        <a href="#how-it-works" onClick={(e) => e.preventDefault()} style={{ color: t.accent, fontSize: paper ? 21 : 15, fontWeight: 700, minHeight: 44, display: "inline-flex", alignItems: "center", fontFamily: paper ? t.hand : t.body, textDecoration: "underline", textUnderlineOffset: 4 }}>How it works</a>
      </div>
    </div>
  );
}

function RecentGrid({ t, s }: { t: Theme; s: MState }) {
  const items = ITEMS.filter((x) => s.filter === "all" || x.section === s.filter);
  const title = s.filter === "all" ? "Recent decks" : SECTION_NAME[s.filter];
  const paper = t.dir === "A";
  const edit = t.dir === "C";
  return (
    <div style={{ marginTop: 40 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: paper ? 22 : 18, flexWrap: "wrap", borderBottom: edit ? "1px solid " + t.line : "none", paddingBottom: edit ? 10 : 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontFamily: t.display, fontSize: paper ? 34 : edit ? 34 : 24, fontWeight: t.dir === "B" ? 900 : paper ? 700 : 400, color: t.ink }}>{title}</div>
          {paper && <Doodle kind="underline" color={t.primary} size={26} />}
        </div>
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          {s.filter !== "all" && (
            <button type="button" onClick={() => s.setFilter("all")} style={{ minHeight: 44, border: "none", background: "transparent", color: t.accent, fontSize: paper ? 20 : 14.5, fontWeight: 700, cursor: "pointer", fontFamily: paper ? t.hand : t.body }}>Show all decks</button>
          )}
          <a href="#how" onClick={(e) => e.preventDefault()} style={{ color: t.muted, fontSize: paper ? 19 : 14, minHeight: 44, display: "inline-flex", alignItems: "center", fontFamily: paper ? t.hand : t.body }}>How it works</a>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(" + (edit ? 230 : 220) + "px, 1fr))", gridAutoFlow: "dense", gap: edit ? 34 : 24, rowGap: edit ? 40 : 30 }}>
        {items.map((it, i) => <DeckCard key={it.id} t={t} item={it} index={i} />)}
      </div>
    </div>
  );
}

/* ---------- directions ---------- */

function Mockup({ dir, visit, palette }: { dir: Dir; visit: Visit; palette: PaletteId }) {
  const t: Theme = dir === "B" ? SUNNY_VARS_THEME : THEMES[dir];
  const [mode, setMode] = useState<Mode>("week");
  const [days, setDays] = useState(5);
  const [more, setMore] = useState(visit === "returning");
  const [saveTo, setSaveTo] = useState("none");
  const [onlyMine, setOnlyMine] = useState(true);
  const [topic, setTopic] = useState("");
  const [filter, setFilter] = useState("all");
  const [manual, setManual] = useState(false);
  const [manualStep, setManualStep] = useState<"form" | "preview">("form");
  const [ctx, setCtx] = useState<LessonCtx>(EMPTY_CTX);
  const [ctxSkipped, setCtxSkipped] = useState(false);
  const [minutes, setMinutes] = useState(45);
  const s: MState = { mode, setMode, days, setDays, more, setMore, saveTo, setSaveTo, onlyMine, setOnlyMine, topic, setTopic, filter, setFilter, manual, setManual, minutes, setMinutes, manualStep, setManualStep, ctx, setCtx, ctxSkipped, setCtxSkipped };
  const first = visit === "first";

  const frame: CSSProperties = {
    background: t.bg, backgroundImage: t.bgImage, color: t.ink, borderRadius: 18, overflow: "hidden",
    fontFamily: t.body, boxShadow: "0 10px 40px rgba(60,40,20,0.16)", position: "relative",
  };

  if (dir === "A") {
    return (
      <div className="hm" style={frame}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 32px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 6, background: t.primary, color: t.primaryInk, display: "inline-flex", alignItems: "center", justifyContent: "center", transform: "rotate(-6deg)", boxShadow: "0 3px 0 #8C331D" }}><Icon name="pencil" size={20} color={t.primaryInk} /></span>
            <span style={{ fontFamily: t.hand, fontSize: 34, fontWeight: 700, color: t.ink }}>Homeroom</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <a href="#how" onClick={(e) => e.preventDefault()} style={{ color: t.muted, fontSize: 21, fontFamily: t.hand, fontWeight: 600, minHeight: 44, display: "inline-flex", alignItems: "center" }}>How it works</a>
            {!first && <span style={{ fontFamily: t.hand, fontSize: 22, color: t.ink, padding: "4px 14px", background: "rgba(170,190,230,0.6)", transform: "rotate(2deg)", clipPath: "polygon(2% 0, 98% 3%, 100% 50%, 97% 100%, 3% 97%, 0 48%)" }}>Ana's planner</span>}
          </div>
        </div>
        <div style={{ padding: "26px 32px 44px" }}>
          <div style={{ maxWidth: 760, margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: 26, position: "relative" }}>
              <div style={{ fontFamily: t.hand, fontSize: 56, fontWeight: 700, color: t.ink, lineHeight: 1.05 }}>{first ? "Let's plan your next lesson" : "Welcome back, Ana!"}</div>
              <div style={{ display: "flex", justifyContent: "center", marginTop: -4 }}><Doodle kind="underline" color={t.primary} size={40} /></div>
              <div style={{ fontSize: 17.5, color: t.muted, marginTop: 8, fontWeight: 600 }}>{first ? "Jot down a topic or drop in your notes. We'll turn it into cited slides." : "Your notebook is right where you left it."}</div>
              <span style={{ position: "absolute", right: 10, top: -6 }}><Doodle kind="star" color="#C98A2B" size={34} /></span>
            </div>
            <BuildBox t={t} s={s} />
            {!first && <ContinueCard t={t} />}
            <PaperSections t={t} s={s} first={first} />
            {first ? <FirstVisitBelow t={t} /> : <RecentGrid t={t} s={s} />}
          </div>
        </div>
      </div>
    );
  }

  if (dir === "B") {
    const pal = PALETTES.find((x) => x.id === palette) ?? PALETTES[0];
    return (
      <div style={paletteVars(pal)}>
      <div className="hm hmS" style={frame}>
        <div className="hm-shell" style={{ display: "grid", gridTemplateColumns: "minmax(230px, 270px) 1fr", minHeight: 680 }}>
          <SunnySections t={t} s={s} first={first} />
          <div style={{ padding: "30px 34px 40px", minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 24, flexWrap: "wrap" }}>
              <span aria-hidden="true" style={{ width: 64, height: 64, borderRadius: 22, background: "var(--sn-segbg)", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto" }}><Icon name="wave" size={38} color="var(--sn-segonink)" sw={1.8} /></span>
              <div>
                <div style={{ fontSize: 36, fontWeight: 900, color: "var(--sn-bgink)", letterSpacing: -0.6, lineHeight: 1.1 }}>
                  {first ? "Hi there! What are we teaching today?" : "Good afternoon, Ana. What are we teaching today?"}
                </div>
                <div style={{ fontSize: 17, color: "var(--sn-bgmuted)", marginTop: 6, fontWeight: 700 }}>{first ? "Tell us the topic and we'll draft the slides, with sources on every one." : "Photosynthesis picks up again on Wednesday."}</div>
              </div>
            </div>
            <div style={{ maxWidth: 860 }}><BuildBox t={t} s={s} /></div>
            {!first && <ContinueCard t={t} />}
            {first ? <FirstVisitBelow t={t} /> : <RecentGrid t={t} s={s} />}
          </div>
        </div>
      </div>
      </div>
    );
  }

  return (
    <div className="hm hmC" style={frame}>
      <div className="hm-shell" style={{ display: "grid", gridTemplateColumns: "minmax(220px, 260px) 1fr", minHeight: 700 }}>
        <EditorialSections t={t} s={s} first={first} />
        <div style={{ padding: "44px 52px 52px", minWidth: 0 }}>
          <div style={{ maxWidth: 820 }}>
            <div style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: t.muted, fontWeight: 700 }}>{first ? "Issue Nº 1 · Your first lesson" : "Tuesday · Week of Dec 14"}</div>
            <div style={{ fontFamily: t.display, fontSize: 58, lineHeight: 1.02, color: t.ink, marginTop: 10, letterSpacing: -0.5 }}>
              {first ? <>What are you <em>teaching</em> this week?</> : <>Good afternoon, <em>Ana</em>.</>}
            </div>
            <div style={{ fontSize: 17, color: t.muted, marginTop: 12, maxWidth: 560, lineHeight: 1.5 }}>
              {first ? "Start with a topic, a link or a PDF. Homeroom drafts one deck or a whole week, with every source cited." : "A quiet desk for your next lesson. Photosynthesis continues on Wednesday."}
            </div>
            <div style={{ marginTop: 30 }}><BuildBox t={t} s={s} /></div>
          </div>
          {!first && <ContinueCard t={t} />}
          {first ? <FirstVisitBelow t={t} /> : <RecentGrid t={t} s={s} />}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [dir, setDir] = useState<Dir>("A");
  const [visit, setVisit] = useState<Visit>("first");
  const [palette, setPalette] = useState<PaletteId>("current");
  const d = DIRECTIONS.find((x) => x.id === dir) ?? DIRECTIONS[0];
  return (
    <Page title="Homeroom home screen: three warm design directions" summary="Three warm, handcrafted directions for the first page a teacher sees. Switch directions and between a first visit and a returning teacher." width="full">
      <style>{FONT_CSS}</style>
      <Section
        id="mockups"
        heading={d.tab}
        actions={
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Segmented<Dir> value={dir} onChange={setDir} options={DIRECTIONS.map((x) => ({ value: x.id, label: x.tab }))} />
            <Segmented<Visit> value={visit} onChange={setVisit} options={[{ value: "first", label: "First visit" }, { value: "returning", label: "Returning teacher" }]} />
          </div>
        }
      >
        <Text>Inside each mockup you can switch One deck / A week, pick the number of days, open More options, and click a section to filter the decks.</Text>
        {dir === "B" && <PaletteSwitcher value={palette} onChange={setPalette} />}
        <Mockup key={dir + visit} dir={dir} visit={visit} palette={palette} />
        <div style={{ color: theme.text.secondary, fontSize: 14, lineHeight: 1.5 }}>
          <strong style={{ color: theme.text.primary }}>Tradeoff:</strong> {d.tradeoff} <strong style={{ color: theme.text.primary }}>Best for:</strong> {d.best}
        </div>
      </Section>
      <Section id="compare" heading="Comparing the directions">
        <Table
          columns={["Direction", "Art direction", "Tradeoff"]}
          rows={[
            [DIRECTIONS[0].tab, "Cream paper texture, notebook build box, index-card decks, Caveat handwriting for headings, washi-tape section labels, pencil doodles.", DIRECTIONS[0].tradeoff],
            [DIRECTIONS[1].tab, "Bold yellow, coral and teal color blocks, chunky rounded shapes, simple line icons for sections, big personal greeting, Nunito type.", DIRECTIONS[1].tradeoff],
            [DIRECTIONS[2].tab, "Warm neutrals with deep green, Instrument Serif headlines, generous whitespace, magazine-style deck cards with large thumbnails.", DIRECTIONS[2].tradeoff],
          ]}
        />
      </Section>
    </Page>
  );
}
