Canvas "Homeroom deck page: slide editor" (https://cursor.com/canvas/store-02abf431-7579-41c9-b6cd-2c203b009649/d7d0a241-d708-4400-ba6d-a5e06e7f4569):

import { Page, Section, Text, Button, Fragment, useState, useEffect, useRef, useGrokTheme, type CSSProperties, type ChangeEvent, type ReactNode } from "grok/canvas";

type OptId = "A" | "B" | "C";
type PalId = "garden" | "current" | "ocean" | "berry" | "chalk";
type ImgType = "open" | "doc" | "ai" | "own" | "empty";
type ArtKey = "xsection" | "chloroplast" | "lightrx" | "calvin" | "lab";
type Img = { type: ImgType; art: ArtKey; desc: string; credit?: string };
type ImgPick = { sel: boolean; onPick: () => void } | null;
type SlideMenu = { id: string; x: number; y: number } | null;
type ImgSource = "open" | "ai";
type ImgTile = { id: string; kind: "open" | "ai"; art: ArtKey; credit: string; source: string };
type SlideKind = "title" | "bullets" | "question" | "image";
type Slide = { id: string; kind: SlideKind; title: string; sub?: string; bullets: string[]; img?: Img; notes: string };
type AnimPreset = "appear" | "fade" | "build" | "highlight";
type AnimEl = { key: string; label: string };
type Anim = { preset: AnimPreset; desc: string; order: string[]; steps: AnimStep[] };
type PlayState = { id: string; step: number; playing: boolean; auto: boolean } | null;
type PresentState = { idx: number; group: number; animate: boolean; marked: string[] } | null;
type AnimEffect = "appear" | "fadein" | "flyin" | "zoomin" | "wipe" | "spin" | "disappear" | "fadeout";
type AnimDir = "left" | "right" | "top" | "bottom";
type AnimTrigger = "click" | "with" | "after";
type AnimSpeed = "fast" | "medium" | "slow";
type AnimStep = { key: string; effect: AnimEffect; dir: AnimDir; trigger: AnimTrigger; speed: AnimSpeed; delay: number };

const EFFECTS: { id: AnimEffect; label: string; dir: boolean }[] = [
  { id: "appear", label: "Appear", dir: false },
  { id: "fadein", label: "Fade in", dir: false },
  { id: "flyin", label: "Fly in", dir: true },
  { id: "zoomin", label: "Zoom in", dir: false },
  { id: "wipe", label: "Wipe", dir: true },
  { id: "spin", label: "Spin", dir: false },
  { id: "disappear", label: "Disappear", dir: false },
  { id: "fadeout", label: "Fade out", dir: false },
];
const DIRS: { id: AnimDir; label: string }[] = [{ id: "left", label: "From left" }, { id: "right", label: "From right" }, { id: "top", label: "From top" }, { id: "bottom", label: "From bottom" }];
const TRIGGERS: { id: AnimTrigger; label: string }[] = [{ id: "click", label: "On click" }, { id: "with", label: "With previous" }, { id: "after", label: "After previous" }];
const SPEEDS: { id: AnimSpeed; label: string; ms: number }[] = [{ id: "fast", label: "Fast", ms: 350 }, { id: "medium", label: "Medium", ms: 650 }, { id: "slow", label: "Slow", ms: 1100 }];
const isExit = (e: AnimEffect) => e === "disappear" || e === "fadeout";
const speedMs = (s: AnimSpeed) => (SPEEDS.find((x) => x.id === s) || SPEEDS[1]).ms;

function mkStep(key: string, effect: AnimEffect, trigger: AnimTrigger, dir: AnimDir = "left", speed: AnimSpeed = "medium"): AnimStep {
  return { key, effect, dir, trigger, speed, delay: 0 };
}
function presetSteps(preset: AnimPreset, keys: string[]): AnimStep[] {
  return keys.map((k, i) => {
    const trig: AnimTrigger = i === 0 ? "with" : "click";
    if (preset === "fade") return mkStep(k, "fadein", trig);
    if (preset === "build") return mkStep(k, "wipe", trig, "left");
    if (preset === "highlight") return mkStep(k, "zoomin", trig);
    return mkStep(k, "appear", trig);
  });
}
const SAMPLE_STEPS: AnimStep[] = [
  mkStep("title", "appear", "with"),
  mkStep("b0", "fadein", "click"),
  mkStep("b1", "flyin", "click", "left"),
  mkStep("b2", "flyin", "click", "left"),
  mkStep("img", "zoomin", "click"),
];

type Timed = { step: AnimStep; group: number; start: number; dur: number };
function timeline(steps: AnimStep[]): { items: Timed[]; groups: number; groupStart: number[]; groupEnd: number[] } {
  const items: Timed[] = [];
  let group = -1;
  let prevStart = 0;
  let prevEnd = 0;
  let cursor = 0;
  steps.forEach((st, i) => {
    const dur = st.effect === "appear" || st.effect === "disappear" ? 0 : speedMs(st.speed);
    let start: number;
    if (i === 0 || st.trigger === "click") { group += 1; start = st.delay; cursor = start; }
    else if (st.trigger === "with") start = prevStart + st.delay;
    else start = prevEnd + st.delay;
    items.push({ step: st, group, start, dur });
    prevStart = start;
    prevEnd = start + dur;
  });
  const groups = group + 1;
  const groupStart: number[] = [];
  const groupEnd: number[] = [];
  for (let g = 0; g < groups; g++) {
    const its = items.filter((x) => x.group === g);
    groupStart.push(Math.min(...its.map((x) => x.start)));
    groupEnd.push(Math.max(...its.map((x) => x.start + x.dur)));
  }
  return { items, groups, groupStart, groupEnd };
}
function generateSteps(text: string, els: AnimEl[]): { steps: AnimStep[]; note: string | null } {
  const t = text.toLowerCase();
  const keys = els.map((e) => e.key);
  let note: string | null = null;
  const unsupported: [RegExp, string, AnimEffect][] = [
    [/bounce/, "Bounce", "zoomin"],
    [/pulse|grow|shrink/, "Pulse", "zoomin"],
    [/shake|wobble|teeter/, "Shake", "spin"],
    [/flash|blink/, "Flash", "fadein"],
    [/colou?r|recolou?r/, "Color change", "fadein"],
    [/typewriter/, "Typewriter", "wipe"],
  ];
  for (const [re, name, to] of unsupported) if (re.test(t)) { note = name + " isn't available. Using " + (EFFECTS.find((e) => e.id === to) || EFFECTS[0]).label + " instead"; if (to === "zoomin" || to === "spin" || to === "fadein" || to === "wipe") { return { steps: keys.map((k, i) => mkStep(k, to, i === 0 ? "with" : "click")), note }; } }
  if (/photosynthesis|stage|reveal/.test(t) && keys.indexOf("b0") >= 0) {
    const steps = SAMPLE_STEPS.filter((s) => keys.indexOf(s.key) >= 0);
    keys.filter((k) => !steps.some((s) => s.key === k)).forEach((k) => steps.push(mkStep(k, "fadein", "click")));
    return { steps, note };
  }
  let effect: AnimEffect = "fadein";
  let dir: AnimDir = "left";
  if (/fly|slide/.test(t)) { effect = "flyin"; if (/right/.test(t)) dir = "right"; else if (/top|above/.test(t)) dir = "top"; else if (/bottom|below/.test(t)) dir = "bottom"; }
  else if (/zoom/.test(t)) effect = "zoomin";
  else if (/wipe/.test(t)) { effect = "wipe"; if (/right/.test(t)) dir = "right"; }
  else if (/spin|rotate/.test(t)) effect = "spin";
  else if (/appear/.test(t)) effect = "appear";
  const together = /together|all at once|same time/.test(t);
  const after = /after previous|one after|automatically/.test(t);
  return { steps: keys.map((k, i) => mkStep(k, effect, i === 0 ? "with" : together ? "with" : after ? "after" : "click", dir)), note };
}
type ExportAnim = "final" | "steps";
type BoxPick = { sel: string[]; onPick: (k: string, shift: boolean) => void };
type HlSel = { text: string; box: string } | null;
type RegenScope = { kind: "highlight"; text: string; box: string } | { kind: "boxes"; keys: string[] } | { kind: "slides"; ids: string[] } | { kind: "slide" };

const strip = (t: string) => t.replace(/\s*\[\d+\]/g, "");
function getBox(s: Slide, k: string): string {
  if (k === "title") return s.title;
  if (k === "sub") return s.sub ?? "";
  if (k === "cap") return creditInfo(s.img).text;
  if (k.charAt(0) === "b") return s.bullets[parseInt(k.slice(1), 10)] ?? "";
  return "";
}
function setBoxPatch(s: Slide, k: string, t: string): Partial<Slide> {
  if (k === "title") return { title: t };
  if (k === "sub") return { sub: t };
  if (k.charAt(0) === "b") { const i = parseInt(k.slice(1), 10); return { bullets: s.bullets.map((b, j) => (j === i ? t : b)) }; }
  return {};
}
const BOX_REWRITES: Record<string, string> = {
  "s1:title": "Inside a leaf: where sunlight turns into sugar",
  "s1:sub": "Biology, Day 2: a closer look",
  "s2:title": "Today's goals",
  "s2:b0": "Find the parts of a leaf that do photosynthesis",
  "s2:b1": "Explain how chloroplasts use light",
  "s2:b2": "Describe the two stages: light reactions and making sugar",
  "s3:title": "A big tree is mostly made of... what?",
  "s4:title": "Looking closely at a leaf",
  "s4:b0": "Tiny pores called stomata let CO2 in and water vapor out",
  "s4:b1": "Most chloroplasts sit in the palisade cells",
  "s4:b2": "Veins bring water in and carry sugar out",
  "s5:title": "The chloroplast: a tiny solar panel",
  "s5:b0": "Thylakoids are stacked like pancakes; each stack is a granum",
  "s5:b1": "Chlorophyll catches red and blue light",
  "s5:b2": "The stroma is the fluid around the stacks",
  "s6:title": "Stage 1: Catching the light",
  "s6:b0": "Sunlight splits water molecules",
  "s6:b1": "Oxygen floats away. You breathe it!",
  "s6:b2": "The leftover energy is saved as ATP and NADPH",
};
function rewriteBox(s: Slide, k: string): string {
  const hit = BOX_REWRITES[s.id + ":" + k];
  if (hit) return hit;
  const t = strip(getBox(s, k)).trim();
  return t.charAt(0).toUpperCase() + t.slice(1).replace(/\.$/, "") + (t.endsWith("?") ? "" : "");
}
const WORD_SWAPS: [RegExp, string][] = [
  [/\bwhere light becomes sugar\b/i, "where sunlight turns into sugar"],
  [/\bmost of its mass\b/i, "most of its weight"],
  [/\bup close\b/i, "close up"],
  [/\bsolar panel\b/i, "solar panel (it catches light)"],
  [/\bwater vapor out\b/i, "water vapor back out"],
  [/\bhold most of the chloroplasts\b/i, "hold most of the chloroplasts, the green parts"],
  [/\bsplits water\b/i, "splits water into hydrogen and oxygen"],
  [/\bis released\b/i, "bubbles away"],
  [/\bwill learn\b/i, "will find out"],
  [/\blight reactions\b/i, "light-catching reactions"],
];
function rewritePhrase(t: string): string {
  for (const [re, to] of WORD_SWAPS) if (re.test(t)) return t.replace(re, to);
  return t.trim().replace(/\s+/g, " ");
}

function slideElements(s: Slide): AnimEl[] {
  const out: AnimEl[] = [{ key: "title", label: "Title: " + s.title.replace(/\s*\[\d+\]/g, "") }];
  s.bullets.forEach((b, k) => out.push({ key: "b" + k, label: b.replace(/\s*\[\d+\]/g, "") }));
  if (s.img) out.push({ key: "img", label: s.img.type === "empty" ? "Image slot" : "Image" });
  return out;
}
type StyleMode = "mine" | "suggested";
type ModalId = "export" | "suggested" | "illo" | "style" | null;
type StyleState = "none" | "review" | "set";
type ToastState = { msg: string; action?: { label: string; run: () => void } };
type IconName = "back" | "download" | "plus" | "trash" | "sparkle" | "image" | "check" | "x" | "grip" | "file" | "warn" | "chevL" | "chevR" | "chevD" | "pencil" | "notes" | "list" | "info" | "camera" | "lock" | "book" | "globe" | "grid" | "undo" | "redo" | "listBullet" | "play" | "motion" | "up" | "down" | "unlock" | "flag" | "chat" | "send";

/* ---------- palettes (Garden is the default) ---------- */

type Pal = { id: PalId; name: string; desc: string; swatches: [string, string, string]; v: Record<string, string> };

const BASE: Record<string, string> = {
  danger: "#B3261E", dangersoft: "#FBE4E0", amber: "#7A4B00", ambersoft: "#FFF0C8", scrim: "rgba(30,25,15,0.55)", focus: "#2F5E8A", onaccent: "#FFFFFF",
  slidebg: "#FFFFFF", slideink: "#2B2A22",
};

const PALS: Pal[] = [
  {
    id: "garden", name: "Garden", desc: "sage green, terracotta, cream", swatches: ["#B7C9A8", "#A8462A", "#FBF4E4"],
    v: {
      bg: "#FBF4E4", bgimg: "radial-gradient(circle at 8% 0%, #DCE6D0 0%, rgba(220,230,208,0) 40%), radial-gradient(circle at 100% 10%, #F3DCCB 0%, rgba(243,220,203,0) 36%)",
      surface: "#FFFDF8", soft: "#EEF2E6", ink: "#2B2A22", muted: "#5C5A4C", border: "#CFC6AE",
      primary: "#A8462A", primaryink: "#FFFFFF", primarydeep: "#7E321C",
      accent: "#3F6244", accentink: "#345439", accentsoft: "#E1EAD8", accentshadow: "#BDD0B0",
      segbg: "#E6EDDD", segon: "#C9D8BC", segonink: "#1F3322", segshadow: "#9DB48F",
      cardshadow: "0 6px 0 rgba(60,80,50,0.08), 0 14px 28px rgba(60,80,50,0.14)",
      slidea: "#3F6244", slideb: "#C9D8BC", slidec: "#D98A64", slidetint: "#E8EFDF",
    },
  },
  {
    id: "current", name: "Current", desc: "yellow, coral, teal", swatches: ["#FFC94A", "#C8431F", "#0E6E63"],
    v: {
      bg: "#FFF4DC", bgimg: "radial-gradient(circle at 8% 0%, #FFE3A3 0%, rgba(255,227,163,0) 38%), radial-gradient(circle at 100% 10%, #FFD2C2 0%, rgba(255,210,194,0) 34%)",
      surface: "#FFFFFF", soft: "#FFF1CF", ink: "#2E2419", muted: "#66523C", border: "#E3C78A",
      primary: "#C8431F", primaryink: "#FFFFFF", primarydeep: "#9A3014",
      accent: "#0E6E63", accentink: "#0B5A51", accentsoft: "#D8F1EC", accentshadow: "#A9D8CF",
      segbg: "#FFE9B8", segon: "#FFC02E", segonink: "#3A2606", segshadow: "#E0A010",
      cardshadow: "0 6px 0 rgba(120,80,20,0.08), 0 14px 28px rgba(140,90,20,0.14)",
      slidea: "#0E6E63", slideb: "#FFE08A", slidec: "#E0643A", slidetint: "#FFF1CF",
    },
  },
  {
    id: "ocean", name: "Ocean", desc: "navy, sky blue, sand", swatches: ["#163A5F", "#8CC8EC", "#E9D8B4"],
    v: {
      bg: "#F8F0DF", bgimg: "radial-gradient(circle at 8% 0%, #E9D8B4 0%, rgba(233,216,180,0) 40%), radial-gradient(circle at 100% 10%, #CFE8F7 0%, rgba(207,232,247,0) 36%)",
      surface: "#FFFFFF", soft: "#F1E7D2", ink: "#14283D", muted: "#4E5D6C", border: "#CDBA90",
      primary: "#163A5F", primaryink: "#FFFFFF", primarydeep: "#0C2540",
      accent: "#1B5E86", accentink: "#154C6E", accentsoft: "#D9EEF9", accentshadow: "#A9D3EA",
      segbg: "#E4EEF6", segon: "#8CC8EC", segonink: "#0C2540", segshadow: "#5FA6D1",
      cardshadow: "0 6px 0 rgba(22,58,95,0.08), 0 14px 28px rgba(22,58,95,0.14)",
      slidea: "#163A5F", slideb: "#8CC8EC", slidec: "#D9A441", slidetint: "#E8F3FA",
    },
  },
  {
    id: "berry", name: "Berry", desc: "plum, raspberry, blush", swatches: ["#5E2A5A", "#B8325E", "#F8DCE4"],
    v: {
      bg: "#FDF1F4", bgimg: "radial-gradient(circle at 8% 0%, #F8DCE4 0%, rgba(248,220,228,0) 40%), radial-gradient(circle at 100% 10%, #EAD9EC 0%, rgba(234,217,236,0) 36%)",
      surface: "#FFFFFF", soft: "#FBE7ED", ink: "#3A1E36", muted: "#6B4F66", border: "#DDB3C2",
      primary: "#B8325E", primaryink: "#FFFFFF", primarydeep: "#8C2246",
      accent: "#5E2A5A", accentink: "#5E2A5A", accentsoft: "#F3E1F0", accentshadow: "#DCBED8",
      segbg: "#F8E3EA", segon: "#F3B9CB", segonink: "#5A1530", segshadow: "#D98AA4",
      cardshadow: "0 6px 0 rgba(94,42,90,0.08), 0 14px 28px rgba(94,42,90,0.14)",
      slidea: "#5E2A5A", slideb: "#F3B9CB", slidec: "#B8325E", slidetint: "#F8E3EA",
    },
  },
  {
    id: "chalk", name: "Chalkboard", desc: "dark slate green, chalk white, mustard", swatches: ["#22382F", "#F3F1E6", "#E3B341"],
    v: {
      bg: "#22382F", bgimg: "radial-gradient(circle at 8% 0%, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0) 40%), radial-gradient(circle at 100% 10%, rgba(227,179,65,0.10) 0%, rgba(227,179,65,0) 36%)",
      surface: "#2C463B", soft: "#345144", ink: "#F3F1E6", muted: "#CFD8CC", border: "#8FA394",
      primary: "#E3B341", primaryink: "#1E2A20", primarydeep: "#A8821F",
      accent: "#F0CE78", accentink: "#F0CE78", accentsoft: "#34503F", accentshadow: "#1B2D25",
      segbg: "#1B2D25", segon: "#E3B341", segonink: "#1E2A20", segshadow: "#A8821F",
      cardshadow: "0 6px 0 rgba(0,0,0,0.22), 0 14px 28px rgba(0,0,0,0.28)",
      slidea: "#2F6A4F", slideb: "#E3B341", slidec: "#C8643C", slidetint: "#E4EBDD",
      slidebg: "#F3F1E6", slideink: "#22382F", danger: "#FF9C8F", dangersoft: "#4A2A2A", amber: "#F3D88A", ambersoft: "#4A3E1A", scrim: "rgba(8,16,12,0.65)", focus: "#F0CE78", onaccent: "#1E2A20",
    },
  },
];

function palVars(id: PalId): CSSProperties {
  const p = PALS.find((x) => x.id === id) ?? PALS[0];
  const all: Record<string, string> = { ...BASE, ...p.v };
  const out: Record<string, string> = {};
  Object.keys(all).forEach((k) => { out["--d-" + k] = all[k]; });
  return out as unknown as CSSProperties;
}

/* ---------- sources and slides ---------- */

type Source = { n: number; kind: "web" | "pdf" | "image" | "own"; name: string; detail: string };
const BASE_SOURCES: Source[] = [
  { n: 1, kind: "web", name: "USGS Water Science School: Transpiration and the water cycle", detail: "usgs.gov" },
  { n: 2, kind: "pdf", name: "Chapter 3.pdf (your upload)", detail: "Energy in living things, pp. 4 and 12" },
  { n: 3, kind: "web", name: "OpenStax Biology 2e, 8.2 The light-dependent reactions", detail: "openstax.org, CC BY 4.0" },
  { n: 4, kind: "image", name: "Leaf cross-section, Wikimedia Commons", detail: "Photo: Jane Doe, CC BY 4.0" },
  { n: 5, kind: "own", name: "lab-elodea.jpg (your own image)", detail: "Rights not verified" },
];

const INITIAL: Slide[] = [
  { id: "s1", kind: "title", title: "Inside the leaf: where light becomes sugar", sub: "Biology, Day 2", bullets: [], notes: "Welcome students back. Quick recap of Day 1: plants need light, water and carbon dioxide [3]. Today we zoom in to see where it all happens." },
  { id: "s2", kind: "bullets", title: "What we will learn today", bullets: ["Name the parts of a leaf that do photosynthesis", "Explain what chloroplasts do with light", "Describe the two stages: light reactions and sugar-making"], notes: "Read the three goals aloud, then ask students to copy one into their notebooks. The goals follow Chapter 3 of your handout [2]." },
  { id: "s3", kind: "question", title: "Where does a big tree get most of its mass?", bullets: [], notes: "Take three guesses. Many students say the soil. The surprising answer is the air: carbon dioxide [3], plus water pulled up by the roots [1]." },
  { id: "s4", kind: "bullets", title: "A leaf, up close", bullets: ["Stomata let CO2 in and water vapor out [1]", "Palisade cells hold most of the chloroplasts", "Veins carry water in and sugar out [1]"], img: { type: "open", art: "xsection", desc: "" }, notes: "Point to the stomata on the photo. Most of the water a plant takes up leaves through them as vapor [1]. Image credit: [4]." },
  { id: "s5", kind: "bullets", title: "Chloroplast: the solar panel", bullets: ["Thylakoids stack like pancakes (grana) [2]", "Chlorophyll absorbs red and blue light [3]", "The fluid around them is the stroma"], img: { type: "doc", art: "chloroplast", desc: "" }, notes: "Use the figure from your handout, page 12 [2]. Chlorophyll reflects green light, which is why leaves look green [3]." },
  { id: "s6", kind: "bullets", title: "Stage 1: Light reactions", bullets: ["Light energy splits water", "Oxygen is released [3]", "Energy is stored in ATP and NADPH [3]"], img: { type: "ai", art: "lightrx", desc: "Simple diagram: sunlight hits a leaf, water splits, oxygen bubbles out" }, notes: "Keep it simple: light in, oxygen out, energy carriers made [3]. Remind students the illustration is a sketch, not a textbook figure." },
  { id: "s7", kind: "bullets", title: "Key words", bullets: ["Chlorophyll: the green pigment that catches light", "Stomata: tiny pores in the leaf", "Stroma: the fluid inside a chloroplast", "Glucose: the sugar the plant builds"], notes: "Students add these to the glossary on page 4 of the Chapter 3 handout [2]." },
  { id: "s8", kind: "bullets", title: "Stage 2: Making sugar", bullets: ["Carbon dioxide enters through the stomata [1]", "The Calvin cycle builds glucose [3]", "Sugar travels to the rest of the plant"], img: { type: "empty", art: "calvin", desc: "Simple diagram of the Calvin cycle: CO2 in, glucose out, arrows labeled ATP and NADPH" }, notes: "Do not go deep into the enzymes. The big idea is carbon from the air ends up in sugar [3]." },
  { id: "s9", kind: "image", title: "Our lab: bubbles from Elodea", bullets: [], img: { type: "own", art: "lab", desc: "" }, notes: "Show your photo from last week's Elodea experiment. The bubbles are oxygen from the light reactions [5]." },
  { id: "s10", kind: "bullets", title: "What speeds it up or slows it down?", bullets: ["More light means faster, up to a limit [3]", "Too little water closes the stomata [1]", "Cold slows the chemistry down"], notes: "Link back to the stomata: when they close to save water, less CO2 gets in [1]. Rates and limits are in the OpenStax chapter [3]." },
  { id: "s11", kind: "question", title: "Think, pair, share: what happens to a plant kept in the dark for a week?", bullets: [], notes: "Give pairs two minutes. Listen for: no light means no energy carriers, so no sugar [3]." },
  { id: "s12", kind: "bullets", title: "Recap and tomorrow", bullets: ["Light reactions make energy carriers and oxygen", "The Calvin cycle makes sugar from CO2", "Tomorrow: measuring photosynthesis in the lab"], notes: "Ask three students to say one thing they learned. Tomorrow's lab sheet is on page 14 of Chapter 3 [2]." },
];

const SUGGEST: Record<string, { title: string; bullets: string[] }> = {
  s6: { title: "Stage 1: Catching the light", bullets: ["Sunlight splits water molecules", "Oxygen floats away. You breathe it!", "The leftover energy is saved as ATP and NADPH"] },
  s8: { title: "Stage 2: Building sugar", bullets: ["CO2 slips in through tiny pores called stomata", "The Calvin cycle stacks carbon into glucose", "The sugar travels to every part of the plant"] },
};

function usedOn(n: number, slides: Slide[]): number[] {
  const out: number[] = [];
  slides.forEach((s, i) => { const all = s.notes + " " + s.title + " " + s.bullets.join(" "); if (all.indexOf("[" + n + "]") >= 0) out.push(i + 1); });
  return out;
}

function creditInfo(img: Img | undefined): { icon: IconName; text: string; tone: "plain" | "warn" | "ai" } {
  if (!img) return { icon: "notes", text: "Text only", tone: "plain" };
  if (img.type === "empty") return { icon: "image", text: "Image slot, not generated yet", tone: "plain" };
  if (img.credit) return { icon: img.type === "ai" ? "sparkle" : "camera", text: img.credit, tone: img.type === "ai" ? "ai" : "plain" };
  if (img.type === "open") return { icon: "camera", text: "Photo: Jane Doe, CC BY 4.0, Wikimedia Commons", tone: "plain" };
  if (img.type === "doc") return { icon: "file", text: "From: Chapter 3.pdf, p.12", tone: "plain" };
  if (img.type === "ai") return { icon: "sparkle", text: "AI-generated illustration", tone: "ai" };
  return { icon: "lock", text: "Your image: lab-elodea.jpg", tone: "warn" };
}

/* ---------- deck state shared by all three options ---------- */

function useDeck() {
  const [slides, setSlides] = useState<Slide[]>(INITIAL);
  const [curId, setCurId] = useState<string>("s2");
  const [sel, setSel] = useState<string[]>([]);
  const [style, setStyle] = useState<StyleMode>("mine");
  const [modal, setModal] = useState<ModalId>(null);
  const [illoId, setIlloId] = useState<string>("s6");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [nudge, setNudge] = useState<boolean>(true);
  const [hasStyle, setHasStyle] = useState<boolean>(false);
  const [hl, setHl] = useState<number | null>(null);
  const [ctxOpen, setCtxOpen] = useState<boolean>(false);
  const [styleState, setStyleState] = useState<StyleState>("none");
  const [regenOpen, setRegenOpen] = useState<boolean>(false);
  const [wish, setWish] = useState<string>("");
  const [textSel, setTextSel] = useState<string>("");
  const [animOpen, setAnimOpen] = useState<boolean>(false);
  const [anims, setAnims] = useState<Record<string, Anim>>({ s6: { preset: "appear", desc: "reveal each stage of photosynthesis on click", order: ["title", "b0", "b1", "b2", "img"], steps: SAMPLE_STEPS } });
  const [play, setPlay] = useState<PlayState>(null);
  const [present, setPresent] = useState<PresentState>(null);
  const [presentMenu, setPresentMenu] = useState<boolean>(false);
  const [flags, setFlags] = useState<string[]>([]);
  const startPresent = (fromStart: boolean) => {
    const idx = fromStart ? 0 : Math.max(0, slides.findIndex((x) => x.id === curId));
    setPresentMenu(false); setPlay(null); setAnimOpen(false);
    setPresent({ idx, group: 0, animate: false, marked: [] });
  };
  const presentNext = () => setPresent((p) => {
    if (!p) return p;
    const s = slides[p.idx];
    const n = s && anims[s.id] ? timeline(anims[s.id].steps).groups : 0;
    if (p.group < n - 1) return { ...p, group: p.group + 1, animate: true };
    if (p.idx + 1 < slides.length) return { ...p, idx: p.idx + 1, group: 0, animate: false };
    return p;
  });
  const presentPrev = () => setPresent((p) => {
    if (!p) return p;
    if (p.group > 0) return { ...p, group: p.group - 1, animate: false };
    if (p.idx > 0) {
      const prev = slides[p.idx - 1];
      const n = prev && anims[prev.id] ? timeline(anims[prev.id].steps).groups : 0;
      return { ...p, idx: p.idx - 1, group: Math.max(0, n - 1), animate: false };
    }
    return p;
  });
  const markSection = () => setPresent((p) => {
    if (!p) return p;
    const id = slides[p.idx].id;
    const on = p.marked.indexOf(id) >= 0;
    setFlags((f) => (on ? f.filter((x) => x !== id) : f.indexOf(id) >= 0 ? f : [...f, id]));
    return { ...p, marked: on ? p.marked.filter((x) => x !== id) : [...p.marked, id] };
  });
  const exitPresent = () => setPresent((p) => { if (p) setCurId(slides[p.idx].id); return null; });
  const [exportAnim, setExportAnim] = useState<ExportAnim>("final");
  const [boxSel, setBoxSel] = useState<string[]>(["b0"]);
  const [hlSel, setHlSel] = useState<HlSel>(null);
  const [scope, setScope] = useState<RegenScope>({ kind: "slide" });
  const [imgSel, setImgSel] = useState<boolean>(false);
  const [imgAdds, setImgAdds] = useState<number>(0);
  const [illoReplace, setIlloReplace] = useState<boolean>(false);
  const [locked, setLocked] = useState<string[]>(["s3"]);
  const [slideMenu, setSlideMenu] = useState<SlideMenu>(null);
  const [hint, setHint] = useState<boolean>(true);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [chatText, setChatText] = useState<string>("");
  const [chatAsked, setChatAsked] = useState<string | null>(null);
  const [chatCard, setChatCard] = useState<"open" | "inserted" | "discarded">("open");
  const [chatEdit, setChatEdit] = useState<"open" | "applied" | "discarded">("open");
  const [chatSources, setChatSources] = useState<Source[]>([]);
  const [addMenu, setAddMenu] = useState<"rail" | "toolbar" | null>(null);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const say = (msg: string, action?: { label: string; run: () => void }) => setToast({ msg, action });
  const cur = slides.find((s) => s.id === curId) ?? slides[0];
  const curIndex = slides.findIndex((s) => s.id === cur.id);
  const flagged = slides.filter((s) => s.img && s.img.type === "own").length;

  const toggle = (id: string) => { setBoxSel([]); setHlSel(null); setImgSel(false); setSel((x) => (x.indexOf(id) >= 0 ? x.filter((y) => y !== id) : [...x, id])); };
  const selectAll = () => { setBoxSel([]); setSel(sel.length === slides.length ? [] : slides.map((s) => s.id)); };
  const edit = (id: string, patch: Partial<Slide>) => setSlides((x) => x.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const go = (delta: number) => { const k = Math.min(slides.length - 1, Math.max(0, curIndex + delta)); setCurId(slides[k].id); };
  const openChat = (prefill?: string) => { setAddMenu(null); setChatOpen(true); if (prefill !== undefined) setChatText(prefill); };
  const askChat = (q?: string) => { const text = (q ?? chatText).trim(); if (text === "") return; setChatAsked(text); setChatText(""); setChatCard("open"); setChatEdit("open"); };
  const chatIsEdit = !!chatAsked && /\b(edit|rewrite|shorten|simplif|improve|fix)\w*\b/i.test(chatAsked) && !/new slide/i.test(chatAsked);
  const applyChatEdit = () => {
    const before = slides;
    const s5 = slides.find((x) => x.id === "s5");
    if (s5 && locked.indexOf("s5") < 0) edit("s5", { bullets: ["Thylakoids stack like pancakes (grana) [2]", "Chlorophyll catches red and blue light [3]", "The fluid around them is the stroma"] });
    setChatEdit("applied");
    say("Updated the body text on slide 5.", { label: "Undo", run: () => { setSlides(before); setChatEdit("open"); setToast(null); } });
  };
  const insertChatSlide = () => {
    const before = slides;
    const at = slides.findIndex((x) => x.id === "s6");
    const idx = at >= 0 ? at + 1 : slides.length;
    const ns: Slide = { id: "chat" + Math.random().toString(36).slice(2, 7), kind: "bullets", title: "Why leaves change color in fall", bullets: ["In fall, trees break down green chlorophyll to save nutrients", "Yellow and orange colors were hidden under the green all summer", "Some leaves make new red pigments as the days get shorter", "Quick check: why do leaves look green in summer but yellow in fall? [6]"], notes: "Ask the quick check before moving on. Leaves look green because chlorophyll hides the other pigments [6]." };
    setSlides((x) => [...x.slice(0, idx), ns, ...x.slice(idx)]);
    setCurId(ns.id);
    setChatSources((x) => (x.length > 0 ? x : [{ n: 6, kind: "web", name: "US Forest Service: Why leaves change color", detail: "fs.usda.gov" }]));
    setChatCard("inserted");
    say("New slide inserted after slide 6, with its source [6].", { label: "Undo", run: () => { setSlides(before); setChatSources([]); setChatCard("open"); setToast(null); } });
  };
  const addAt = (idx: number) => {
    const ns: Slide = { id: "n" + Math.random().toString(36).slice(2, 8), kind: "bullets", title: "New slide", bullets: ["Click here to type, or select this slide and choose Regenerate text"], notes: "" };
    setSlides((x) => [...x.slice(0, idx), ns, ...x.slice(idx)]);
    setCurId(ns.id);
    say("Slide added. Click the text to type, or let the AI fill it in.");
  };
  const removeSel = () => {
    const t = sel.length > 0 ? sel : [curId];
    if (t.length >= slides.length) { say("A deck needs at least one slide."); return; }
    const before = slides;
    const n = t.length;
    const rest = slides.filter((s) => t.indexOf(s.id) < 0);
    setSlides(rest);
    if (t.indexOf(curId) >= 0) setCurId(rest[0].id);
    setSel([]);
    say("Deleted " + n + (n === 1 ? " slide." : " slides."), { label: "Undo", run: () => { setSlides(before); setToast(null); } });
  };
  const computeScope = (): RegenScope => {
    if (hlSel && hlSel.text !== "") return { kind: "highlight", text: hlSel.text, box: hlSel.box };
    if (boxSel.length > 0) return { kind: "boxes", keys: boxSel };
    if (sel.length > 0) return { kind: "slides", ids: sel };
    return { kind: "slide" };
  };
  const openRegen = (mode?: StyleMode) => { if (mode) setStyle(mode); setScope(computeScope()); setAnimOpen(false); setRegenOpen(true); };
  const regenerate = () => { setScope(computeScope()); setAnimOpen(false); setRegenOpen(true); };
  const openRegenFor = (sc: RegenScope) => { setScope(sc); setAnimOpen(false); setRegenOpen(true); };
  const pickBox = (k: string, shift: boolean) => {
    if (k === "") { setBoxSel([]); setImgSel(false); return; }
    setImgSel(false);
    setHlSel(null);
    if (shift) setBoxSel((x) => (x.indexOf(k) >= 0 ? x.filter((y) => y !== k) : [...x, k]));
    else setBoxSel([k]);
  };
  const clearBoxes = () => { setBoxSel([]); setHlSel(null); };
  const deleteBoxes = () => {
    const before = slides;
    const keys = boxSel;
    let bullets = cur.bullets;
    const patch: Partial<Slide> = {};
    const idx = keys.filter((k) => k.charAt(0) === "b").map((k) => parseInt(k.slice(1), 10));
    if (idx.length > 0) { bullets = bullets.filter((_, j) => idx.indexOf(j) < 0); patch.bullets = bullets; }
    if (keys.indexOf("sub") >= 0) patch.sub = "";
    if (Object.keys(patch).length === 0) { say("The title stays on the slide. You can clear its text by editing it."); return; }
    edit(cur.id, patch);
    setBoxSel([]);
    say("Deleted " + keys.length + (keys.length === 1 ? " text box." : " text boxes."), { label: "Undo", run: () => { setSlides(before); setToast(null); } });
  };
  const animateBoxes = () => { setRegenOpen(false); setAnimOpen(true); };
  const runRegen = () => { setRegenOpen(false); setModal("suggested"); };
  const tryAgain = () => { setModal(null); setRegenOpen(true); };
  const applySuggested = () => {
    const before = slides;
    const t = sel.length > 0 ? sel : [curId];
    if (scope.kind === "highlight" || scope.kind === "boxes") {
      const sc = scope;
      setSlides((x) => x.map((s) => {
        if (s.id !== curId) return s;
        if (sc.kind === "boxes") { let out: Slide = s; sc.keys.forEach((k) => { if (k !== "cap") out = { ...out, ...setBoxPatch(out, k, rewriteBox(s, k)) }; }); return out; }
        if (sc.kind === "highlight") {
          const cur = getBox(s, sc.box);
          const plain = strip(cur);
          if (plain.indexOf(sc.text) < 0 || sc.box === "cap") return s;
          const cites = (cur.match(/\s*\[\d+\]/g) ?? []).join("");
          return { ...s, ...setBoxPatch(s, sc.box, plain.replace(sc.text, rewritePhrase(sc.text)) + cites) };
        }
        return s;
      }));
      setModal(null);
      setWish("");
      setBoxSel([]);
      setHlSel(null);
      say("Kept the new text.", { label: "Undo", run: () => { setSlides(before); setToast(null); } });
      return;
    }
    setSlides((x) => x.map((s) => (t.indexOf(s.id) >= 0 && locked.indexOf(s.id) < 0 && SUGGEST[s.id] ? { ...s, title: SUGGEST[s.id].title, bullets: SUGGEST[s.id].bullets } : s)));
    setModal(null);
    setWish("");
    say("Kept the new text for " + t.length + (t.length === 1 ? " slide." : " slides."), { label: "Undo", run: () => { setSlides(before); setToast(null); } });
  };
  const openIllo = (id: string) => { setIlloId(id); setIlloReplace(imgSel && id === curId); setRegenOpen(false); setAnimOpen(false); setModal("illo"); };
  const openReplace = () => { setIlloId(curId); setIlloReplace(true); setRegenOpen(false); setAnimOpen(false); setModal("illo"); };
  const barIllo = () => openIllo(sel.length > 0 ? sel[0] : curId);
  const applyIllo = (id: string, desc: string) => {
    const s = slides.find((x) => x.id === id);
    if (!s) return;
    const art: ArtKey = s.img ? (s.img.art === "lab" ? "lightrx" : s.img.art) : "lightrx";
    edit(id, { img: { type: "ai", art, desc } });
    setModal(null);
    say("Illustration added to slide " + (slides.findIndex((x) => x.id === id) + 1) + ". It is labeled as AI-generated.");
  };
  const pickImg = () => { setImgSel(true); setBoxSel([]); setHlSel(null); };
  const placeTile = (tile: ImgTile) => {
    const before = slides;
    const replacing = illoReplace;
    const ids = !replacing && sel.length > 0 ? sel : [illoReplace ? curId : illoId];
    setSlides((x) => x.map((s) => (ids.indexOf(s.id) >= 0 ? { ...s, img: { type: tile.kind, art: tile.art, desc: s.img ? s.img.desc : "", credit: tile.credit } } : s)));
    if (tile.kind === "ai") setImgAdds((n) => n + ids.length);
    setModal(null);
    setBoxSel([]);
    setImgSel(true);
    if (ids.indexOf(curId) < 0) setCurId(ids[0]);
    const what = tile.kind === "ai" ? "AI illustration" : "Open-license image";
    setToast({ msg: (replacing ? "Replaced the image with " : "Added ") + (tile.kind === "ai" ? "an AI illustration" : "an open-license image") + (ids.length > 1 ? " on " + ids.length + " slides" : "") + ". Its attribution line is under the picture.", action: { label: "Undo", run: () => { setSlides(before); setImgSel(false); setToast(null); } } });
  };
  const deleteImage = () => {
    const before = slides;
    const had = cur.img;
    if (!had) return;
    if (cur.kind === "image") edit(cur.id, { img: { type: "empty", art: had.art, desc: had.desc } });
    else { const { img, ...rest } = cur; setSlides((x) => x.map((s) => (s.id === cur.id ? (rest as Slide) : s))); }
    setImgSel(false);
    say("Image removed.", { label: "Undo", run: () => { setSlides(before); setToast(null); } });
  };
  const exportPdf = () => { if (flagged > 0) setModal("export"); else say("Exporting " + slides.length + " slides to PDF."); };
  const confirmExport = () => { setModal(null); say("Exporting " + slides.length + " slides to PDF. Your download starts in a moment."); };
  const reviewFlagged = () => { const f = slides.find((s) => s.img && s.img.type === "own"); if (f) setCurId(f.id); setModal(null); };
  const addStyle = () => { setModal("style"); };

  const isLocked = (id: string) => locked.indexOf(id) >= 0;
  const toggleLock = (id: string) => { setLocked((x) => (x.indexOf(id) >= 0 ? x.filter((y) => y !== id) : [...x, id])); setSlideMenu(null); };
  const curLocked = locked.indexOf(curId) >= 0;
  const targets = sel.length > 0 ? sel : [cur.id];
  const lockedInTargets = sel.length > 0 ? sel.filter((id) => locked.indexOf(id) >= 0).length : 0;
  const animCount = Object.keys(anims).filter((id) => slides.some((s) => s.id === id)).length;
  const applyAnim = (a: Anim) => {
    const next = { ...anims };
    targets.filter((id) => locked.indexOf(id) < 0).forEach((id) => {
      const s = slides.find((x) => x.id === id);
      if (!s) return;
      const keys = slideElements(s).map((e) => e.key);
      const order = a.order.filter((k) => keys.indexOf(k) >= 0).concat(keys.filter((k) => a.order.indexOf(k) < 0));
      let steps = a.steps.filter((st) => keys.indexOf(st.key) >= 0);
      const boxOnly = sel.length === 0 && id === curId ? (boxSel.length > 0 ? boxSel : imgSel ? ["img"] : null) : null;
      if (boxOnly) steps = steps.filter((st) => boxOnly.indexOf(st.key) >= 0);
      if (id !== curId) {
        const els = slideElements(s);
        steps = a.steps.map((st, i) => ({ ...st, key: els[Math.min(i, els.length - 1)].key })).filter((st, i, arr) => arr.findIndex((x) => x.key === st.key && x.effect === st.effect) === i);
      }
      if (steps.length > 0 && steps[0].trigger === "click") steps = steps.map((st, i) => (i === 0 ? { ...st, trigger: "with" } : st));
      next[id] = { ...a, order, steps };
    });
    setAnims(next);
    setAnimOpen(false);
    setPlay(null);
    say("Animation added to " + targets.length + (targets.length === 1 ? " slide" : " slides") + ". Press Play on the slide to preview it.");
  };
  const startPlay = (id: string, auto = false) => {
    const a = anims[id];
    const tl = a ? timeline(a.steps) : null;
    const firstClick = !!a && a.steps.length > 0 && false;
    setPlay({ id, step: 0, playing: true, auto: auto || firstClick });
  };
  const setAuto = (auto: boolean) => setPlay((p) => (p ? { ...p, auto } : p));
  const stopPlay = () => setPlay(null);
  const nextStep = () => setPlay((p) => {
    if (!p) return p;
    const a = anims[p.id];
    const n = a ? timeline(a.steps).groups : 0;
    if (p.step + 1 >= n) return { ...p, step: n, playing: false, auto: false };
    return { ...p, step: p.step + 1, playing: true };
  });
  const prevStep = () => setPlay((p) => (p ? { ...p, step: Math.max(0, p.step - 1), auto: false } : p));
  return { chatOpen, setChatOpen, chatText, setChatText, chatAsked, setChatAsked, chatCard, setChatCard, chatEdit, setChatEdit, chatIsEdit, applyChatEdit, chatSources, addMenu, setAddMenu, openChat, askChat, insertChatSlide, hint, setHint, locked, isLocked, toggleLock, curLocked, lockedInTargets, slideMenu, setSlideMenu, imgSel, setImgSel, imgAdds, illoReplace, pickImg, openReplace, placeTile, deleteImage, animOpen, setAnimOpen, anims, setAnims, play, setPlay, exportAnim, setExportAnim, animCount, applyAnim, startPlay, stopPlay, nextStep, prevStep, setAuto, regenOpen, setRegenOpen, wish, setWish, textSel, setTextSel, boxSel, setBoxSel, hlSel, setHlSel, scope, setScope, openRegenFor, pickBox, clearBoxes, deleteBoxes, animateBoxes, openRegen, runRegen, tryAgain, targets, styleState, setStyleState, slides, cur, curIndex, curId, setCurId, sel, setSel, style, setStyle, modal, setModal, illoId, toast, setToast, say, nudge, setNudge, hasStyle, hl, setHl, ctxOpen, setCtxOpen, flagged, toggle, selectAll, edit, go, addAt, removeSel, regenerate, applySuggested, openIllo, barIllo, applyIllo, exportPdf, confirmExport, reviewFlagged, addStyle, present, presentMenu, setPresentMenu, flags, startPresent, presentNext, presentPrev, markSection, exitPresent };
}
type Deck = ReturnType<typeof useDeck>;

/* ---------- icons: simple rounded line icons, 2px stroke ---------- */

const CIRCLE = "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0";
const ICONS: Record<IconName, string[]> = {
  back: ["M19 12H5", "M12 19l-7-7 7-7"],
  download: ["M12 3v12", "M7 10l5 5 5-5", "M5 21h14"],
  plus: ["M12 5v14", "M5 12h14"],
  trash: ["M4 7h16", "M10 11v6", "M14 11v6", "M6 7l1 13h10l1-13", "M9 7V4h6v3"],
  sparkle: ["M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z", "M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"],
  image: ["M4 5h16v14H4z", "M4 16l5-5 4 4 2-2 5 5", "M9 9h.01"],
  check: ["M5 12.5l4.5 4.5L19 7"],
  x: ["M6 6l12 12", "M18 6L6 18"],
  grip: ["M9 6h.01", "M15 6h.01", "M9 12h.01", "M15 12h.01", "M9 18h.01", "M15 18h.01"],
  file: ["M7 3h7l5 5v13H7z", "M14 3v5h5"],
  warn: ["M12 4l9 16H3z", "M12 10v4", "M12 17h.01"],
  chevL: ["M15 18l-6-6 6-6"],
  chevR: ["M9 6l6 6-6 6"],
  chevD: ["M6 9l6 6 6-6"],
  pencil: ["M4 20l1-4L16 5l3 3L8 19z", "M14 7l3 3"],
  notes: ["M6 3h9l4 4v14H6z", "M9 12h7", "M9 16h5"],
  list: ["M9 6h11", "M9 12h11", "M9 18h11", "M4.5 6h.01", "M4.5 12h.01", "M4.5 18h.01"],
  info: [CIRCLE, "M12 11v5", "M12 8h.01"],
  camera: ["M4 8h3l2-3h6l2 3h3v11H4z", "M12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
  lock: ["M6 11h12v9H6z", "M8 11V8a4 4 0 0 1 8 0v3"],
  book: ["M6 4h12v16H7a1 1 0 0 1-1-1z", "M10 8h5", "M10 12h5"],
  globe: [CIRCLE, "M3 12h18", "M12 3a14 14 0 0 1 0 18", "M12 3a14 14 0 0 0 0 18"],
  grid: ["M4 4h7v7H4z", "M13 4h7v7h-7z", "M4 13h7v7H4z", "M13 13h7v7h-7z"],
  undo: ["M4 9h10a5 5 0 0 1 0 10h-5", "M8 5L4 9l4 4"],
  redo: ["M20 9H10a5 5 0 0 0 0 10h5", "M16 5l4 4-4 4"],
  listBullet: ["M9 6h11", "M9 12h11", "M9 18h11", "M4.5 6h.01", "M4.5 12h.01", "M4.5 18h.01"],
  play: ["M7 4.5v15l12-7.5z"],
  motion: ["M8 4h12v12", "M4 8h12v12H4z", "M8.5 11.5v5l4.5-2.5z"],
  up: ["M12 19V5", "M6 11l6-6 6 6"],
  down: ["M12 5v14", "M6 13l6 6 6-6"],
  unlock: ["M6 11h12v9H6z", "M8 11V8a4 4 0 0 1 7.5-2"],
  flag: ["M6 21V4", "M6 4.5h11l-2.5 4 2.5 4H6"],
  chat: ["M4 5h16v11H9l-5 4z", "M12 7.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"],
  send: ["M4 12l16-8-6 16-3-6z", "M11 14l9-10"],
};

function Icon({ name, size = 20, stroke = 2 }: { name: IconName; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === "grip" ? 3.2 : stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ flex: "none" }}>
      {ICONS[name].map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

const CSS_TEXT =
  "@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&display=swap');" +
  ".hmd{font-family:'Nunito','Segoe UI',system-ui,sans-serif;}" +
  ".hmd button{font-family:inherit;}" +
  ".hmd button:focus-visible,.hmd [role=checkbox]:focus-visible,.hmd [role=button]:focus-visible,.hmd [role=tab]:focus-visible,.hmd textarea:focus-visible,.hmd .hmd-ed:focus-visible{outline:3px solid var(--d-focus);outline-offset:2px;}" +
  ".hmd-slide{container-type:inline-size;width:100%;}" +
  ".hmd-ed{cursor:text;border-radius:0.6cqw;outline:0.25cqw dashed transparent;outline-offset:0.4cqw;transition:outline-color .15s;}" +
  ".hmd-ed:hover{outline-color:var(--d-slidea);}" +
  ".hmd-ed:focus{outline:0.3cqw solid var(--d-slidea);}" +
  ".hm-tip{position:relative;display:inline-flex;}" +
  ".hm-tipbox{display:none;position:absolute;bottom:135%;left:50%;transform:translateX(-50%);white-space:nowrap;background:#2B2A22;color:#FFFFFF;font-size:12.5px;font-weight:700;padding:6px 10px;border-radius:8px;z-index:30;box-shadow:0 4px 12px rgba(0,0,0,.3);}" +
  ".hm-tip:hover .hm-tipbox,.hm-tip:focus .hm-tipbox,.hm-tip:focus-within .hm-tipbox{display:block;}" +
  ".hmd-grip{opacity:.85;transition:opacity .15s;}" +
  ".hmd-thumb:hover .hmd-grip,.hmd-thumb:focus-within .hmd-grip{opacity:1;}" +
  ".hmd-plus{opacity:.6;transition:opacity .15s,transform .15s;}" +
  ".hmd-plus:hover,.hmd-plus:focus-visible{opacity:1;transform:scale(1.12);}" +
  ".hmd-drawer{transition:transform .25s ease;}" +
  ".hmd{container-type:inline-size;}" +
  "@container (max-width: 1240px){.hm-hdr{gap:8px !important;padding-left:12px !important;padding-right:12px !important;}.hm-dtitle{font-size:17px !important;}.hm-ctxbtn{padding-left:10px !important;padding-right:10px !important;}}" +
  "@container (max-width: 1200px){.hm-hdr{gap:8px !important;padding-left:12px !important;padding-right:12px !important;}.hm-ctxbtn{padding-left:10px !important;padding-right:10px !important;}}" +
  "@container (max-width: 1200px){.hm-dellabel{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}}" +
  "main .hm-tb{transition:outline-color .12s;outline:0.28cqw dashed transparent;outline-offset:0.55cqw;border-radius:0.5cqw;}" +
  "main .hm-tb:hover{outline-color:#A9C3A4;cursor:pointer;}" +
  "main .hm-tb:hover .hmd-ed{cursor:pointer;}" +
  "main .hm-tb-on,main .hm-tb-on:hover{outline:0.32cqw solid #7C9A78;}" +
  "main .hm-tb-on .hmd-ed,main .hm-tb-on:hover .hmd-ed{cursor:text;}" +
  ".hmd-lock{opacity:0;transition:opacity .15s;}" +
  ".hmd-thumb:hover .hmd-lock,.hmd-lock:focus-visible,.hmd-lock-on{opacity:1;}" +
  "[role=toolbar] .hm-tipbox{bottom:auto;top:125%;}" +
  ".hm-badge{background:#C4654A !important;color:#FFFFFF !important;border-radius:999px !important;padding:3px 9px !important;font-size:12px !important;font-weight:900 !important;box-shadow:0 2px 0 #9E4C36;}" +
  ".hm-will{outline:0.4cqw dashed #C4654A !important;outline-offset:0.6cqw;border-radius:0.5cqw;}" +
  ".hm-willtag{position:absolute;z-index:60;background:#C4654A;color:#FFFFFF;font-size:11px;font-weight:900;line-height:1;padding:4px 7px;border-radius:999px;white-space:nowrap;pointer-events:none;box-shadow:0 2px 0 #9E4C36;font-family:'Nunito','Segoe UI',system-ui,sans-serif;}" +
  ".hm-aidim{opacity:.5;transition:opacity .15s;}" +
  ".hm-thumbwill{outline:3px dashed #C4654A;outline-offset:2px;}" +
  ".hmd-scroll{scrollbar-width:thin;}" +
  "@keyframes hmAppear{from{opacity:0;transform:translateY(2.5cqw)}to{opacity:1;transform:none}}" +
  "@keyframes hmFade{from{opacity:0}to{opacity:1}}" +
  "@keyframes hmBuild{from{opacity:0;transform:translateX(-3cqw)}to{opacity:1;transform:none}}" +
  "@keyframes hmHi{0%{box-shadow:0 0 0 0 rgba(217,138,100,0)}40%{box-shadow:0 0 0 1cqw rgba(217,138,100,0.55)}100%{box-shadow:0 0 0 0.5cqw rgba(217,138,100,0.0)}}" +
  ".hm-an{display:block;border-radius:0.8cqw;}" +
  ".hm-hidden{opacity:0;}" +
  ".hm-appear{animation:hmAppear .55s ease both;}" +
  ".hm-fade{animation:hmFade .7s ease both;}" +
  ".hm-build{animation:hmBuild .55s ease both;}" +
  ".hm-hi{animation:hmHi 1.1s ease both;border-radius:1cqw;}" +
  ".hm-dim{opacity:.35;transition:opacity .3s;}" +
  "@keyframes hmFlyL{from{opacity:0;transform:translateX(-14cqw)}to{opacity:1;transform:none}}" +
  "@keyframes hmFlyR{from{opacity:0;transform:translateX(14cqw)}to{opacity:1;transform:none}}" +
  "@keyframes hmFlyT{from{opacity:0;transform:translateY(-10cqw)}to{opacity:1;transform:none}}" +
  "@keyframes hmFlyB{from{opacity:0;transform:translateY(10cqw)}to{opacity:1;transform:none}}" +
  "@keyframes hmZoom{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:none}}" +
  "@keyframes hmWipeL{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}" +
  "@keyframes hmWipeR{from{clip-path:inset(0 0 0 100%)}to{clip-path:inset(0 0 0 0)}}" +
  "@keyframes hmWipeT{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}" +
  "@keyframes hmWipeB{from{clip-path:inset(100% 0 0 0)}to{clip-path:inset(0 0 0 0)}}" +
  "@keyframes hmSpin{from{opacity:0;transform:rotate(-360deg) scale(.6)}to{opacity:1;transform:none}}" +
  "@keyframes hmFadeOut{from{opacity:1}to{opacity:0}}" +
  ".hm-flyin-left{animation:hmFlyL var(--hm-dur,.65s) ease-out both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-flyin-right{animation:hmFlyR var(--hm-dur,.65s) ease-out both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-flyin-top{animation:hmFlyT var(--hm-dur,.65s) ease-out both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-flyin-bottom{animation:hmFlyB var(--hm-dur,.65s) ease-out both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-zoomin{animation:hmZoom var(--hm-dur,.65s) ease-out both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-wipe-left{animation:hmWipeL var(--hm-dur,.65s) ease both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-wipe-right{animation:hmWipeR var(--hm-dur,.65s) ease both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-wipe-top{animation:hmWipeT var(--hm-dur,.65s) ease both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-wipe-bottom{animation:hmWipeB var(--hm-dur,.65s) ease both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-spin{animation:hmSpin var(--hm-dur,.65s) ease-out both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-fadein{animation-duration:var(--hm-dur,.65s);animation-delay:var(--hm-delay,0s);}" +
  ".hm-fadeout{animation:hmFadeOut var(--hm-dur,.65s) ease both;animation-delay:var(--hm-delay,0s);}" +
  ".hm-gone{opacity:0;}" +
  "@media (prefers-reduced-motion: reduce){.hmd *{transition:none !important;}}";

/* ---------- small style helpers ---------- */

type BtnKind = "primary" | "soft" | "ghost" | "danger";
function btn(kind: BtnKind, small?: boolean): CSSProperties {
  const base: CSSProperties = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", fontWeight: 800,
    fontSize: small ? 14 : 15, minHeight: small ? 38 : 44, padding: small ? "0 14px" : "0 18px", borderRadius: 14, lineHeight: 1.1, whiteSpace: "nowrap",
  };
  if (kind === "primary") return { ...base, background: "var(--d-primary)", color: "var(--d-primaryink)", border: "2px solid var(--d-primarydeep)", boxShadow: "0 4px 0 var(--d-primarydeep)" };
  if (kind === "soft") return { ...base, background: "var(--d-accentsoft)", color: "var(--d-accentink)", border: "2px solid var(--d-accentshadow)", boxShadow: "0 3px 0 var(--d-accentshadow)" };
  if (kind === "danger") return { ...base, background: "var(--d-surface)", color: "var(--d-danger)", border: "2px solid var(--d-danger)" };
  return { ...base, background: "transparent", color: "var(--d-ink)", border: "2px solid var(--d-border)" };
}
const iconBtn: CSSProperties = { width: 40, height: 40, borderRadius: 12, border: "2px solid var(--d-border)", background: "var(--d-surface)", color: "var(--d-ink)", display: "inline-grid", placeItems: "center", cursor: "pointer", padding: 0 };
const panelCard: CSSProperties = { background: "var(--d-surface)", border: "2px solid var(--d-border)", borderRadius: 18, padding: 14, boxShadow: "var(--d-cardshadow)" };
const h3: CSSProperties = { margin: 0, fontSize: 16, fontWeight: 900, color: "var(--d-ink)", display: "flex", alignItems: "center", gap: 8 };

/* ---------- slide artwork (simple SVG, palette aware) ---------- */

function ArtSvg({ art }: { art: ArtKey }) {
  const A = "var(--d-slidea)", B = "var(--d-slideb)", C = "var(--d-slidec)", T = "var(--d-slidetint)", I = "var(--d-slideink)";
  let inner: ReactNode = null;
  if (art === "xsection") {
    inner = (
      <g>
        <rect width="200" height="133" fill={T} />
        <rect y="8" width="200" height="14" fill={B} />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={8 + i * 24} y="26" width="18" height="38" rx="9" fill={A} />)}
        {[14, 44, 78, 112, 146, 176, 30, 96, 132].map((x, i) => <circle key={i} cx={x} cy={i < 6 ? 82 : 94} r={i % 2 ? 8 : 10} fill={C} opacity="0.8" />)}
        <rect y="106" width="200" height="14" fill={B} />
        <ellipse cx="62" cy="113" rx="9" ry="5" fill={A} />
        <ellipse cx="142" cy="113" rx="9" ry="5" fill={A} />
      </g>
    );
  } else if (art === "chloroplast") {
    inner = (
      <g>
        <rect width="200" height="133" fill={T} />
        <ellipse cx="100" cy="68" rx="88" ry="54" fill={B} opacity="0.55" stroke={A} strokeWidth="4" />
        {[48, 98, 148].map((x) => (
          <g key={x}>{[0, 1, 2, 3, 4].map((k) => <rect key={k} x={x - 17} y={38 + k * 11} width="34" height="8" rx="4" fill={A} />)}</g>
        ))}
        <path d="M66 62 Q74 70 82 62 M116 62 Q124 70 132 62" stroke={C} strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    );
  } else if (art === "lightrx") {
    inner = (
      <g>
        <rect width="200" height="133" fill={T} />
        <circle cx="38" cy="36" r="17" fill={C} />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <line key={i} x1={38 + Math.cos(i * 0.785) * 23} y1={36 + Math.sin(i * 0.785) * 23} x2={38 + Math.cos(i * 0.785) * 31} y2={36 + Math.sin(i * 0.785) * 31} stroke={C} strokeWidth="4" strokeLinecap="round" />)}
        <path d="M60 52 L100 82" stroke={I} strokeWidth="3" strokeDasharray="6 6" fill="none" />
        <path d="M70 120 Q120 70 176 112 Q150 128 110 126 Q86 126 70 120z" fill={A} />
        <path d="M100 118 L150 112" stroke={B} strokeWidth="3" strokeLinecap="round" />
        <circle cx="150" cy="60" r="7" fill="none" stroke={A} strokeWidth="3" />
        <circle cx="168" cy="78" r="5" fill="none" stroke={A} strokeWidth="3" />
        <circle cx="138" cy="82" r="4" fill="none" stroke={A} strokeWidth="3" />
        <text x="146" y="46" fontSize="12" fontWeight="800" fill={I}>O2</text>
        <path d="M100 96 q6 -12 6 -12 q6 12 -6 12z" fill={B} stroke={A} strokeWidth="2" />
      </g>
    );
  } else if (art === "calvin") {
    inner = (
      <g>
        <rect width="200" height="133" fill={T} />
        <circle cx="100" cy="68" r="38" fill="none" stroke={A} strokeWidth="6" strokeDasharray="60 12" />
        <path d="M134 44 l10 -2 l-4 10z M66 100 l-10 2 l4 -10z M63 40 l-3 10 l10 -5z" fill={A} />
        <rect x="80" y="8" width="40" height="20" rx="10" fill={B} />
        <text x="100" y="22" fontSize="11" fontWeight="800" textAnchor="middle" fill={I}>CO2</text>
        <rect x="140" y="92" width="52" height="20" rx="10" fill={C} />
        <text x="166" y="106" fontSize="11" fontWeight="800" textAnchor="middle" fill="#FFFFFF">Glucose</text>
        <rect x="8" y="92" width="50" height="20" rx="10" fill={B} />
        <text x="33" y="106" fontSize="11" fontWeight="800" textAnchor="middle" fill={I}>ATP</text>
      </g>
    );
  } else {
    inner = (
      <g>
        <rect width="200" height="133" fill="#2D4A44" />
        <rect width="200" height="133" fill="#6FA8A0" opacity="0.25" />
        <rect x="64" y="22" width="72" height="96" rx="8" fill="#CBE8EE" opacity="0.85" />
        <rect x="64" y="46" width="72" height="72" rx="6" fill="#8CC8D8" opacity="0.8" />
        {[84, 100, 116].map((x, i) => <path key={x} d={"M" + x + " 116 Q" + (x + (i % 2 ? 8 : -8)) + " 84 " + x + " 56"} stroke="#3E7F3D" strokeWidth="4" fill="none" strokeLinecap="round" />)}
        {[[90, 40], [108, 30], [120, 50], [96, 64], [112, 78]].map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={3 + (i % 3)} fill="#FFFFFF" opacity="0.85" />)}
        <rect x="40" y="118" width="120" height="6" rx="3" fill="#1B2D28" />
      </g>
    );
  }
  return <svg viewBox="0 0 200 133" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true" style={{ display: "block" }}>{inner}</svg>;
}

/* ---------- editable text and slide rendering ---------- */

type Cite = { hl: number | null; toggle: (n: number) => void; sources?: Source[] };

function CiteMark({ n, cite, dark }: { n: number; cite: Cite; dark?: boolean }) {
  const SOURCES = cite.sources ?? BASE_SOURCES;
  const on = cite.hl === n;
  const src = SOURCES.find((x) => x.n === n);
  return (
    <button type="button" contentEditable={false} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); cite.toggle(n); }}
      aria-label={"Source " + n + (src ? ": " + src.name : "") + (on ? " (highlighted)" : "")} aria-pressed={on} title={src ? src.name : "Source"}
      style={{ display: "inline-block", margin: "0 0.2cqw", padding: "0 0.5cqw", minWidth: "2.6cqw", height: "2.9cqw", lineHeight: "2.5cqw", borderRadius: "0.8cqw", cursor: "pointer", fontFamily: "inherit", fontWeight: 900, fontSize: "1.9cqw", verticalAlign: "0.5cqw",
        border: "0.22cqw solid " + (dark ? "#FFFFFF" : "var(--d-slidea)"), background: on ? (dark ? "#FFFFFF" : "var(--d-slidea)") : (dark ? "rgba(255,255,255,0.18)" : "var(--d-slidetint)"), color: on ? (dark ? "var(--d-slidea)" : "#FFFFFF") : (dark ? "#FFFFFF" : "var(--d-slideink)"), boxShadow: on ? "0 0 0 0.35cqw var(--d-slidec)" : "none" }}>
      {"[" + n + "]"}
    </button>
  );
}

function Ed({ text, editable, onEdit, label, style, cite, dark }: { text: string; editable?: boolean; onEdit?: (t: string) => void; label: string; style?: CSSProperties; cite?: Cite; dark?: boolean }) {
  const raw = text.replace(/\s*\[\d+\]/g, "");
  const cites: number[] = [];
  const re = /\[(\d+)\]/g;
  let m: RegExpExecArray | null = re.exec(text);
  while (m) { cites.push(parseInt(m[1], 10)); m = re.exec(text); }
  const body = !editable ? <span>{raw}</span> : (
    <span key={text + (dark ? "d" : "")} className="hmd-ed" contentEditable suppressContentEditableWarning spellCheck={false} role="textbox" aria-label={label} style={{ ...style, display: "inline", minWidth: "2cqw" }}
      onBlur={(e) => { const t = (e.currentTarget.textContent ?? "").replace(/\s+/g, " ").trim(); if (t !== raw.trim() && onEdit) onEdit(t + cites.map((n) => " [" + n + "]").join("")); }}>
      {raw}
    </span>
  );
  return (
    <span style={style}>
      {body}
      {cite && cites.map((n, i) => <CiteMark key={i} n={n} cite={cite} dark={dark} />)}
    </span>
  );
}

function CreditLine({ img }: { img: Img }) {
  const c = creditInfo(img);
  if (img.type === "empty") return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.8cqw", fontSize: "1.75cqw", fontWeight: 700, color: c.tone === "warn" ? "#B3261E" : "#4A4B40", lineHeight: 1.25 }}>
      <span style={{ display: "inline-flex", width: "2.3cqw", height: "2.3cqw", flex: "none" }}><Icon name={c.icon} size={14} /></span>
      <span>{c.text}</span>
      {c.tone === "ai" && (
        <span className="hm-tip" tabIndex={0} role="img" aria-label="Warning: diagrams and labels may be wrong" style={{ color: "#8A5A00", marginLeft: "0.3cqw", cursor: "help" }}>
          <Icon name="warn" size={15} />
          <span className="hm-tipbox" role="tooltip">Diagrams and labels may be wrong</span>
        </span>
      )}
    </div>
  );
}

function SlideImage({ s, mini, big, onOpenIllo, onGenNow, onEdit, editable, pick, focus, imgPick }: { s: Slide; mini?: boolean; big?: boolean; onOpenIllo?: () => void; onGenNow?: () => void; onEdit?: (p: Partial<Slide>) => void; editable?: boolean; pick?: BoxPick | null; focus?: Focus; imgPick?: ImgPick }) {
  const img = s.img;
  if (!img) return null;
  const own = img.type === "own";
  const empty = img.type === "empty";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.9cqw", minWidth: 0 }}>
      <div data-imgbox={imgPick ? "1" : undefined} onClick={(e) => { if (imgPick && !empty && !(e.target as HTMLElement).closest("button")) { e.stopPropagation(); imgPick.onPick(); } }} style={{ position: "relative", aspectRatio: big ? "16 / 7" : "3 / 2", borderRadius: "1.3cqw", overflow: "visible", cursor: imgPick && !empty ? "pointer" : undefined, outline: imgPick && imgPick.sel ? "0.45cqw solid #7C9A78" : undefined, outlineOffset: "0.6cqw", background: "var(--d-slidetint)", opacity: focus && focus.keys.indexOf("img") < 0 ? 0.28 : 1, border: own ? "0.55cqw solid #B3261E" : empty ? "0.35cqw dashed var(--d-slidea)" : "0.25cqw solid rgba(0,0,0,0.14)" }}>
        {empty ? (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1cqw", padding: "1.4cqw", textAlign: "center", color: "var(--d-slideink)" }}>
            <span style={{ width: "3.6cqw", height: "3.6cqw", display: "inline-flex", color: "var(--d-slidea)" }}><Icon name="image" size={26} /></span>
            {!mini && <span style={{ fontSize: "1.55cqw", fontWeight: 800, color: "#4A4B40" }}>Describe the picture (you can edit this)</span>}
            <span style={{ fontSize: "1.7cqw", fontWeight: 700, lineHeight: 1.3, background: "#FFFFFF", borderRadius: "0.8cqw", padding: "0.8cqw 1cqw", border: "0.2cqw solid rgba(0,0,0,0.14)" }}>
              <Ed text={img.desc} editable={editable && !mini} label="Illustration description" onEdit={(t) => onEdit && onEdit({ img: { ...img, desc: t } })} />
            </span>
            {!mini && (
              <button type="button" onClick={onGenNow} style={{ fontSize: "1.8cqw", minHeight: 36, padding: "0 1.6cqw", borderRadius: "1.2cqw", background: "var(--d-primary)", color: "var(--d-primaryink)", border: "0.25cqw solid var(--d-primarydeep)", boxShadow: "0 0.5cqw 0 var(--d-primarydeep)", fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "0.8cqw" }}>
                <Icon name="sparkle" size={16} /> Generate illustration
              </button>
            )}
          </div>
        ) : (
          <ArtSvg art={img.art} />
        )}
        {own && (
          <span style={{ position: "absolute", left: "1cqw", top: "1cqw", background: "#B3261E", color: "#FFFFFF", fontSize: mini ? "2.4cqw" : "1.8cqw", fontWeight: 900, padding: "0.5cqw 1.2cqw", borderRadius: 999, display: "inline-flex", alignItems: "center", gap: "0.7cqw", boxShadow: "0 0.3cqw 0 #7A1712" }}>
            <Icon name="warn" size={mini ? 10 : 14} /> Rights not verified
          </span>
        )}
        {imgPick && imgPick.sel && [[-1.4, -1.4], null].length > 0 && (
          <Fragment>
            {[{ left: "-1.5cqw", top: "-1.5cqw" }, { right: "-1.5cqw", top: "-1.5cqw" }, { left: "-1.5cqw", bottom: "-1.5cqw" }, { right: "-1.5cqw", bottom: "-1.5cqw" }].map((pos, i) => <span key={i} aria-hidden="true" style={{ position: "absolute", ...pos, width: "1.5cqw", height: "1.5cqw", borderRadius: "0.3cqw", background: "#FFFFFF", border: "0.3cqw solid #7C9A78", boxSizing: "border-box", zIndex: 3 }} />)}
          </Fragment>
        )}
        {!mini && !empty && onOpenIllo && !(imgPick && imgPick.sel) && (
          <button type="button" onClick={onOpenIllo} style={{ position: "absolute", right: "1cqw", top: "1cqw", minHeight: 32, padding: "0 1.3cqw", borderRadius: "1.1cqw", background: "rgba(255,255,255,0.96)", color: "#2B2A22", border: "0.25cqw solid #2B2A22", fontSize: "1.65cqw", fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "0.7cqw" }}>
            <Icon name="sparkle" size={15} /> Generate illustration
          </button>
        )}
      </div>
      {!mini && <TextBox k="cap" pick={pick} focus={focus} block><CreditLine img={img} /></TextBox>}
    </div>
  );
}

type AnimView = { steps: AnimStep[]; group: number; animate: boolean };

function AnimBox({ k, a, children, inline }: { k: string; a?: AnimView | null; children: ReactNode; inline?: boolean }) {
  if (!a) return <>{children}</>;
  const tl = timeline(a.steps);
  const mine = tl.items.filter((x) => x.step.key === k);
  if (mine.length === 0) return <div className="hm-an" style={inline ? { minWidth: 0 } : undefined} data-anim-key={k}>{children}</div>;
  const g = a.group;
  const first = mine[0];
  let visible = isExit(first.step.effect) ? true : first.group < g;
  let cls = "";
  let delay = 0;
  let dur = 0;
  let animating = false;
  mine.forEach((it) => {
    if (it.group > g) return;
    const exit = isExit(it.step.effect);
    if (it.group < g) { visible = !exit; return; }
    // current group
    if (!a.animate) { visible = !exit; return; }
    const base = tl.groupStart[g] ?? 0;
    if (exit) {
      visible = true;
      cls = it.step.effect === "fadeout" ? "hm-fadeout" : "hm-gone";
    } else {
      visible = true;
      const e = it.step.effect;
      cls = e === "flyin" || e === "wipe" ? "hm-" + e + "-" + it.step.dir : e === "appear" ? "" : "hm-" + e;
    }
    delay = Math.max(0, it.start - base);
    dur = it.dur;
    animating = true;
  });
  if (!visible && !animating) cls = "hm-hidden";
  const style: CSSProperties = { ...(inline ? { minWidth: 0 } : {}), ["--hm-dur" as string]: (dur / 1000) + "s", ["--hm-delay" as string]: (delay / 1000) + "s" };
  return <div key={cls + g + (a.animate ? "a" : "s")} className={"hm-an " + cls} style={style} data-anim-key={k} data-anim-class={cls}>{children}</div>;
}

type Focus = { keys: string[]; hl?: { box: string; text: string } | null } | null;

function TextBox({ k, pick, focus, children, block }: { k: string; pick?: BoxPick | null; focus?: Focus; children: ReactNode; block?: boolean }) {
  if (focus) {
    const on = focus.keys.indexOf(k) >= 0;
    return <span className="hm-tb" data-focus={on ? "1" : "0"} style={{ display: block ? "block" : "inline-block", maxWidth: "100%", position: "relative", opacity: on ? 1 : 0.28, outline: on ? "0.35cqw solid var(--d-slidea)" : "none", outlineOffset: "0.5cqw", borderRadius: "0.5cqw" }}>{children}</span>;
  }
  if (!pick) return <>{children}</>;
  const on = pick.sel.indexOf(k) >= 0;
  const handle: CSSProperties = { position: "absolute", width: 9, height: 9, borderRadius: 2, background: "#FFFFFF", border: "2px solid #7C9A78", boxSizing: "border-box", pointerEvents: "none" };
  return (
    <span className={"hm-tb" + (on ? " hm-tb-on" : "")} data-box={k} data-selected={on ? "1" : "0"}
      onMouseDown={(e) => { if (e.shiftKey) { e.preventDefault(); e.stopPropagation(); } }}
      onClick={(e) => { if ((e.target as HTMLElement).closest("button")) return; const ws = window.getSelection(); if (ws && !ws.isCollapsed && ws.toString().trim() !== "") return; if (e.shiftKey) { pick.onPick(k, true); return; } if (!on) pick.onPick(k, false); }}
      style={{ display: block ? "block" : "inline-block", maxWidth: "100%", position: "relative", borderRadius: "0.5cqw", outline: on ? "0.32cqw solid #7C9A78" : undefined, outlineOffset: "0.55cqw", cursor: on ? "text" : "pointer" }}>
      {children}
      {on && (
        <Fragment>
          <span aria-hidden="true" style={{ ...handle, left: -8, top: -8 }} />
          <span aria-hidden="true" style={{ ...handle, right: -8, top: -8 }} />
          <span aria-hidden="true" style={{ ...handle, left: -8, bottom: -8 }} />
          <span aria-hidden="true" style={{ ...handle, right: -8, bottom: -8 }} />
        </Fragment>
      )}
    </span>
  );
}

function SlideView({ s, editable, mini, onEdit, onOpenIllo, onGenNow, cite, anim, pick, focus, imgPick }: { s: Slide; editable?: boolean; mini?: boolean; onEdit?: (p: Partial<Slide>) => void; onOpenIllo?: () => void; onGenNow?: () => void; cite?: Cite; anim?: AnimView | null; pick?: BoxPick | null; focus?: Focus; imgPick?: ImgPick }) {
  const isQ = s.kind === "question";
  const isTitle = s.kind === "title";
  const bg = isTitle ? "var(--d-slidetint)" : isQ ? "var(--d-slidea)" : "var(--d-slidebg)";
  const ink = isQ ? "#FFFFFF" : "var(--d-slideink)";
  const setB = (k: number, t: string) => { if (onEdit) onEdit({ bullets: s.bullets.map((b, j) => (j === k ? t : b)) }); };
  const root: CSSProperties = { position: "relative", aspectRatio: "16 / 9", background: bg, color: ink, overflow: "hidden", borderRadius: "1.2cqw", fontFamily: "'Nunito','Segoe UI',system-ui,sans-serif", padding: "4.2cqw 5cqw" };
  let body: ReactNode;
  if (isTitle) {
    body = (
      <div style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: "2cqw", maxWidth: "74%", position: "relative", zIndex: 1 }}>
        <div style={{ fontSize: "2.6cqw", fontWeight: 800, color: "var(--d-slidea)" }}><TextBox k="sub" pick={pick} focus={focus}><Ed text={s.sub ?? ""} editable={editable} label="Subtitle" onEdit={(t) => onEdit && onEdit({ sub: t })} /></TextBox></div>
        <div style={{ fontSize: "6.4cqw", fontWeight: 900, lineHeight: 1.08 }}><TextBox k="title" pick={pick} focus={focus}><Ed text={s.title} editable={editable} label="Slide title" onEdit={(t) => onEdit && onEdit({ title: t })} cite={cite} /></TextBox></div>
        <div style={{ position: "absolute", right: "-34cqw", bottom: "-30cqw", width: 0, height: 0 }} />
      </div>
    );
  } else if (isQ) {
    body = (
      <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontSize: "5.2cqw", fontWeight: 900, lineHeight: 1.18, padding: "0 4cqw" }}>
        <AnimBox k="title" a={anim}><TextBox k="title" pick={pick} focus={focus}><Ed text={s.title} editable={editable} label="Question" onEdit={(t) => onEdit && onEdit({ title: t })} cite={cite} dark /></TextBox></AnimBox>
      </div>
    );
  } else if (s.kind === "image") {
    body = (
      <div style={{ height: "100%", display: "flex", flexDirection: "column", gap: "1.8cqw" }}>
        <div style={{ fontSize: "4.4cqw", fontWeight: 900, lineHeight: 1.1 }}><AnimBox k="title" a={anim}><TextBox k="title" pick={pick} focus={focus}><Ed text={s.title} editable={editable} label="Slide title" onEdit={(t) => onEdit && onEdit({ title: t })} cite={cite} /></TextBox></AnimBox></div>
        <div style={{ width: "66%", margin: "0 auto" }}>
          <AnimBox k="img" a={anim}><SlideImage s={s} mini={mini} big editable={editable} onOpenIllo={onOpenIllo} onGenNow={onGenNow} onEdit={onEdit} pick={pick} focus={focus} imgPick={imgPick} /></AnimBox>
        </div>
      </div>
    );
  } else {
    const hasImg = !!s.img;
    body = (
      <div style={{ height: "100%", display: "flex", flexDirection: "column", gap: "2.2cqw" }}>
        <div style={{ fontSize: "4.4cqw", fontWeight: 900, lineHeight: 1.1 }}><AnimBox k="title" a={anim}><TextBox k="title" pick={pick} focus={focus}><Ed text={s.title} editable={editable} label="Slide title" onEdit={(t) => onEdit && onEdit({ title: t })} cite={cite} /></TextBox></AnimBox></div>
        <div style={{ display: "grid", gridTemplateColumns: hasImg ? "1.1fr 1fr" : "1fr", gap: "3.4cqw", alignItems: "start", minHeight: 0 }}>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "1.7cqw" }}>
            {s.bullets.map((b, k) => (
              <AnimBox key={k} k={"b" + k} a={anim}><li style={{ display: "flex", gap: "1.5cqw", alignItems: "flex-start", fontSize: "2.85cqw", fontWeight: 700, lineHeight: 1.28 }}>
                <span aria-hidden="true" style={{ width: "1.5cqw", height: "1.5cqw", borderRadius: 999, background: "var(--d-slidec)", marginTop: "1.1cqw", flex: "none" }} />
                <TextBox k={"b" + k} pick={pick} focus={focus}><Ed text={b} editable={editable} label={"Bullet " + (k + 1)} onEdit={(t) => setB(k, t)} cite={cite} /></TextBox>
              </li></AnimBox>
            ))}
          </ul>
          {hasImg && <AnimBox k="img" a={anim}><SlideImage s={s} mini={mini} editable={editable} onOpenIllo={onOpenIllo} onGenNow={onGenNow} onEdit={onEdit} pick={pick} focus={focus} imgPick={imgPick} /></AnimBox>}
        </div>
      </div>
    );
  }
  return (
    <div className="hmd-slide">
      <div style={root} onClick={(e) => { if (pick && !(e.target as HTMLElement).closest(".hm-tb") && !(e.target as HTMLElement).closest("button")) pick.onPick("", false); }}>
        {isTitle && (
          <Fragment>
            <span aria-hidden="true" style={{ position: "absolute", right: "-6cqw", bottom: "-9cqw", width: "34cqw", height: "34cqw", borderRadius: 999, background: "var(--d-slideb)" }} />
            <span aria-hidden="true" style={{ position: "absolute", right: "12cqw", bottom: "10cqw", width: "13cqw", height: "13cqw", borderRadius: 999, background: "var(--d-slidea)" }} />
            <span aria-hidden="true" style={{ position: "absolute", right: "6cqw", top: "6cqw", width: "7cqw", height: "7cqw", borderRadius: 999, background: "var(--d-slidec)" }} />
          </Fragment>
        )}
        {body}
      </div>
    </div>
  );
}

/* ---------- shared pieces ---------- */

/* ---------- shared pieces ---------- */

function Check({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={label} onClick={(e) => { e.stopPropagation(); onClick(); }}
      style={{ width: 24, height: 24, borderRadius: 8, border: "2.5px solid " + (on ? "var(--d-accent)" : "var(--d-muted)"), background: on ? "var(--d-accent)" : "var(--d-surface)", color: "var(--d-onaccent)", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}>
      {on && <Icon name="check" size={16} stroke={3} />}
    </button>
  );
}

function TypeBadge({ s }: { s: Slide }) {
  if (!s.img || s.img.type === "empty") return null;
  const t = s.img.type;
  const icon: IconName = t === "open" ? "camera" : t === "doc" ? "file" : t === "ai" ? "sparkle" : "lock";
  const label = t === "open" ? "Open-license photo" : t === "doc" ? "From your document" : t === "ai" ? "AI-generated illustration" : "Your image, rights not verified";
  return (
    <span title={label} aria-label={label} role="img" style={{ position: "absolute", right: 5, bottom: 5, width: 24, height: 24, borderRadius: 999, display: "grid", placeItems: "center", background: t === "own" ? "#B3261E" : "#FFFFFF", color: t === "own" ? "#FFFFFF" : "#2B2A22", border: "2px solid " + (t === "own" ? "#7A1712" : "#2B2A22") }}>
      <Icon name={icon} size={13} />
    </span>
  );
}

function Thumb({ d, s, i }: { d: Deck; s: Slide; i: number }) {
  const aiAct = openAiAction(d);
  const aiThumb = aiAct ? aiTarget(d, aiAct) : null;
  const on = d.sel.indexOf(s.id) >= 0;
  const isCur = d.curId === s.id;
  const lk = d.isLocked(s.id);
  return (
    <div className="hmd-thumb" style={{ display: "grid", gridTemplateColumns: "22px 24px minmax(0,1fr)", gap: 6, alignItems: "start", position: "relative" }}>
      <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 900, color: isCur ? "var(--d-primary)" : "var(--d-muted)" }}>{i + 1}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, paddingTop: 6 }}>
        <Check on={on} onClick={() => d.toggle(s.id)} label={"Select slide " + (i + 1)} />
        <span className="hmd-grip" aria-hidden="true" title="Drag to reorder" style={{ color: "var(--d-muted)", display: "grid", placeItems: "center", cursor: "grab" }}><Icon name="grip" size={16} /></span>
        <button type="button" className={"hmd-lock" + (lk ? " hmd-lock-on" : "")} aria-pressed={lk} aria-label={(lk ? "Unlock slide " : "Lock slide ") + (i + 1)} title={lk ? "Unlock slide" : "Lock slide"} onClick={() => d.toggleLock(s.id)} style={{ width: 24, height: 24, borderRadius: 8, border: "none", background: lk ? "var(--d-ink)" : "transparent", color: lk ? "var(--d-surface)" : "var(--d-muted)", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}><Icon name={lk ? "lock" : "unlock"} size={15} /></button>
      </div>
      <div role="button" tabIndex={0} aria-label={"Slide " + (i + 1) + ": " + s.title + (isCur ? " (current)" : "")} onClick={() => d.setCurId(s.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); d.setCurId(s.id); } }}
        onContextMenu={(e) => { e.preventDefault(); d.setCurId(s.id); const r = e.currentTarget.getBoundingClientRect(); const host = (e.currentTarget.closest(".hmd") as HTMLElement).getBoundingClientRect(); d.setSlideMenu({ id: s.id, x: r.right - host.left + 6, y: Math.min(r.top - host.top, host.height - 110) }); }}
        title="Drag to reorder. Right-click for slide options"
        data-thumb-id={s.id} className={aiThumb && aiThumb.ids.indexOf(s.id) >= 0 ? "hm-thumbwill" : undefined}
        style={{ position: "relative", cursor: "grab", borderRadius: 10, overflow: "visible", border: "3px solid " + (isCur ? "var(--d-primary)" : on ? "var(--d-accent)" : "var(--d-border)"), background: "var(--d-surface)" }}>
        <div style={{ pointerEvents: "none", borderRadius: 7, overflow: "hidden", opacity: aiThumb && aiThumb.ids.indexOf(s.id) < 0 ? 0.5 : 1 }}><SlideView s={s} mini /></div>
        {aiThumb && aiThumb.ids.indexOf(s.id) >= 0 && <span className="hm-willtag" data-thumb-will={s.id} style={{ left: 6, bottom: 6 }}>Will change</span>}
        {aiThumb && aiThumb.skipped.indexOf(s.id) >= 0 && <span data-thumb-skip={s.id} style={{ position: "absolute", left: 6, bottom: 6, zIndex: 6, display: "inline-flex", alignItems: "center", gap: 4, background: "var(--d-ink)", color: "var(--d-surface)", fontSize: 10.5, fontWeight: 900, lineHeight: 1, padding: "4px 7px", borderRadius: 999, whiteSpace: "nowrap", pointerEvents: "none" }}><Icon name="lock" size={11} /> Skipped (locked)</span>}
        {on && <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "var(--d-accent)", opacity: 0.14, pointerEvents: "none" }} />}
        <TypeBadge s={s} />
        {d.anims[s.id] && <span role="img" aria-label="Animated slide" title="Animated slide" style={{ position: "absolute", left: 5, top: 5, width: 22, height: 22, borderRadius: 999, display: "grid", placeItems: "center", background: "var(--d-primary)", color: "var(--d-primaryink)", border: "2px solid var(--d-primarydeep)" }}><Icon name="motion" size={12} /></span>}
        {lk && <span role="img" aria-label="Locked slide" title="Locked slide" style={{ position: "absolute", right: 5, top: 5, width: 22, height: 22, borderRadius: 999, display: "grid", placeItems: "center", background: "var(--d-ink)", color: "var(--d-surface)", border: "2px solid var(--d-ink)" }}><Icon name="lock" size={12} /></span>}
        {d.flags.indexOf(s.id) >= 0 && <span className="hm-tip" role="img" aria-label="Flagged while presenting" tabIndex={0} data-present-flag={s.id} style={{ position: "absolute", right: 8, bottom: 7, width: 24, height: 24, borderRadius: 999, display: "grid", placeItems: "center", background: "#C4654A", color: "#FFFFFF", border: "2px solid #9E4C36", boxShadow: "0 2px 0 #9E4C36", zIndex: 3 }}><Icon name="flag" size={13} /><span className="hm-tipbox" role="tooltip" style={{ left: "auto", right: 0, transform: "none", bottom: "130%" }}>Flagged while presenting</span></span>}
      </div>
    </div>
  );
}

function Nudge({ d }: { d: Deck }) {
  if (!d.nudge || d.styleState === "set") return null;
  return (
    <div role="note" style={{ display: "inline-flex", alignItems: "center", gap: 8, alignSelf: "flex-start", maxWidth: "100%", background: "var(--d-accentsoft)", border: "2px solid var(--d-accentshadow)", borderRadius: 999, padding: "3px 4px 3px 12px", color: "var(--d-ink)", fontSize: 13.5, fontWeight: 700 }}>
      <span style={{ color: "var(--d-accentink)", display: "inline-flex" }}><Icon name="sparkle" size={16} /></span>
      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Want future decks to sound like you?</span>
      <button type="button" onClick={() => d.setModal("style")} style={{ minHeight: 28, padding: "0 10px", borderRadius: 999, border: "none", background: "var(--d-primary)", color: "var(--d-primaryink)", fontWeight: 800, fontSize: 13, cursor: "pointer", whiteSpace: "nowrap" }}>Set up My style</button>
      <button type="button" aria-label="Dismiss" title="Dismiss" onClick={() => d.setNudge(false)} style={{ width: 28, height: 28, borderRadius: 999, border: "none", background: "transparent", color: "var(--d-muted)", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}><Icon name="x" size={15} /></button>
    </div>
  );
}

/* ---------- notes with numbered citations ---------- */

function CitedText({ d, text }: { d: Deck; text: string }) {
  const SOURCES = BASE_SOURCES.concat(d.chatSources);
  const parts = text.split(/(\[\d+\])/);
  return (
    <Fragment>
      {parts.map((p, i) => {
        const m = /^\[(\d+)\]$/.exec(p);
        if (!m) return <span key={i}>{p}</span>;
        const n = parseInt(m[1], 10);
        const src = SOURCES.find((x) => x.n === n);
        const on = d.hl === n;
        return (
          <button key={i} type="button" onClick={() => d.setHl(on ? null : n)} aria-pressed={on} title={src ? src.name : "Source"} aria-label={"Source " + n + (src ? ": " + src.name : "")}
            style={{ margin: "0 2px", padding: "0 5px", minHeight: 22, borderRadius: 7, border: "2px solid var(--d-accent)", background: on ? "var(--d-accent)" : "var(--d-accentsoft)", color: on ? "var(--d-onaccent)" : "var(--d-accentink)", fontWeight: 900, fontSize: 13, cursor: "pointer", verticalAlign: "baseline", fontFamily: "inherit", boxShadow: on ? "0 0 0 3px var(--d-slidec)" : "none" }}>[{n}]</button>
        );
      })}
    </Fragment>
  );
}

function NotesArea({ d }: { d: Deck }) {
  const s = d.cur;
  return (
    <section aria-label="Speaker notes" style={{ background: "var(--d-surface)", border: "2px solid var(--d-border)", borderRadius: 16, padding: "10px 14px 12px", minHeight: 112 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 900, color: "var(--d-muted)", marginBottom: 4 }}>
        <Icon name="notes" size={17} /> Speaker notes <span style={{ fontWeight: 700 }}>· slide {d.curIndex + 1}</span>
      </div>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, fontWeight: 600, color: "var(--d-ink)" }}>
        {s.notes === "" ? <span style={{ color: "var(--d-muted)" }}>Click to add speaker notes</span> : <CitedText d={d} text={s.notes} />}
      </p>
    </section>
  );
}

/* ---------- sources panel on the right ---------- */

function SourcesPanel({ d }: { d: Deck }) {
  const SOURCES = BASE_SOURCES.concat(d.chatSources);
  return (
    <aside aria-label="Sources" className="hmd-scroll" style={{ borderLeft: "2px solid var(--d-border)", background: "var(--d-surface)", overflowY: "auto", padding: "14px 14px 90px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <h3 style={{ ...h3, fontSize: 16 }}><Icon name="list" size={19} /> Sources</h3>
        <span style={{ marginLeft: "auto", fontSize: 12.5, fontWeight: 800, color: "var(--d-muted)" }}>{SOURCES.length} used</span>
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--d-muted)", lineHeight: 1.35 }}>Click a [number] on a slide or in the notes, or click a source here.</div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {SOURCES.map((x) => {
          const on = d.hl === x.n;
          const used = usedOn(x.n, d.slides);
          const icon: IconName = x.kind === "web" ? "globe" : x.kind === "pdf" ? "file" : x.kind === "image" ? "camera" : "lock";
          return (
            <li key={x.n}>
              <button type="button" onClick={() => d.setHl(on ? null : x.n)} aria-pressed={on} style={{ width: "100%", textAlign: "left", cursor: "pointer", display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 10px", borderRadius: 14, border: "2px solid " + (on ? "var(--d-accent)" : "var(--d-border)"), background: on ? "var(--d-accentsoft)" : "var(--d-surface)", color: "var(--d-ink)", boxShadow: on ? "0 0 0 3px var(--d-slidec)" : "none" }}>
                <span style={{ minWidth: 30, height: 26, padding: "0 4px", borderRadius: 8, background: on ? "var(--d-accent)" : "var(--d-accentsoft)", color: on ? "var(--d-onaccent)" : "var(--d-accentink)", fontWeight: 900, fontSize: 12.5, display: "grid", placeItems: "center", flex: "none" }}>[{x.n}]</span>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 800, lineHeight: 1.25 }}>{x.name}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: x.kind === "own" ? "var(--d-danger)" : "var(--d-muted)", marginTop: 3, flexWrap: "wrap" }}>
                    <Icon name={icon} size={13} /> {x.detail}
                  </span>
                  {used.length > 0 && <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--d-muted)", marginTop: 2 }}>Slide{used.length > 1 ? "s" : ""} {used.join(", ")}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => d.say("Adding a source opens a box for a link or a file.")} style={{ ...btn("ghost", true), width: "100%" }}><Icon name="plus" size={16} /> Add a source</button>
    </aside>
  );
}

/* ---------- header: individual deck ---------- */

function DeckHeader({ d }: { d: Deck }) {
  return (
    <header className="hm-hdr" style={{ background: "var(--d-surface)", padding: "10px 18px", display: "flex", alignItems: "center", gap: 14, flexWrap: "nowrap", position: "relative", zIndex: 30 }}>
      <button type="button" aria-label="Back to home" title="Back to home" onClick={() => d.say("Goes back to the home screen. Your deck is saved.")} style={{ ...iconBtn, borderRadius: 12 }}><Icon name="back" size={19} /></button>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "0 1 auto" }}>
        <span style={{ fontSize: 11.5, fontWeight: 900, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--d-muted)" }}>Biology 3rd period</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span className="hm-dtitle" style={{ fontSize: 21, fontWeight: 900, lineHeight: 1.15, color: "var(--d-ink)", whiteSpace: "nowrap" }}>Inside the leaf: where light becomes sugar</span>
          <button type="button" onClick={() => d.say("New deck returns home to build a new deck.")} title="Build a new deck" style={{ ...btn("ghost", true), minHeight: 28, padding: "0 9px", borderRadius: 999, fontSize: 12.5, whiteSpace: "nowrap", flex: "none" }}><Icon name="plus" size={14} stroke={2.6} /> New deck</button>
        </span>
      </div>
      <div style={{ position: "relative", marginLeft: 6 }}>
        <button type="button" aria-expanded={d.ctxOpen} onClick={() => d.setCtxOpen(!d.ctxOpen)} className="hm-ctxbtn" style={{ ...btn("soft", true), borderRadius: 999, minHeight: 36 }}>
          <Icon name="book" size={16} /> Lesson context <Icon name="chevD" size={15} />
        </button>
        {d.ctxOpen && (
          <div role="dialog" aria-label="Lesson context" style={{ position: "absolute", top: "calc(100% + 10px)", left: 0, width: 340, zIndex: 50, background: "var(--d-surface)", border: "3px solid var(--d-ink)", borderRadius: 18, padding: 16, boxShadow: "0 7px 0 var(--d-accentshadow), 0 18px 34px rgba(0,0,0,0.25)" }}>
            <div style={{ fontSize: 16, fontWeight: 900, marginBottom: 8 }}>Lesson context</div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--d-muted)", marginBottom: 10 }}>The AI uses this every time it writes or rewrites a slide in this deck.</div>
            {[["Topic", "Photosynthesis"], ["Level", "Grade 7"], ["Class length", "45 minutes, about 12 slides"], ["Slide language", "English"], ["Text density", "Balanced"], ["Sources", "Use only my sources"]].map((r) => (
              <div key={r[0]} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "6px 0", borderTop: "1.5px solid var(--d-border)", fontSize: 14.5 }}>
                <span style={{ fontWeight: 700, color: "var(--d-muted)" }}>{r[0]}</span><span style={{ fontWeight: 800, textAlign: "right" }}>{r[1]}</span>
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button type="button" onClick={() => { d.setCtxOpen(false); d.say("Editing the context opens the same fields as the build box."); }} style={btn("soft", true)}><Icon name="pencil" size={16} /> Edit context</button>
              <button type="button" onClick={() => d.setCtxOpen(false)} style={btn("ghost", true)}>Close</button>
            </div>
          </div>
        )}
      </div>
      <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, fontWeight: 800, color: "var(--d-accentink)" }}><Icon name="check" size={16} stroke={3} /> Saved</span>
      <div style={{ position: "relative", marginLeft: 6, display: "inline-flex", flex: "none" }}>
        <button type="button" aria-label="Present from current slide" title="Present from current slide" onClick={() => d.startPresent(false)} style={{ minHeight: 36, padding: "0 12px 0 10px", borderRadius: "12px 0 0 12px", border: "2px solid var(--d-primarydeep)", borderRight: "none", background: "var(--d-primary)", color: "var(--d-primaryink)", display: "inline-flex", alignItems: "center", gap: 7, fontFamily: "inherit", fontWeight: 900, fontSize: 14, cursor: "pointer", boxShadow: "0 4px 0 var(--d-primarydeep)" }}><Icon name="play" size={16} /> Present</button>
        <button type="button" aria-label="Present options" aria-haspopup="menu" aria-expanded={d.presentMenu} onClick={() => d.setPresentMenu(!d.presentMenu)} style={{ minHeight: 36, width: 28, borderRadius: "0 12px 12px 0", border: "2px solid var(--d-primarydeep)", borderLeft: "2px solid var(--d-primarydeep)", background: "var(--d-primary)", color: "var(--d-primaryink)", display: "grid", placeItems: "center", cursor: "pointer", padding: 0, boxShadow: "0 4px 0 var(--d-primarydeep)" }}><Icon name="chevD" size={15} stroke={2.5} /></button>
        {d.presentMenu && (
          <div role="menu" aria-label="Present options" style={{ position: "absolute", top: "calc(100% + 10px)", right: 0, minWidth: 190, zIndex: 60, background: "var(--d-surface)", border: "3px solid var(--d-ink)", borderRadius: 14, padding: 6, boxShadow: "0 6px 0 var(--d-accentshadow), 0 16px 30px rgba(0,0,0,0.25)" }}>
            <button type="button" role="menuitem" onClick={() => d.startPresent(true)} style={{ width: "100%", minHeight: 38, padding: "0 10px", borderRadius: 9, border: "none", background: "transparent", color: "var(--d-ink)", display: "flex", alignItems: "center", gap: 8, fontFamily: "inherit", fontWeight: 800, fontSize: 14, cursor: "pointer", whiteSpace: "nowrap" }}><Icon name="play" size={15} /> Present from start</button>
          </div>
        )}
      </div>
      <button type="button" onClick={d.exportPdf} style={{ ...btn("primary", true), marginLeft: 6 }}><Icon name="download" size={17} /> Export PDF</button>
      
      
    </header>
  );
}

/* ---------- toolbar row, like Google Slides ---------- */

function TbIcon({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} style={{ width: 32, height: 36, borderRadius: 10, border: "none", background: "transparent", color: "var(--d-ink)", display: "inline-grid", placeItems: "center", cursor: "pointer", padding: 0 }}>
      <Icon name={icon} size={19} />
    </button>
  );
}
function TbText({ children, label, onClick }: { children: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} style={{ minWidth: 34, minHeight: 36, padding: "0 6px", borderRadius: 10, border: "none", background: "transparent", color: "var(--d-ink)", fontWeight: 900, fontSize: 16, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
      {children}
    </button>
  );
}
const tbSep = <span aria-hidden="true" style={{ width: 2, height: 24, background: "var(--d-border)", borderRadius: 2, margin: "0 2px", flex: "none" }} />;


/* ---------- AI target descriptions: say explicitly what will be edited ---------- */

type AiAction = "regen" | "animate" | "image";
type AiTarget = { action: AiAction; kind: "slide" | "slides" | "boxes" | "highlight" | "image"; ids: string[]; skipped: string[]; boxes: string[]; text?: string; currentIn: boolean };

function slideNum(d: Deck, id: string): number { return d.slides.findIndex((s) => s.id === id) + 1; }
function slideParts(s: Slide, image: boolean): string {
  const p: string[] = ["title"];
  if (s.kind === "title" && s.sub) p.push("subtitle");
  if (s.bullets.length > 0) p.push(s.bullets.length + (s.bullets.length === 1 ? " bullet" : " bullets"));
  if (image && s.img) p.push("1 image");
  return p.join(", ");
}
function shortText(t: string, n = 28): string { const x = t.trim(); return x.length > n ? x.slice(0, n).trim() + "…" : x; }

function aiTarget(d: Deck, action: AiAction): AiTarget {
  const unlocked = (ids: string[]) => ids.filter((id) => !d.isLocked(id));
  const lockedIn = (ids: string[]) => ids.filter((id) => d.isLocked(id));
  if (action === "image") {
    if (d.illoReplace) return { action, kind: "image", ids: [d.curId], skipped: [], boxes: [], currentIn: true };
    if (d.sel.length > 0) return { action, kind: "slides", ids: unlocked(d.sel), skipped: lockedIn(d.sel), boxes: [], currentIn: d.sel.indexOf(d.curId) >= 0 };
    return { action, kind: "slide", ids: [d.illoId], skipped: [], boxes: [], currentIn: d.illoId === d.curId };
  }
  if (action === "regen") {
    const sc = d.scope;
    if (sc.kind === "highlight" && !d.curLocked) return { action, kind: "highlight", ids: [d.curId], skipped: [], boxes: [sc.box], text: sc.text, currentIn: true };
    if (sc.kind === "boxes" && !d.curLocked) return { action, kind: "boxes", ids: [d.curId], skipped: [], boxes: sc.keys, currentIn: true };
    if (sc.kind === "slides" && d.sel.length > 0) return { action, kind: "slides", ids: unlocked(sc.ids), skipped: lockedIn(sc.ids), boxes: [], currentIn: sc.ids.indexOf(d.curId) >= 0 };
    return { action, kind: "slide", ids: d.curLocked ? [] : [d.curId], skipped: d.curLocked ? [d.curId] : [], boxes: [], currentIn: true };
  }
  // animate
  const boxMode = d.sel.length === 0 && !d.curLocked && (d.boxSel.length > 0 || d.imgSel);
  if (boxMode) return { action, kind: d.boxSel.length > 0 ? "boxes" : "image", ids: [d.curId], skipped: [], boxes: d.boxSel.length > 0 ? d.boxSel : ["img"], currentIn: true };
  if (d.sel.length > 0) return { action, kind: "slides", ids: unlocked(d.sel), skipped: lockedIn(d.sel), boxes: [], currentIn: d.sel.indexOf(d.curId) >= 0 };
  return { action, kind: "slide", ids: d.curLocked ? [] : [d.curId], skipped: d.curLocked ? [d.curId] : [], boxes: [], currentIn: true };
}

function willEditLine(d: Deck, t: AiTarget): string {
  const skipped = t.skipped.length > 0 ? " · " + t.skipped.map((id) => "slide " + slideNum(d, id)).join(", ") + " skipped (locked)" : "";
  if (t.kind === "highlight") return "Will edit: highlighted text: '" + shortText(t.text ?? "") + "' (slide " + slideNum(d, t.ids[0]) + ")";
  if (t.kind === "boxes") return "Will edit: " + (t.boxes.length === 1 ? "1 text box" : t.boxes.length + " text boxes") + " on slide " + slideNum(d, t.ids[0]);
  if (t.kind === "image") return "Will edit: the image on slide " + slideNum(d, t.ids[0]);
  if (t.action === "image") {
    const verb = "Will add: ";
    if (t.kind === "slides") return (t.ids.length === 0 ? "Will add: nothing" : verb + "a new image to " + (t.ids.length === 1 ? "slide " + slideNum(d, t.ids[0]) : t.ids.length + " slides (" + t.ids.map((id) => slideNum(d, id)).join(", ") + ")")) + skipped;
    return verb + "a new image to slide " + slideNum(d, t.ids[0]);
  }
  if (t.kind === "slides") {
    if (t.ids.length === 0) return "Will edit: nothing" + skipped;
    if (t.ids.length === 1) { const s = d.slides.find((x) => x.id === t.ids[0]); return "Will edit: slide " + slideNum(d, t.ids[0]) + (s ? " (" + slideParts(s, t.action === "regen") + ")" : "") + skipped; }
    return "Will edit: " + t.ids.length + " slides (" + t.ids.map((id) => slideNum(d, id)).join(", ") + ")" + skipped;
  }
  if (t.ids.length === 0) return "Will edit: nothing" + skipped;
  const s = d.slides.find((x) => x.id === t.ids[0]);
  return "Will edit: slide " + slideNum(d, t.ids[0]) + (s ? " (" + slideParts(s, t.action === "regen") + ")" : "");
}

function aiButtonLabel(d: Deck, t: AiTarget): string {
  const verb = t.action === "regen" ? "Regenerate" : "Animate";
  if (t.action === "image") {
    if (t.kind === "image") return "Replace image";
    if (t.kind === "slides") return t.ids.length === 1 ? "Add image to slide " + slideNum(d, t.ids[0]) : "Add image to " + t.ids.length + " slides";
    return "Add image to slide " + slideNum(d, t.ids[0]);
  }
  if (t.kind === "highlight") return "Regenerate highlighted text";
  if (t.kind === "boxes") return verb + " " + (t.boxes.length === 1 ? "1 text box" : t.boxes.length + " text boxes");
  if (t.kind === "image") return "Animate image";
  if (t.ids.length === 0) return verb;
  if (t.kind === "slides" && t.ids.length > 1) return verb + " " + t.ids.length + " slides";
  return verb + " slide " + slideNum(d, t.ids[0]);
}

function aiBadge(d: Deck, t: AiTarget): string {
  if (t.kind === "highlight") return "Highlighted text";
  if (t.kind === "boxes") return t.boxes.length === 1 ? "1 box" : t.boxes.length + " boxes";
  if (t.kind === "image") return "Image";
  if (t.kind === "slides") return t.ids.length + t.skipped.length === 1 ? "Slide " + slideNum(d, (t.ids[0] ?? t.skipped[0])) : (t.ids.length + t.skipped.length) + " slides";
  return "Slide " + slideNum(d, t.ids[0] ?? t.skipped[0] ?? d.curId);
}

function openAiAction(d: Deck): AiAction | null {
  if (d.regenOpen) return "regen";
  if (d.animOpen) return "animate";
  if (d.modal === "illo") return "image";
  return null;
}

function WillEditLine({ d, t, onChange }: { d: Deck; t: AiTarget; onChange?: () => void }) {
  return (
    <div data-will-edit="1" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "7px 11px", borderRadius: 11, background: "#FBEDE7", border: "2px solid #E3B3A3", color: "var(--d-ink)", fontSize: 13.5, lineHeight: 1.35 }}>
      <span style={{ width: 9, height: 9, borderRadius: 999, background: "#C4654A", flex: "none" }} aria-hidden="true" />
      <strong style={{ fontWeight: 900 }}>{willEditLine(d, t)}</strong>
      {onChange && <button type="button" onClick={onChange} style={{ marginLeft: "auto", background: "transparent", border: "none", padding: 0, color: "var(--d-accentink)", fontFamily: "inherit", fontWeight: 800, fontSize: 13, cursor: "pointer", textDecoration: "underline", whiteSpace: "nowrap" }}>Change selection</button>}
    </div>
  );
}

function Toolbar({ d }: { d: Deck }) {
  const n = d.targets.length;
  const scope = d.sel.length > 0 ? n + " selected slide" + (n === 1 ? "" : "s") : "slide " + (d.curIndex + 1);
  const aiOff = d.targets.every((id) => d.isLocked(id));
  const offStyle: CSSProperties = aiOff ? { opacity: 0.45, cursor: "not-allowed", boxShadow: "none" } : {};
  const fmt = (what: string) => d.say(what + " applies to the text you have selected on the slide.");
  const seg = (on: boolean): CSSProperties => ({ minHeight: 30, padding: "0 8px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 800, fontSize: 13.5, background: on ? "var(--d-segon)" : "transparent", color: on ? "var(--d-segonink)" : "var(--d-ink)", boxShadow: on ? "0 2px 0 var(--d-segshadow)" : "none", whiteSpace: "nowrap" });
  const noStyle = d.styleState !== "set";
  return (
    <div role="toolbar" aria-label="Editing toolbar" style={{ background: "var(--d-soft)", borderTop: "2px solid var(--d-border)", borderBottom: "2px solid var(--d-border)", padding: "6px 10px", display: "flex", alignItems: "center", gap: 1, flexWrap: "nowrap", position: "relative", zIndex: 20 }}>
      <TbIcon icon="undo" label="Undo" onClick={() => d.say("Undo goes back one change.")} />
      <TbIcon icon="redo" label="Redo" onClick={() => d.say("Redo brings back the change you undid.")} />
      {tbSep}
      <span style={{ position: "relative", display: "inline-flex" }}>
        <TbIcon icon="plus" label="Add slide after the current slide" onClick={() => d.setAddMenu(d.addMenu === "toolbar" ? null : "toolbar")} />
        {d.addMenu === "toolbar" && <AddSlideMenu d={d} style={{ top: "calc(100% + 6px)", left: 0 }} />}
      </span>
      {tbSep}
      <TbText label="Bold" onClick={() => fmt("Bold")}><span style={{ fontWeight: 900 }}>B</span></TbText>
      <TbText label="Italic" onClick={() => fmt("Italic")}><span style={{ fontStyle: "italic", fontWeight: 800 }}>I</span></TbText>
      <TbText label="Underline" onClick={() => fmt("Underline")}><span style={{ textDecoration: "underline", fontWeight: 800 }}>U</span></TbText>
      <TbIcon icon="listBullet" label="Bulleted list" onClick={() => fmt("Bulleted list")} />
      <TbIcon icon="image" label="Insert image" onClick={() => d.say("Insert image: upload a picture or pick an open-license one. Every image gets its attribution line.")} />
      {tbSep}
      <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "nowrap", padding: "2px 0" }}>
        <span className="hm-tip hm-aibadge" title={aiOff ? "Slide is locked. Unlock to use AI" : undefined}><button type="button" aria-haspopup="dialog" aria-expanded={d.regenOpen} disabled={aiOff} onClick={d.regenerate} style={{ ...btn("primary", true), ...offStyle, minHeight: 36, borderRadius: 11, padding: "0 11px" }}><Icon name="sparkle" size={16} /> Regenerate text</button>{aiOff ? <span className="hm-tipbox" role="tooltip">Slide is locked. Unlock to use AI</span> : <span className="hm-tipbox hm-badge" role="tooltip">{aiBadge(d, aiTarget(d, "regen"))}</span>}</span>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <div className="hm-tip hm-aibadge" role="radiogroup" aria-label="Writing style" style={{ display: "inline-flex", background: "var(--d-segbg)", border: "2px solid var(--d-border)", borderRadius: 11, padding: 2, gap: 2 }}>
            <button type="button" role="radio" aria-checked={d.style === "mine"} aria-haspopup="dialog" disabled={aiOff} onClick={() => d.openRegen("mine")} style={{ ...seg(d.regenOpen && d.style === "mine"), ...(aiOff ? { opacity: 0.45, cursor: "not-allowed" } : {}) }}>In my style</button>
            <button type="button" role="radio" aria-checked={d.style === "suggested"} aria-haspopup="dialog" disabled={aiOff} onClick={() => d.openRegen("suggested")} style={{ ...seg(d.regenOpen && d.style === "suggested"), ...(aiOff ? { opacity: 0.45, cursor: "not-allowed" } : {}) }}>Suggested style</button>
            {!aiOff && <span className="hm-tipbox hm-badge" role="tooltip">{aiBadge(d, aiTarget(d, "regen"))}</span>}
          </div>
          
        </div>
        <span className="hm-tip hm-aibadge" title={d.curLocked ? "Slide is locked. Unlock to use AI" : undefined}><button type="button" disabled={d.curLocked} onClick={d.barIllo} style={{ ...btn("soft", true), minHeight: 36, borderRadius: 11, padding: "0 11px", ...(d.curLocked ? { opacity: 0.45, cursor: "not-allowed", boxShadow: "none" } : {}) }}><Icon name="image" size={16} /> Add image</button>{d.curLocked ? <span className="hm-tipbox" role="tooltip">Slide is locked. Unlock to use AI</span> : <span className="hm-tipbox hm-badge" role="tooltip">{d.sel.length > 0 ? (d.sel.length === 1 ? "Slide " + slideNum(d, d.sel[0]) : d.sel.length + " slides") : d.imgSel ? "Image" : "Slide " + (d.curIndex + 1)}</span>}</span>
      </div>
      {tbSep}
      <span className="hm-tip hm-aibadge" title={aiOff ? "Slide is locked. Unlock to use AI" : undefined}><button type="button" aria-haspopup="dialog" aria-expanded={d.animOpen} disabled={aiOff} onClick={() => { d.setRegenOpen(false); d.setAnimOpen(!d.animOpen); }} style={{ ...btn("soft", true), minHeight: 36, borderRadius: 11, padding: "0 11px", ...offStyle }}><Icon name="motion" size={16} /> Animate</button>{aiOff ? <span className="hm-tipbox" role="tooltip">Slide is locked. Unlock to use AI</span> : <span className="hm-tipbox hm-badge" role="tooltip">{aiBadge(d, aiTarget(d, "animate"))}</span>}</span>
      {tbSep}
      <button type="button" onClick={() => d.setModal("style")} style={{ minHeight: 36, padding: "0 6px", borderRadius: 10, border: "none", background: "transparent", color: "var(--d-ink)", fontWeight: 800, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }} title="Set up or review your writing style">
        <Icon name="pencil" size={17} /> My style
        {d.styleState === "set" && <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 12, fontWeight: 900, color: "var(--d-accentink)", background: "var(--d-accentsoft)", borderRadius: 999, padding: "1px 7px" }}><Icon name="check" size={12} stroke={3} /> Style set</span>}
      </button>
      {tbSep}
      <button type="button" onClick={d.removeSel} aria-label={"Delete " + scope} title={"Delete " + scope} style={{ minHeight: 36, padding: "0 6px", borderRadius: 10, border: "none", background: "transparent", color: "var(--d-danger)", fontWeight: 800, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}><Icon name="trash" size={18} /> <span className="hm-dellabel">Delete</span></button>
      
    </div>
  );
}


const WISH_CHIPS = ["Shorter", "Simpler words", "More examples", "More engaging", "Fix tone"];

function RegenPopup({ d }: { d: Deck }) {
  const n = d.targets.length;
  const sc = d.scope;
  const short = (t: string) => (t.length > 32 ? t.slice(0, 32).trim() + "…" : t);
  const scope = sc.kind === "highlight" ? "Applies to highlighted text: '" + short(sc.text) + "'" : sc.kind === "boxes" ? "Applies to " + (sc.keys.length === 1 ? "this text box" : sc.keys.length + " text boxes") : sc.kind === "slides" ? (d.lockedInTargets > 0 ? "Applies to " + (sc.ids.length - d.lockedInTargets) + " slide" + (sc.ids.length - d.lockedInTargets === 1 ? "" : "s") + " · " + d.lockedInTargets + " locked slide" + (d.lockedInTargets === 1 ? "" : "s") + " skipped" : "Applies to " + sc.ids.length + " selected slide" + (sc.ids.length === 1 ? "" : "s")) : d.curLocked ? "This slide is locked. Unlock to use AI" : "Applies to this slide";
  const noStyle = d.styleState !== "set";
  const seg = (on: boolean): CSSProperties => ({ minHeight: 34, padding: "0 14px", borderRadius: 9, border: "none", cursor: "pointer", fontWeight: 800, fontSize: 14, background: on ? "var(--d-segon)" : "transparent", color: on ? "var(--d-segonink)" : "var(--d-ink)", boxShadow: on ? "0 2px 0 var(--d-segshadow)" : "none", whiteSpace: "nowrap" });
  const addChip = (c: string) => {
    const cur = d.wish.trim();
    if (cur.toLowerCase().indexOf(c.toLowerCase()) >= 0) return;
    d.setWish(cur === "" ? c : cur.replace(/[.,;]$/, "") + ", " + c.toLowerCase());
  };
  return (
    <div role="dialog" aria-label="Regenerate text" style={{ position: "absolute", top: 124, left: "50%", transform: "translateX(-50%)", width: 470, maxHeight: 600, overflowY: "auto", boxSizing: "border-box", zIndex: 55, background: "var(--d-surface)", color: "var(--d-ink)", border: "3px solid var(--d-ink)", borderRadius: 20, padding: "14px 18px", boxShadow: "0 8px 0 var(--d-accentshadow), 0 22px 44px rgba(0,0,0,0.28)" }}>
      <span aria-hidden="true" style={{ position: "absolute", top: -10, left: "50%", marginLeft: -9, width: 16, height: 16, background: "var(--d-surface)", borderLeft: "3px solid var(--d-ink)", borderTop: "3px solid var(--d-ink)", transform: "rotate(45deg)" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <span style={{ color: "var(--d-accentink)", display: "inline-flex" }}><Icon name="sparkle" size={22} /></span>
        <strong style={{ fontSize: 18 }}>Regenerate text</strong>
        <button type="button" aria-label="Close" onClick={() => d.setRegenOpen(false)} style={{ marginLeft: "auto", width: 32, height: 32, borderRadius: 10, border: "none", background: "transparent", color: "var(--d-muted)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="x" size={17} /></button>
      </div>
      <div style={{ fontSize: 13, fontWeight: 900, color: "var(--d-muted)", marginBottom: 5 }}>Style</div>
      <div role="radiogroup" aria-label="Writing style" style={{ display: "inline-flex", background: "var(--d-segbg)", border: "2px solid var(--d-border)", borderRadius: 12, padding: 3, gap: 2 }}>
        <button type="button" role="radio" aria-checked={d.style === "mine"} onClick={() => d.setStyle("mine")} style={seg(d.style === "mine")}>In my style</button>
        <button type="button" role="radio" aria-checked={d.style === "suggested"} onClick={() => d.setStyle("suggested")} style={seg(d.style === "suggested")}>Suggested style</button>
      </div>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--d-muted)", marginTop: 7, lineHeight: 1.4 }}>
        {d.style === "mine" ? (
          noStyle ? (
            <span>No style yet: <button type="button" onClick={() => { d.setRegenOpen(false); d.setModal("style"); }} style={{ background: "transparent", border: "none", padding: 0, color: "var(--d-accentink)", fontWeight: 800, fontSize: 13.5, cursor: "pointer", textDecoration: "underline" }}>set up My style</button>. Until then it uses a neutral teacher voice.</span>
          ) : (
            <span>Your style: Friendly, short sentences, grade 6–7 reading level, uses questions to open a topic.</span>
          )
        ) : (
          <span>A fresh style proposed by the AI. You see it before anything changes.</span>
        )}
      </div>
      <label htmlFor="regen-wish" style={{ display: "block", fontSize: 14, fontWeight: 900, margin: "14px 0 0" }}>What should change?</label>
      <textarea id="regen-wish" value={d.wish} onChange={(e: ChangeEvent<HTMLTextAreaElement>) => d.setWish(e.target.value)} rows={3} placeholder="e.g. too wordy, make it more hands-on, explain it like I'm 12"
        style={{ width: "100%", boxSizing: "border-box", marginTop: 6, padding: 11, borderRadius: 13, border: "2.5px solid var(--d-accent)", background: "var(--d-surface)", color: "var(--d-ink)", fontFamily: "inherit", fontSize: 15, fontWeight: 600, lineHeight: 1.4, resize: "vertical" }} />
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 9 }}>
        {WISH_CHIPS.map((c) => (
          <button key={c} type="button" onClick={() => addChip(c)} style={{ minHeight: 32, padding: "0 12px", borderRadius: 999, border: "2px solid var(--d-accentshadow)", background: "var(--d-accentsoft)", color: "var(--d-accentink)", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="plus" size={13} stroke={2.5} /> {c}</button>
        ))}
      </div>
      <div style={{ marginTop: 13 }}><WillEditLine d={d} t={aiTarget(d, "regen")} onChange={() => d.setRegenOpen(false)} /></div>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
        <button type="button" onClick={() => d.setRegenOpen(false)} style={btn("ghost", true)}>Cancel</button>
        <button type="button" onClick={d.runRegen} style={btn("primary", true)}><Icon name="sparkle" size={16} /> {aiButtonLabel(d, aiTarget(d, "regen"))}</button>
      </div>
    </div>
  );
}

const ANIM_PRESETS: { id: AnimPreset; label: string }[] = [
  { id: "appear", label: "Appear one by one" },
  { id: "fade", label: "Fade in" },
  { id: "build", label: "Build step by step" },
  { id: "highlight", label: "Highlight on click" },
];

function AnimatePopup({ d }: { d: Deck }) {
  const s = d.cur;
  const els = slideElements(s);
  const keys = els.map((e) => e.key);
  const existing = d.anims[s.id];
  const [preset, setPreset] = useState<AnimPreset | null>(existing ? existing.preset : null);
  const [desc, setDesc] = useState<string>(existing ? existing.desc : "");
  const [steps, setSteps] = useState<AnimStep[]>(existing ? existing.steps.filter((st) => keys.indexOf(st.key) >= 0) : presetSteps("appear", keys));
  const [note, setNote] = useState<string | null>(null);
  const n = d.targets.length;
  const scope = d.sel.length > 0 ? "Applies to " + n + " selected slide" + (n === 1 ? "" : "s") : "Applies to this slide";
  const upd = (i: number, patch: Partial<AnimStep>) => setSteps((x) => x.map((st, j) => (j === i ? { ...st, ...patch } : st)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= steps.length) return;
    const next = steps.slice();
    const t = next[i]; next[i] = next[j]; next[j] = t;
    setSteps(next);
  };
  const choosePreset = (p: AnimPreset) => { setPreset(p); setSteps(presetSteps(p, keys)); setNote(null); };
  const generate = () => { const r = generateSteps(desc, els); setSteps(r.steps); setNote(r.note); setPreset(null); };
  const selStyle: CSSProperties = { minHeight: 30, maxWidth: "100%", borderRadius: 8, border: "2px solid var(--d-border)", background: "var(--d-surface)", color: "var(--d-ink)", fontFamily: "inherit", fontWeight: 700, fontSize: 12.5, padding: "0 4px" };
  const iconB = (disabled: boolean): CSSProperties => ({ width: 26, height: 26, borderRadius: 7, border: "none", background: "transparent", color: disabled ? "var(--d-border)" : "var(--d-ink)", display: "grid", placeItems: "center", cursor: disabled ? "default" : "pointer", padding: 0 });
  const libChip: CSSProperties = { fontSize: 12, fontWeight: 800, padding: "3px 9px", borderRadius: 999, border: "1.5px solid var(--d-border)", background: "var(--d-bg)", color: "var(--d-ink)", whiteSpace: "nowrap" };
  return (
    <div role="dialog" aria-label="Animate" className="hmd-scroll" style={{ position: "absolute", top: 150, left: "50%", transform: "translateX(-50%)", width: 720, maxHeight: 600, overflowY: "auto", boxSizing: "border-box", zIndex: 55, background: "var(--d-surface)", color: "var(--d-ink)", border: "3px solid var(--d-ink)", borderRadius: 20, padding: "14px 18px", boxShadow: "0 8px 0 var(--d-accentshadow), 0 22px 44px rgba(0,0,0,0.28)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <span style={{ color: "var(--d-accentink)", display: "inline-flex" }}><Icon name="motion" size={22} /></span>
        <strong style={{ fontSize: 18 }}>Animate</strong>
        <button type="button" aria-label="Close" onClick={() => d.setAnimOpen(false)} style={{ marginLeft: "auto", width: 32, height: 32, borderRadius: 10, border: "none", background: "transparent", color: "var(--d-muted)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="x" size={17} /></button>
      </div>
      <div style={{ marginBottom: 10 }}><WillEditLine d={d} t={aiTarget(d, "animate")} onChange={() => d.setAnimOpen(false)} /></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "9px 12px", borderRadius: 12, background: "var(--d-bg)", border: "2px solid var(--d-border)" }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 900, color: "var(--d-muted)", marginBottom: 5 }}>Effects</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>{EFFECTS.map((e) => <span key={e.id} style={libChip}>{e.label}{e.dir ? " (left, right, top, bottom)" : ""}</span>)}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div><span style={{ fontSize: 12, fontWeight: 900, color: "var(--d-muted)" }}>Start: </span><span style={{ fontSize: 12.5, fontWeight: 800 }}>On click · With previous · After previous</span></div>
          <div><span style={{ fontSize: 12, fontWeight: 900, color: "var(--d-muted)" }}>Duration: </span><span style={{ fontSize: 12.5, fontWeight: 800 }}>Fast · Medium · Slow, optional delay</span></div>
          <div style={{ display: "flex", gap: 6, alignItems: "flex-start", fontSize: 12, fontWeight: 700, color: "var(--d-muted)", lineHeight: 1.35 }}><Icon name="check" size={14} stroke={3} /> Uses only effects supported by Google Slides and PowerPoint, so animations survive export</div>
        </div>
      </div>
      <div style={{ fontSize: 13, fontWeight: 900, color: "var(--d-muted)", margin: "10px 0 6px" }}>Presets</div>
      <div role="radiogroup" aria-label="Animation preset" style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
        {ANIM_PRESETS.map((p) => {
          const on = preset === p.id;
          return <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => choosePreset(p.id)} style={{ minHeight: 32, padding: "0 13px", borderRadius: 999, cursor: "pointer", fontWeight: 800, fontSize: 13, border: "2px solid " + (on ? "var(--d-accent)" : "var(--d-border)"), background: on ? "var(--d-accentsoft)" : "var(--d-surface)", color: on ? "var(--d-accentink)" : "var(--d-ink)" }}>{p.label}</button>;
        })}
      </div>
      <label style={{ display: "block", fontSize: 13, fontWeight: 900, color: "var(--d-muted)", margin: "10px 0 6px" }} htmlFor="hm-anim-desc">Describe it</label>
      <div style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
        <textarea id="hm-anim-desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. reveal each stage of photosynthesis on click" rows={1} style={{ flex: 1, minWidth: 0, boxSizing: "border-box", resize: "none", borderRadius: 12, border: "2px solid var(--d-border)", padding: "9px 12px", fontFamily: "inherit", fontSize: 14.5, fontWeight: 600, color: "var(--d-ink)", background: "var(--d-bg)" }} />
        <button type="button" onClick={generate} style={{ ...btn("soft", true), minHeight: 38 }}><Icon name="sparkle" size={16} /> Generate</button>
      </div>
      {note && <div role="status" data-anim-note="1" style={{ marginTop: 8, padding: "7px 11px", borderRadius: 10, background: "var(--d-ambersoft)", color: "var(--d-ink)", fontSize: 13, fontWeight: 800, display: "flex", gap: 7, alignItems: "center" }}><Icon name="info" size={15} /> {note}</div>}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "12px 0 6px" }}>
        <span style={{ fontSize: 13, fontWeight: 900, color: "var(--d-muted)" }}>Steps on this slide</span>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--d-muted)" }}>Change any step with its dropdowns</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "26px minmax(0,1.5fr) minmax(0,1.1fr) minmax(0,1fr) minmax(0,1.15fr) 78px 64px 78px", gap: 6, padding: "0 6px 4px", fontSize: 11.5, fontWeight: 900, color: "var(--d-muted)" }}>
        <span /><span>Element</span><span>Effect</span><span>Direction</span><span>Start</span><span>Duration</span><span>Delay</span><span />
      </div>
      <ol aria-label="Animation steps" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {steps.map((st, i) => {
          const hasDir = (EFFECTS.find((e) => e.id === st.effect) || { dir: false }).dir;
          return (
            <li key={i} data-anim-step={i + 1} style={{ display: "grid", gridTemplateColumns: "26px minmax(0,1.5fr) minmax(0,1.1fr) minmax(0,1fr) minmax(0,1.15fr) 78px 64px 78px", alignItems: "center", gap: 6, border: "2px solid var(--d-border)", borderRadius: 11, padding: "4px 6px", background: "var(--d-bg)" }}>
              <span aria-label={"Step " + (i + 1)} style={{ width: 24, height: 24, borderRadius: 999, background: "var(--d-primary)", color: "var(--d-primaryink)", display: "grid", placeItems: "center", fontSize: 12.5, fontWeight: 900 }}>{i + 1}</span>
              <select aria-label={"Step " + (i + 1) + " element"} value={st.key} onChange={(e) => upd(i, { key: e.target.value })} style={selStyle}>{els.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}</select>
              <select aria-label={"Step " + (i + 1) + " effect"} value={st.effect} onChange={(e) => upd(i, { effect: e.target.value as AnimEffect })} style={selStyle}>{EFFECTS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</select>
              {hasDir ? <select aria-label={"Step " + (i + 1) + " direction"} value={st.dir} onChange={(e) => upd(i, { dir: e.target.value as AnimDir })} style={selStyle}>{DIRS.map((x) => <option key={x.id} value={x.id}>{st.effect === "wipe" ? x.label.replace("From", "From") : x.label}</option>)}</select> : <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--d-muted)", paddingLeft: 6 }}>–</span>}
              <select aria-label={"Step " + (i + 1) + " start"} value={st.trigger} onChange={(e) => upd(i, { trigger: e.target.value as AnimTrigger })} style={selStyle}>{TRIGGERS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
              <select aria-label={"Step " + (i + 1) + " duration"} value={st.speed} onChange={(e) => upd(i, { speed: e.target.value as AnimSpeed })} style={selStyle}>{SPEEDS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 12, fontWeight: 700 }}><input type="number" min={0} step={0.5} aria-label={"Step " + (i + 1) + " delay in seconds"} value={st.delay} onChange={(e) => upd(i, { delay: Math.max(0, parseFloat(e.target.value) || 0) })} style={{ width: 44, minHeight: 28, borderRadius: 8, border: "2px solid var(--d-border)", padding: "0 4px", fontFamily: "inherit", fontWeight: 700, fontSize: 12.5 }} />s</label>
              <span style={{ display: "inline-flex", gap: 0 }}>
                <button type="button" aria-label={"Move step " + (i + 1) + " earlier"} disabled={i === 0} onClick={() => move(i, -1)} style={iconB(i === 0)}><Icon name="up" size={15} /></button>
                <button type="button" aria-label={"Move step " + (i + 1) + " later"} disabled={i === steps.length - 1} onClick={() => move(i, 1)} style={iconB(i === steps.length - 1)}><Icon name="down" size={15} /></button>
                <button type="button" aria-label={"Delete step " + (i + 1)} onClick={() => setSteps((x) => x.filter((_, j) => j !== i))} style={{ ...iconB(false), color: "var(--d-danger)" }}><Icon name="trash" size={15} /></button>
              </span>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={() => setSteps((x) => [...x, mkStep(keys[Math.min(x.length, keys.length - 1)] ?? "title", "fadein", "click")])} style={{ ...btn("ghost", true), marginTop: 8, borderStyle: "dashed", borderColor: "var(--d-accent)", color: "var(--d-accentink)" }}><Icon name="plus" size={15} stroke={2.5} /> Add step</button>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 12 }}>
        <button type="button" onClick={() => d.setAnimOpen(false)} style={btn("ghost")}>Cancel</button>
        <button type="button" onClick={() => d.applyAnim({ preset: preset ?? "appear", desc, order: steps.map((x) => x.key), steps })} style={btn("primary")}><Icon name="check" size={17} stroke={3} /> {aiButtonLabel(d, aiTarget(d, "animate"))}</button>
      </div>
    </div>
  );
}

function Modal({ title, onClose, children, width }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  return (
    <div onClick={onClose} style={{ position: "absolute", inset: 0, zIndex: 70, background: "var(--d-scrim)", display: "grid", placeItems: "center", padding: 20 }}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: width ?? 520, background: "var(--d-surface)", color: "var(--d-ink)", border: "3px solid var(--d-ink)", borderRadius: 24, padding: 22, boxShadow: "0 9px 0 var(--d-accentshadow), 0 24px 50px rgba(0,0,0,0.35)" }}>
        {children}
      </div>
    </div>
  );
}

const IMG_TILES: ImgTile[] = [
  { id: "ov", kind: "open", art: "chloroplast", credit: "Photo: A. Rivera, CC BY 4.0, Openverse", source: "Openverse" },
  { id: "wm", kind: "open", art: "xsection", credit: "Photo: L. Chen, CC BY-SA 4.0, Wikimedia Commons", source: "Wikimedia Commons" },
  { id: "ai1", kind: "ai", art: "lightrx", credit: "AI-generated illustration", source: "AI-generated illustration" },
  { id: "ai2", kind: "ai", art: "calvin", credit: "AI-generated illustration", source: "AI-generated illustration" },
];
const IMG_HINTS: Record<string, string> = {
  s1: "simple illustration of a leaf cross-section with sunlight turning into sugar",
  s2: "simple diagram of a leaf with chloroplasts, labeled parts",
  s3: "simple picture of a big tree with arrows from air, water and soil",
  s4: "simple diagram of a leaf cross-section showing stomata, palisade cells and veins",
  s5: "simple diagram of a chloroplast with sunlight arrows",
  s6: "simple diagram of the light reactions: sunlight splits water, oxygen bubbles out",
};

function IlloModal({ d }: { d: Deck }) {
  const s = d.slides.find((x) => x.id === d.illoId) ?? d.cur;
  const idx = d.slides.findIndex((x) => x.id === s.id) + 1;
  const replacing = d.illoReplace;
  const nSel = d.sel.length;
  const applies = replacing ? "Replaces the selected image" : nSel > 0 ? "Adds a new image to " + nSel + " selected slide" + (nSel === 1 ? "" : "s") : "Adds a new image to this slide";
  const [text, setText] = useState<string>(IMG_HINTS[s.id] ?? "simple illustration for: " + strip(s.title).toLowerCase());
  const [src, setSrc] = useState<ImgSource>("open");
  const [found, setFound] = useState<boolean>(false);
  const tiles = src === "ai" ? IMG_TILES.filter((t) => t.kind === "ai").concat(IMG_TILES.filter((t) => t.kind === "ai").map((t) => ({ ...t, id: t.id + "b", art: (t.art === "lightrx" ? "calvin" : "lightrx") as ArtKey }))) : IMG_TILES;
  const used = 7 + d.imgAdds;
  const seg = (on: boolean): CSSProperties => ({ flex: 1, minHeight: 36, padding: "0 10px", borderRadius: 9, border: "none", cursor: "pointer", fontWeight: 800, fontSize: 13.5, background: on ? "var(--d-segon)" : "transparent", color: on ? "var(--d-segonink)" : "var(--d-ink)", boxShadow: on ? "0 2px 0 var(--d-segshadow)" : "none" });
  return (
    <Modal title="Add image" onClose={() => d.setModal(null)} width={640}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ color: "var(--d-accentink)", display: "inline-flex" }}><Icon name="image" size={26} /></span>
        <div style={{ fontSize: 21, fontWeight: 900 }}>{replacing ? "Replace image" : "Add image"}</div>
        <span style={{ marginLeft: "auto", fontSize: 13, fontWeight: 800, color: "var(--d-muted)", background: "var(--d-soft)", border: "1.5px solid var(--d-border)", borderRadius: 999, padding: "4px 10px" }}>AI images: {used} of 30 this month</span>
      </div>
      <div style={{ margin: "8px 0 12px" }}><WillEditLine d={d} t={aiTarget(d, "image")} onChange={() => d.setModal(null)} /></div>
      <label htmlFor="illo-desc" style={{ fontSize: 14, fontWeight: 900 }}>Describe the picture (edit it any way you like)</label>
      <textarea id="illo-desc" value={text} onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setText(e.target.value)} rows={2}
        style={{ width: "100%", boxSizing: "border-box", marginTop: 6, padding: "10px 12px", borderRadius: 14, border: "2.5px solid var(--d-accent)", background: "var(--d-surface)", color: "var(--d-ink)", fontFamily: "inherit", fontSize: 15.5, fontWeight: 600, lineHeight: 1.4, resize: "vertical" }} />
      <div style={{ fontSize: 13, fontWeight: 900, color: "var(--d-muted)", margin: "12px 0 5px" }}>Where should it come from?</div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div role="radiogroup" aria-label="Image source" style={{ display: "flex", flex: 1, minWidth: 320, background: "var(--d-segbg)", border: "2px solid var(--d-border)", borderRadius: 12, padding: 3, gap: 2 }}>
          <button type="button" role="radio" aria-checked={src === "open"} onClick={() => setSrc("open")} style={seg(src === "open")}>Open-license first, AI if nothing fits</button>
          <button type="button" role="radio" aria-checked={src === "ai"} onClick={() => setSrc("ai")} style={seg(src === "ai")}>AI illustration only</button>
        </div>
        <button type="button" onClick={() => setFound(true)} style={btn("primary", true)}><Icon name="image" size={16} /> Find</button>
      </div>
      <div style={{ display: "flex", gap: 7, alignItems: "center", marginTop: 7, fontSize: 13, fontWeight: 700, color: "var(--d-muted)" }}><Icon name="info" size={15} /> We never remix existing images, only describe</div>
      {found && (
        <div role="list" aria-label="Image results" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 14 }}>
          {tiles.map((t) => (
            <button key={t.id} type="button" role="listitem" onClick={() => d.placeTile(t)} aria-label={"Use this image: " + t.credit} style={{ textAlign: "left", padding: 8, borderRadius: 14, border: "2px solid var(--d-border)", background: "var(--d-surface)", cursor: "pointer", display: "flex", flexDirection: "column", gap: 6, fontFamily: "inherit" }}>
              <span style={{ display: "block", width: "100%", aspectRatio: "3 / 2", borderRadius: 9, overflow: "hidden", background: "var(--d-slidetint)" }}><ArtSvg art={t.art} /></span>
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 800, color: t.kind === "ai" ? "var(--d-accentink)" : "var(--d-ink)" }}>
                <Icon name={t.kind === "ai" ? "sparkle" : "camera"} size={14} /> {t.kind === "ai" ? "AI-generated illustration" : t.credit}
              </span>
              {t.kind === "open" && <span style={{ fontSize: 12, fontWeight: 700, color: "var(--d-muted)" }}>{t.source}</span>}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
        <button type="button" onClick={() => d.setModal(null)} style={btn("ghost")}>Cancel</button>
      </div>
    </Modal>
  );
}

function Marked({ text, phrase, after }: { text: string; phrase?: string; after?: string }) {
  const t = strip(text);
  if (!phrase || t.indexOf(phrase) < 0) return <>{t}</>;
  const a = t.indexOf(phrase);
  const shown = after ?? phrase;
  return <>{t.slice(0, a)}<mark style={{ background: after ? "#F6D9A8" : "#FBEBC8", color: "inherit", borderRadius: 4, padding: "0 2px", fontWeight: 800 }}>{shown}</mark>{t.slice(a + phrase.length)}</>;
}

function SuggestedModal({ d }: { d: Deck }) {
  const sc = d.scope;
  const partial = sc.kind === "boxes" || sc.kind === "highlight";
  if (partial) {
    const s = d.cur;
    let after: Slide = s;
    let focus: Focus = null;
    let hlPhrase: string | undefined;
    let hlAfter: string | undefined;
    if (sc.kind === "boxes") {
      sc.keys.forEach((k) => { if (k !== "cap") after = { ...after, ...setBoxPatch(after, k, rewriteBox(s, k)) }; });
      focus = { keys: sc.keys };
    } else {
      const cur = getBox(s, sc.box);
      const plain = strip(cur);
      hlPhrase = sc.text;
      hlAfter = rewritePhrase(sc.text);
      if (sc.box !== "cap" && plain.indexOf(sc.text) >= 0) after = { ...after, ...setBoxPatch(after, sc.box, plain.replace(sc.text, hlAfter)) };
      focus = { keys: [sc.box] };
    }
    const label = sc.kind === "highlight" ? "highlighted text" : sc.keys.length === 1 ? "this text box" : sc.keys.length + " text boxes";
    const panel = (which: "Now" | "After", slide: Slide, accent: boolean) => (
      <div style={{ borderRadius: 16, padding: 10, border: "2.5px solid " + (accent ? "var(--d-accent)" : "var(--d-border)"), background: accent ? "var(--d-accentsoft)" : "var(--d-surface)" }}>
        <div style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: 0.5, textTransform: "uppercase", color: accent ? "var(--d-accentink)" : "var(--d-muted)", margin: "0 0 6px 4px" }}>{which === "Now" ? "Now" : d.style === "mine" ? "In my style" : "Suggested"}</div>
        <div style={{ borderRadius: 8, overflow: "hidden", border: "1.5px solid var(--d-border)", pointerEvents: "none" }}><SlideView s={slide} focus={focus} /></div>
        {sc.kind === "highlight" && (
          <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.4, margin: "8px 4px 2px" }}><Marked text={getBox(slide, sc.box)} phrase={which === "Now" ? hlPhrase : hlAfter} /></div>
        )}
      </div>
    );
    return (
      <Modal title="Preview the change" onClose={() => d.setModal(null)} width={860}>
        <div style={{ fontSize: 21, fontWeight: 900 }}>{d.style === "mine" ? "Preview: in my style" : "Preview: suggested style"}</div>
        <div style={{ margin: "8px 0 10px" }}><WillEditLine d={d} t={aiTarget(d, "regen")} /></div>
        <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--d-muted)", margin: "4px 0 14px" }}>Only {label} changes{sc.kind === "highlight" ? ": '" + sc.text + "'" : ""}. The rest of slide {d.curIndex + 1} is dimmed and stays as it is. Nothing changes until you keep it.</div>
        {d.wish.trim() !== "" && (
          <div style={{ fontSize: 14, fontWeight: 700, margin: "-6px 0 12px", padding: "8px 12px", borderRadius: 12, background: "var(--d-soft)", border: "1.5px solid var(--d-border)" }}><span style={{ color: "var(--d-muted)" }}>Your request:</span> {d.wish.trim()}</div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          {panel("Now", s, false)}
          {panel("After", after, true)}
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18, flexWrap: "wrap" }}>
          <button type="button" onClick={() => d.setModal(null)} style={btn("ghost")}>Discard</button>
          <button type="button" onClick={d.tryAgain} style={btn("soft")}>Try again</button>
          <button type="button" onClick={d.applySuggested} style={btn("primary")}><Icon name="check" size={18} stroke={3} /> Keep</button>
        </div>
      </Modal>
    );
  }
  const firstId = d.targets.find((id) => !!SUGGEST[id]) ?? d.targets[0];
  const s = d.slides.find((x) => x.id === firstId);
  const FALLBACK: Record<string, { title: string; bullets: string[] }> = {
    s4: { title: "Look closely at a leaf", bullets: ["See those tiny holes? They are stomata, letting CO2 in and water out", "Most chloroplasts sit in the tall cells near the top", "Veins are the leaf's delivery routes for water and sugar"] },
  };
  const sg = firstId && SUGGEST[firstId] ? SUGGEST[firstId] : s ? (FALLBACK[s.id] ?? { title: s.title.replace(/\s*\[\d+\]/g, ""), bullets: s.bullets.map((x) => x.replace(/\s*\[\d+\]/g, "")) }) : undefined;
  return (
    <Modal title="Preview the suggested style" onClose={() => d.setModal(null)} width={700}>
      <div style={{ fontSize: 21, fontWeight: 900 }}>{d.style === "mine" ? "Preview: in my style" : "Preview: suggested style"}</div>
      <div style={{ margin: "8px 0 10px" }}><WillEditLine d={d} t={aiTarget(d, "regen")} /></div>
      <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--d-muted)", margin: "4px 0 14px" }}>{d.style === "mine" ? (d.styleState === "set" ? "Rewritten in your style: friendly, short sentences, grade 6–7 reading level." : "No style is set yet, so this uses a neutral teacher voice.") : "Friendly and direct: short sentences that talk to students as \"you\"."} Nothing changes until you keep it. {d.sel.length > 0 ? "Showing 1 of " + d.sel.length + " selected slides." : "Applies to slide " + (d.curIndex + 1) + "."}</div>
      {d.wish.trim() !== "" && (
        <div style={{ fontSize: 14, fontWeight: 700, margin: "-6px 0 12px", padding: "8px 12px", borderRadius: 12, background: "var(--d-soft)", border: "1.5px solid var(--d-border)" }}><span style={{ color: "var(--d-muted)" }}>Your request:</span> {d.wish.trim()}</div>
      )}
      {s && sg ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          {[{ k: "Now", title: s.title, bullets: s.bullets, accent: false }, { k: d.style === "mine" ? "In my style" : "Suggested", title: sg.title, bullets: sg.bullets, accent: true }].map((c) => (
            <div key={c.k} style={{ borderRadius: 16, padding: 14, border: "2.5px solid " + (c.accent ? "var(--d-accent)" : "var(--d-border)"), background: c.accent ? "var(--d-accentsoft)" : "var(--d-surface)" }}>
              <div style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: 0.5, textTransform: "uppercase", color: c.accent ? "var(--d-accentink)" : "var(--d-muted)" }}>{c.k}</div>
              <div style={{ fontSize: 17, fontWeight: 900, margin: "4px 0 8px" }}>{c.title}</div>
              <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4, fontSize: 14.5, fontWeight: 600, lineHeight: 1.35 }}>{c.bullets.map((b, i) => <li key={i}>{b.replace(/\s*\[\d+\]/g, "")}</li>)}</ul>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: 15, fontWeight: 700 }}>The suggested wording for this slide would appear here for you to approve.</div>
      )}
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18, flexWrap: "wrap" }}>
        <button type="button" onClick={() => d.setModal(null)} style={btn("ghost")}>Discard</button>
        <button type="button" onClick={d.tryAgain} style={btn("soft")}>Try again</button>
        <button type="button" onClick={d.applySuggested} style={btn("primary")}><Icon name="check" size={18} stroke={3} /> Keep</button>
      </div>
    </Modal>
  );
}

function ExportModal({ d }: { d: Deck }) {
  const f = d.slides.find((s) => s.img && s.img.type === "own");
  const idx = f ? d.slides.indexOf(f) : 0;
  return (
    <Modal title="Before you export" onClose={() => d.setModal(null)} width={560}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ width: 40, height: 40, borderRadius: 999, background: "var(--d-ambersoft)", color: "var(--d-amber)", display: "grid", placeItems: "center" }}><Icon name="warn" size={22} /></span>
        <div style={{ fontSize: 21, fontWeight: 900 }}>Before you export</div>
      </div>
      <p style={{ fontSize: 17, fontWeight: 800, margin: "14px 0 6px" }}>{d.flagged} image has rights not verified. Export anyway?</p>
      <p style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.45, color: "var(--d-muted)", margin: "0 0 12px" }}>It is your own image, and Homeroom cannot check who owns it. The red badge only shows here in the editor. The PDF will include the picture.</p>
      {f && (
        <div style={{ display: "flex", gap: 12, alignItems: "center", border: "2px solid var(--d-danger)", borderRadius: 14, padding: 8, background: "var(--d-dangersoft)" }}>
          <div style={{ width: 150, flex: "none", pointerEvents: "none" }}><SlideView s={f} mini /></div>
          <div style={{ fontSize: 14.5, fontWeight: 800, color: "var(--d-ink)" }}>Slide {idx + 1}: {f.title}<div style={{ fontWeight: 700, color: "var(--d-danger)", marginTop: 2 }}>lab-elodea.jpg</div></div>
        </div>
      )}
      <div style={{ marginTop: 16, borderTop: "2px solid var(--d-border)", paddingTop: 14 }}>
        <div style={{ fontSize: 15, fontWeight: 900, marginBottom: 8 }}>Animated slides{d.animCount > 0 ? " (" + d.animCount + ")" : ""}</div>
        <div role="radiogroup" aria-label="Animated slides in the PDF" style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {([["final", "Show final slide (default)"], ["steps", "One page per step"]] as [ExportAnim, string][]).map(([id, label]) => {
            const on = d.exportAnim === id;
            return (
              <button key={id} type="button" role="radio" aria-checked={on} onClick={() => d.setExportAnim(id)} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 40, padding: "0 12px", borderRadius: 12, cursor: "pointer", textAlign: "left", fontWeight: 800, fontSize: 14.5, border: "2px solid " + (on ? "var(--d-accent)" : "var(--d-border)"), background: on ? "var(--d-accentsoft)" : "var(--d-surface)", color: "var(--d-ink)" }}>
                <span style={{ width: 20, height: 20, borderRadius: 999, border: "2px solid var(--d-accent)", display: "grid", placeItems: "center", flex: "none" }}>{on && <span style={{ width: 10, height: 10, borderRadius: 999, background: "var(--d-accent)" }} />}</span>
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18, flexWrap: "wrap" }}>
        <button type="button" onClick={() => d.setModal(null)} style={btn("ghost")}>Cancel</button>
        <button type="button" onClick={d.reviewFlagged} style={btn("soft")}>Review the image</button>
        <button type="button" onClick={d.confirmExport} style={btn("primary")}><Icon name="download" size={18} /> Export anyway</button>
      </div>
    </Modal>
  );
}


const STYLE_SUMMARY_DEFAULT = "Friendly, short sentences, grade 6–7 reading level, uses questions to open a topic.";

function MyStyleModal({ d }: { d: Deck }) {
  const [sample, setSample] = useState<string>("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [summary, setSummary] = useState<string>(STYLE_SUMMARY_DEFAULT);
  const [editing, setEditing] = useState<boolean>(false);
  const state = d.styleState;
  const ta: CSSProperties = { width: "100%", boxSizing: "border-box", marginTop: 6, padding: 12, borderRadius: 14, border: "2.5px solid var(--d-accent)", background: "var(--d-surface)", color: "var(--d-ink)", fontFamily: "inherit", fontSize: 15.5, fontWeight: 600, lineHeight: 1.4, resize: "vertical" };
  const approve = () => { d.setStyleState("set"); d.setNudge(false); d.setStyle("mine"); d.setModal(null); d.say("Style set. Regenerating in \"In my style\" now writes like you."); };
  return (
    <Modal title="My style" onClose={() => d.setModal(null)} width={600}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ color: "var(--d-accentink)", display: "inline-flex" }}><Icon name="pencil" size={24} /></span>
        <div style={{ fontSize: 21, fontWeight: 900 }}>My style</div>
        {state === "set" && <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13.5, fontWeight: 900, color: "var(--d-accentink)", background: "var(--d-accentsoft)", border: "2px solid var(--d-accentshadow)", borderRadius: 999, padding: "3px 11px" }}><Icon name="check" size={14} stroke={3} /> Style set</span>}
      </div>
      {state === "none" ? (
        <Fragment>
          <p style={{ fontSize: 14.5, fontWeight: 600, color: "var(--d-muted)", margin: "6px 0 12px", lineHeight: 1.45 }}>Show Homeroom how you write. Paste a page of your own text, or upload an old lesson or deck. The AI reads it and describes your style for you to approve.</p>
          <label htmlFor="style-sample" style={{ fontSize: 14, fontWeight: 900 }}>Paste your writing</label>
          <textarea id="style-sample" value={sample} onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setSample(e.target.value)} rows={4} placeholder="For example: a handout, a lesson plan, or notes you wrote for students" style={ta} />
          <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "10px 0", color: "var(--d-muted)", fontSize: 13.5, fontWeight: 800 }}>
            <span style={{ flex: 1, borderTop: "2px dashed var(--d-border)" }} /><span>or</span><span style={{ flex: 1, borderTop: "2px dashed var(--d-border)" }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setFileName("Cells lesson, week 3.pdf")} style={btn("soft", true)}><Icon name="file" size={16} /> Upload an old lesson or deck</button>
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--d-muted)" }}>PDF, Word or slides</span>
            {fileName && <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, fontWeight: 800, background: "var(--d-accentsoft)", color: "var(--d-accentink)", borderRadius: 999, padding: "4px 10px" }}><Icon name="check" size={14} stroke={3} /> {fileName}</span>}
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
            <button type="button" onClick={() => d.setModal(null)} style={btn("ghost")}>Cancel</button>
            <button type="button" onClick={() => d.setStyleState("review")} style={btn("primary")}><Icon name="sparkle" size={18} /> Analyze my style</button>
          </div>
        </Fragment>
      ) : (
        <Fragment>
          <p style={{ fontSize: 14.5, fontWeight: 600, color: "var(--d-muted)", margin: "6px 0 12px", lineHeight: 1.45 }}>{state === "set" ? "This is the style Homeroom uses when you regenerate in \"In my style\"." : "Here is how the AI describes your writing. Approve it, or edit it in your own words."}</p>
          <div style={{ borderRadius: 16, padding: 14, border: "2.5px solid var(--d-accent)", background: "var(--d-accentsoft)" }}>
            <div style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: 0.5, textTransform: "uppercase", color: "var(--d-accentink)", marginBottom: 6 }}>AI style summary</div>
            {editing ? (
              <textarea aria-label="Style summary" value={summary} onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setSummary(e.target.value)} rows={3} style={{ ...ta, marginTop: 0 }} />
            ) : (
              <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.4 }}>{summary}</div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {[["Tone", "Friendly"], ["Reading level", "Grade 6–7"], ["Phrasing", "Short sentences, opens with questions"]].map((c) => (
                <span key={c[0]} style={{ fontSize: 12.5, fontWeight: 800, background: "var(--d-surface)", border: "1.5px solid var(--d-accentshadow)", borderRadius: 999, padding: "3px 10px" }}><span style={{ color: "var(--d-muted)" }}>{c[0]}:</span> {c[1]}</span>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "space-between", marginTop: 18, flexWrap: "wrap" }}>
            <button type="button" onClick={() => { d.setStyleState("none"); setEditing(false); }} style={btn("ghost")}>{state === "set" ? "Replace sample" : "Use a different sample"}</button>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button type="button" onClick={() => setEditing(!editing)} style={btn("soft")}><Icon name="pencil" size={16} /> {editing ? "Done editing" : "Edit"}</button>
              {state === "set" ? (
                <button type="button" onClick={() => { d.setModal(null); setEditing(false); }} style={btn("primary")}>Close</button>
              ) : (
                <button type="button" onClick={approve} style={btn("primary")}><Icon name="check" size={18} stroke={3} /> Approve</button>
              )}
            </div>
          </div>
        </Fragment>
      )}
    </Modal>
  );
}

function useTextSelection(d: Deck) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let dragging = false;
    const read = () => {
      const sel = window.getSelection();
      const txt = sel ? sel.toString().replace(/\s+/g, " ").trim() : "";
      const node = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? (sel.anchorNode as HTMLElement) : sel.anchorNode.parentElement) : null;
      const box = node && node.closest ? node.closest("main [data-box]") : null;
      d.setTextSel(box && txt !== "" ? txt : "");
      if (box && txt !== "" && sel && !sel.isCollapsed) {
        d.setHlSel({ text: txt, box: box.getAttribute("data-box") || "title" });
        d.setBoxSel([]);
      } else {
        d.setHlSel(null);
      }
    };
    const onSelChange = () => {
      if (dragging) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(read, 120);
    };
    const onDown = (e: MouseEvent) => { const t = e.target as HTMLElement | null; if (t && t.closest && t.closest("[data-hl-bubble]")) return; dragging = true; };
    const onUp = (e: MouseEvent) => { const t = e.target as HTMLElement | null; if (t && t.closest && t.closest("[data-hl-bubble]")) return; dragging = false; setTimeout(read, 0); };
    document.addEventListener("selectionchange", onSelChange);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("mouseup", onUp);
    document.addEventListener("keyup", onSelChange);
    return () => {
      document.removeEventListener("selectionchange", onSelChange);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("keyup", onSelChange);
      if (timer) clearTimeout(timer);
    };
  }, []);
}

function Presenter({ d }: { d: Deck }) {
  const p = d.present;
  useEffect(() => {
    if (!p) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); d.exitPresent(); }
      else if (e.key === " " || e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "Enter" || e.key === "PageDown") { e.preventDefault(); d.presentNext(); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp" || e.key === "Backspace") { e.preventDefault(); d.presentPrev(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p]);
  if (!p) return null;
  const s = d.slides[p.idx];
  const a = d.anims[s.id];
  const flagged = p.marked.indexOf(s.id) >= 0;
  const barBtn: CSSProperties = { minHeight: 34, padding: "0 12px", borderRadius: 999, border: "none", background: "transparent", color: "#F3F1E6", fontFamily: "inherit", fontWeight: 800, fontSize: 13.5, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 };
  return (
    <div role="dialog" aria-modal="true" aria-label="Presenting" data-presenter="1" onClick={() => d.presentNext()} style={{ position: "absolute", inset: 0, zIndex: 200, background: "#14140F", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
      <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: "0 0 46px", boxSizing: "border-box", height: "100%", containerType: "size" }}>
        <div style={{ width: "min(100cqw, calc((100cqh - 50px) * 16 / 9))", maxWidth: "100%", aspectRatio: "16 / 9", borderRadius: 6, overflow: "hidden" }}>
          <SlideView key={s.id + "-" + p.idx} s={s} anim={a ? { steps: a.steps, group: p.group, animate: p.animate } : null} />
        </div>
      </div>
      <div onClick={(e) => e.stopPropagation()} style={{ position: "absolute", left: "50%", bottom: 10, transform: "translateX(-50%)", display: "inline-flex", alignItems: "center", gap: 4, padding: 4, borderRadius: 999, background: "rgba(43,42,34,0.92)", border: "1.5px solid rgba(243,241,230,0.25)", cursor: "default" }}>
        <button type="button" aria-label="Previous slide" onClick={() => d.presentPrev()} style={barBtn}><Icon name="chevL" size={16} stroke={2.5} /> Prev</button>
        <span data-present-counter="1" aria-live="polite" style={{ minWidth: 64, textAlign: "center", color: "#F3F1E6", fontWeight: 900, fontSize: 13.5, whiteSpace: "nowrap" }}>{p.idx + 1} / {d.slides.length}</span>
        <button type="button" aria-label="Next slide" onClick={() => d.presentNext()} style={barBtn}>Next <Icon name="chevR" size={16} stroke={2.5} /></button>
        <span aria-hidden="true" style={{ width: 1.5, height: 20, background: "rgba(243,241,230,0.3)", margin: "0 4px" }} />
        <button type="button" aria-pressed={flagged} onClick={() => d.markSection()} style={{ ...barBtn, background: flagged ? "#C4654A" : "transparent", color: "#FFFFFF" }}><Icon name="flag" size={16} /> {flagged ? "Section marked" : "Mark this section"}</button>
        <span aria-hidden="true" style={{ width: 1.5, height: 20, background: "rgba(243,241,230,0.3)", margin: "0 4px" }} />
        <button type="button" aria-label="Exit presentation" onClick={() => d.exitPresent()} style={barBtn}><Icon name="x" size={16} stroke={2.5} /> Esc</button>
      </div>
    </div>
  );
}

function Frame({ d, pal, children }: { d: Deck; pal: PalId; children: ReactNode }) {
  useTextSelection(d);
  return (
    <div style={{ overflowX: "auto" }}>
      <div className="hmd" style={{ ...palVars(pal), position: "relative", height: 880, minWidth: 1080, maxWidth: 1400, margin: "0 auto", background: "var(--d-bg)", border: "3px solid var(--d-border)", borderRadius: 26, overflow: "hidden", display: "flex", flexDirection: "column", color: "var(--d-ink)" }}>
        <DeckHeader d={d} />
        <Toolbar d={d} />
        <div style={{ flex: 1, minHeight: 0, position: "relative", display: "flex" }}>{children}</div>
        <Presenter d={d} />
        {d.toast && (
          <div role="status" aria-live="polite" style={{ position: "absolute", left: 18, bottom: 18, zIndex: 60, maxWidth: 380, background: "var(--d-ink)", color: "var(--d-surface)", borderRadius: 16, padding: "12px 14px", fontSize: 14.5, fontWeight: 700, lineHeight: 1.35, display: "flex", gap: 12, alignItems: "center", boxShadow: "0 10px 24px rgba(0,0,0,0.3)" }}>
            <span>{d.toast.msg}</span>
            {d.toast.action && <button type="button" onClick={d.toast.action.run} style={{ minHeight: 34, padding: "0 12px", borderRadius: 10, border: "2px solid var(--d-surface)", background: "transparent", color: "var(--d-surface)", fontWeight: 900, cursor: "pointer" }}>{d.toast.action.label}</button>}
            <button type="button" onClick={() => d.setToast(null)} aria-label="Close message" style={{ background: "transparent", border: "none", color: "var(--d-surface)", cursor: "pointer", padding: 4, display: "grid", placeItems: "center" }}><Icon name="x" size={16} /></button>
          </div>
        )}
        {d.chatOpen && <ChatPanel d={d} />}
        <ChatButton d={d} />
        {d.slideMenu && (() => {
          const m = d.slideMenu;
          const lk = d.isLocked(m.id);
          const n = d.slides.findIndex((x) => x.id === m.id) + 1;
          return (
            <Fragment>
              <div onClick={() => d.setSlideMenu(null)} onContextMenu={(e) => { e.preventDefault(); d.setSlideMenu(null); }} style={{ position: "absolute", inset: 0, zIndex: 70 }} />
              <div role="menu" aria-label={"Slide " + n + " options"} style={{ position: "absolute", left: Math.min(m.x, 1100), top: m.y, zIndex: 71, minWidth: 190, background: "var(--d-surface)", border: "2.5px solid var(--d-ink)", borderRadius: 14, padding: 6, boxShadow: "0 5px 0 var(--d-accentshadow), 0 14px 28px rgba(0,0,0,0.22)" }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: "var(--d-muted)", padding: "4px 10px" }}>Slide {n}</div>
                <button type="button" role="menuitem" onClick={() => d.toggleLock(m.id)} style={{ width: "100%", minHeight: 38, padding: "0 10px", borderRadius: 9, border: "none", background: "transparent", color: "var(--d-ink)", fontWeight: 800, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, textAlign: "left" }}><Icon name={lk ? "unlock" : "lock"} size={17} /> {lk ? "Unlock slide" : "Lock slide"}</button>
              </div>
            </Fragment>
          );
        })()}
        {d.regenOpen && <RegenPopup d={d} />}
        {d.animOpen && <AnimatePopup key={d.curId} d={d} />}
        {d.modal === "export" && <ExportModal d={d} />}
        {d.modal === "suggested" && <SuggestedModal d={d} />}
        {d.modal === "illo" && <IlloModal key={d.illoId} d={d} />}
        {d.modal === "style" && <MyStyleModal d={d} />}
      </div>
    </div>
  );
}

type Pos = { left: number; top: number; right: number; bottom: number; w: number };

function ChatPanel({ d }: { d: Deck }) {
  const chips = ["New slide on…", "Add an example", "Make a check-for-understanding slide", "Shorten slide 5 body text"];
  const willLine = (text: string) => (
    <div data-chat-will="1" style={{ display: "flex", alignItems: "center", gap: 7, padding: "5px 9px", borderRadius: 9, background: "#FBEDE7", border: "2px solid #E3B3A3", color: "var(--d-ink)", fontSize: 12.5, margin: "0 0 7px" }}>
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: "#C4654A", flex: "none" }} /><strong style={{ fontWeight: 900 }}>{text}</strong>
    </div>
  );
  return (
    <aside role="dialog" aria-label="Ask Homeroom" data-chat="1" style={{ position: "absolute", top: 124, right: 0, bottom: 0, width: 340, zIndex: 50, background: "var(--d-surface)", borderLeft: "3px solid var(--d-ink)", boxShadow: "-10px 0 28px rgba(0,0,0,0.16)", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 14px 10px", borderBottom: "2px solid var(--d-border)" }}>
        <span style={{ width: 36, height: 36, borderRadius: 999, background: "var(--d-accentsoft)", color: "var(--d-accentink)", display: "grid", placeItems: "center" }}><Icon name="chat" size={20} /></span>
        <div>
          <div style={{ fontSize: 17, fontWeight: 900 }}>Ask Homeroom</div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--d-muted)" }}>Knows this deck and your lesson context</div>
        </div>
        <button type="button" aria-label="Close chat" onClick={() => d.setChatOpen(false)} style={{ marginLeft: "auto", width: 32, height: 32, borderRadius: 10, border: "none", background: "transparent", color: "var(--d-muted)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="x" size={17} /></button>
      </div>
      <div className="hmd-scroll" style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
        {!d.chatAsked && (
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--d-muted)", lineHeight: 1.45 }}>Ask for a new slide, an example or a check question. I suggest it first, and nothing is added until you insert it. Locked slides are never changed.</div>
        )}
        {d.chatAsked && d.chatIsEdit && (
          <Fragment>
            <div style={{ alignSelf: "flex-end", maxWidth: "88%", background: "var(--d-primary)", color: "var(--d-primaryink)", borderRadius: "16px 16px 4px 16px", padding: "9px 12px", fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>{d.chatAsked}</div>
            <div style={{ alignSelf: "flex-start", maxWidth: "96%", display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>Here is a shorter version of the body text on slide 5:</div>
              <div data-chat-card="edit" style={{ border: "2.5px solid var(--d-accent)", borderRadius: 14, padding: 8, background: "var(--d-accentsoft)", opacity: d.chatEdit === "discarded" ? 0.5 : 1 }}>
                {willLine("Will edit: slide 5 body text")}
                <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4, fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>
                  <li>Thylakoids stack like pancakes (grana) [2]</li>
                  <li>Chlorophyll catches red and blue light [3]</li>
                  <li>The fluid around them is the stroma</li>
                </ul>
              </div>
              {d.chatEdit === "open" && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" onClick={d.applyChatEdit} style={{ ...btn("primary", true), minHeight: 34, padding: "0 11px", fontSize: 13 }}><Icon name="check" size={15} stroke={3} /> Edit slide 5 body text</button>
                  <button type="button" onClick={() => d.setChatEdit("discarded")} style={{ ...btn("ghost", true), minHeight: 34, padding: "0 11px", fontSize: 13 }}>Discard</button>
                </div>
              )}
              {d.chatEdit === "applied" && <div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--d-accentink)", display: "flex", gap: 6, alignItems: "center" }}><Icon name="check" size={15} stroke={3} /> Updated slide 5 body text.</div>}
              {d.chatEdit === "discarded" && <div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--d-muted)" }}>Discarded. Nothing was changed.</div>}
            </div>
          </Fragment>
        )}
        {d.chatAsked && !d.chatIsEdit && (
          <Fragment>
            <div style={{ alignSelf: "flex-end", maxWidth: "88%", background: "var(--d-primary)", color: "var(--d-primaryink)", borderRadius: "16px 16px 4px 16px", padding: "9px 12px", fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>{d.chatAsked}</div>
            <div style={{ alignSelf: "flex-start", maxWidth: "96%", display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>Here is a slide that explains fall colors and ends with a quick check:</div>
              <div data-chat-card="1" style={{ border: "2.5px solid var(--d-accent)", borderRadius: 14, padding: 8, background: "var(--d-accentsoft)", opacity: d.chatCard === "discarded" ? 0.5 : 1 }}>
                <div style={{ borderRadius: 8, overflow: "hidden", border: "1.5px solid var(--d-border)", pointerEvents: "none" }}>
                  <SlideView s={{ id: "preview", kind: "bullets", title: "Why leaves change color in fall", bullets: ["In fall, trees break down green chlorophyll to save nutrients", "Yellow and orange colors were hidden under the green all summer", "Some leaves make new red pigments as the days get shorter", "Quick check: why do leaves look green in summer but yellow in fall? [6]"], notes: "" }} mini />
                </div>
                <div style={{ margin: "7px 0 0" }}>{willLine("Will add: new slide after slide 6")}</div>
                <div style={{ fontSize: 12.5, fontWeight: 700, margin: "7px 2px 0", color: "var(--d-ink)" }}>Title, 3 bullets, a check question, and citation [6].</div>
              </div>
              {d.chatCard === "open" && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" onClick={d.insertChatSlide} style={{ ...btn("primary", true), minHeight: 34, padding: "0 11px", fontSize: 13 }}><Icon name="plus" size={15} stroke={2.5} /> Insert after slide 6</button>
                  <button type="button" onClick={() => { d.setChatText("Change it: "); }} style={{ ...btn("soft", true), minHeight: 34, padding: "0 11px", fontSize: 13 }}><Icon name="pencil" size={14} /> Change it</button>
                  <button type="button" onClick={() => d.setChatCard("discarded")} style={{ ...btn("ghost", true), minHeight: 34, padding: "0 11px", fontSize: 13 }}>Discard</button>
                </div>
              )}
              {d.chatCard === "inserted" && <div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--d-accentink)", display: "flex", gap: 6, alignItems: "center" }}><Icon name="check" size={15} stroke={3} /> Inserted after slide 6. Source [6] is in the sources list.</div>}
              {d.chatCard === "discarded" && <div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--d-muted)" }}>Discarded. Nothing was added.</div>}
            </div>
          </Fragment>
        )}
      </div>
      <div style={{ borderTop: "2px solid var(--d-border)", padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {chips.map((c) => <button key={c} type="button" onClick={() => d.setChatText(c.replace("…", " "))} style={{ minHeight: 28, padding: "0 10px", borderRadius: 999, border: "2px solid var(--d-accentshadow)", background: "var(--d-accentsoft)", color: "var(--d-accentink)", fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>{c}</button>)}
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
          <textarea aria-label="Message to Homeroom" value={d.chatText} onChange={(e: ChangeEvent<HTMLTextAreaElement>) => d.setChatText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); d.askChat(); } }} rows={2} placeholder="Ask for a new slide, an example, a question…" style={{ flex: 1, minWidth: 0, boxSizing: "border-box", resize: "none", borderRadius: 12, border: "2px solid var(--d-accent)", padding: "8px 10px", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "var(--d-ink)", background: "var(--d-bg)" }} />
          <button type="button" aria-label="Send" onClick={() => d.askChat()} style={{ width: 40, height: 40, borderRadius: 12, border: "2px solid var(--d-primarydeep)", background: "var(--d-primary)", color: "var(--d-primaryink)", display: "grid", placeItems: "center", cursor: "pointer", boxShadow: "0 3px 0 var(--d-primarydeep)" }}><Icon name="send" size={18} /></button>
        </div>
      </div>
    </aside>
  );
}

function ChatButton({ d }: { d: Deck }) {
  if (d.chatOpen) return null;
  return (
    <button type="button" aria-label="Ask Homeroom" title="Ask Homeroom" data-chat-button="1" onClick={() => d.openChat()} style={{ position: "absolute", right: 316, bottom: 18, zIndex: 48, width: 54, height: 54, borderRadius: 999, border: "3px solid var(--d-accentshadow)", background: "#8FB08A", color: "#FFFFFF", display: "grid", placeItems: "center", cursor: "pointer", boxShadow: "0 5px 0 #B5654A, 0 12px 22px rgba(0,0,0,0.2)" }}>
      <Icon name="chat" size={26} stroke={2.2} />
    </button>
  );
}

function AddSlideMenu({ d, style }: { d: Deck; style: CSSProperties }) {
  const item: CSSProperties = { width: "100%", minHeight: 38, padding: "0 10px", borderRadius: 9, border: "none", background: "transparent", color: "var(--d-ink)", fontWeight: 800, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, textAlign: "left", whiteSpace: "nowrap" };
  return (
    <Fragment>
      <div onClick={() => d.setAddMenu(null)} style={{ position: "fixed", inset: 0, zIndex: 44 }} />
      <div role="menu" aria-label="Add slide" style={{ position: "absolute", zIndex: 45, minWidth: 190, background: "var(--d-surface)", border: "2.5px solid var(--d-ink)", borderRadius: 14, padding: 6, boxShadow: "0 5px 0 var(--d-accentshadow), 0 14px 28px rgba(0,0,0,0.22)", ...style }}>
        <button type="button" role="menuitem" onClick={() => { d.setAddMenu(null); d.addAt(d.curIndex + 1); }} style={item}><Icon name="plus" size={17} /> Blank slide</button>
        <button type="button" role="menuitem" onClick={() => d.openChat("New slide on ")} style={item}><Icon name="sparkle" size={17} /> Generate with AI</button>
      </div>
    </Fragment>
  );
}

function AiTargetPreview({ d, wrapRef }: { d: Deck; wrapRef: { current: HTMLDivElement | null } }) {
  const act = openAiAction(d);
  const t = act ? aiTarget(d, act) : null;
  const key = t ? JSON.stringify(t) + d.curId + d.slides.length : "";
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const clear = () => {
      wrap.querySelectorAll(".hm-will").forEach((e) => e.classList.remove("hm-will"));
      wrap.querySelectorAll(".hm-aidim").forEach((e) => e.classList.remove("hm-aidim"));
      wrap.querySelectorAll("[data-willtag]").forEach((e) => e.remove());
      wrap.removeAttribute("data-ai-preview");
    };
    clear();
    if (!t) return clear;
    wrap.setAttribute("data-ai-preview", t.kind);
    const wr = wrap.getBoundingClientRect();
    const tag = (el: Element, text: string, corner: "tl" | "tr") => {
      const r = el.getBoundingClientRect();
      const sp = document.createElement("span");
      sp.className = "hm-willtag";
      sp.setAttribute("data-willtag", "1");
      sp.textContent = text;
      sp.style.top = Math.max(2, r.top - wr.top - 11) + "px";
      if (corner === "tr") sp.style.right = Math.max(2, wr.right - r.right - 6) + "px";
      else sp.style.left = Math.max(2, r.left - wr.left - 4) + "px";
      wrap.appendChild(sp);
    };
    if (!t.currentIn || t.ids.indexOf(d.curId) < 0) {
      if (t.skipped.indexOf(d.curId) >= 0) {
        const slide = wrap.firstElementChild;
        if (slide) { slide.classList.add("hm-aidim"); tag(slide, "Skipped (locked)", "tr"); }
      }
      return clear;
    }
    const slide = wrap.firstElementChild as HTMLElement | null;
    if (!slide) return clear;
    if (t.kind === "boxes" || t.kind === "highlight" || t.kind === "image") {
      const targets = t.boxes.map((k) => (k === "img" ? wrap.querySelector("[data-imgbox]") : wrap.querySelector("main [data-box='" + k + "'], [data-box='" + k + "']"))).filter((x): x is Element => !!x);
      const all = [...wrap.querySelectorAll("[data-box], [data-imgbox]")].filter((e) => !(e.hasAttribute("data-box") && e.closest("[data-imgbox]") && e.getAttribute("data-box") !== "cap"));
      targets.forEach((e) => e.classList.add("hm-will"));
      all.forEach((e) => { if (targets.indexOf(e) < 0 && !targets.some((x) => x.contains(e)) && !e.contains(targets[0])) e.classList.add("hm-aidim"); });
      if (targets[0]) tag(targets[0], "Will change", "tl");
    } else {
      slide.classList.add("hm-will");
      tag(slide, "Will change", "tr");
    }
    return clear;
  }, [key]);
  return null;
}

function SelectionTools({ d, wrapRef }: { d: Deck; wrapRef: { current: HTMLDivElement | null } }) {
  const [box, setBox] = useState<Pos | null>(null);
  const [hl, setHl] = useState<Pos | null>(null);
  const [im, setIm] = useState<Pos | null>(null);
  const [imgRect, setImgRect] = useState<Pos | null>(null);
  const [listBottom, setListBottom] = useState<number | null>(null);
  const [slideH, setSlideH] = useState<number>(400);
  const measure = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    setSlideH(wr.height);
    const rel = (r: DOMRect): Pos => ({ left: r.left - wr.left, top: r.top - wr.top, right: r.right - wr.left, bottom: r.bottom - wr.top, w: wr.width });
    if (d.boxSel.length > 0 && !d.hlSel) {
      const els = d.boxSel.map((k) => wrap.querySelector("[data-box='" + k + "']")).filter((x): x is Element => !!x);
      if (els.length === 0) { setBox(null); } else {
        const rs = els.map((e) => e.getBoundingClientRect());
        setBox(rel(new DOMRect(Math.min(...rs.map((r) => r.left)), Math.min(...rs.map((r) => r.top)), Math.max(...rs.map((r) => r.right)) - Math.min(...rs.map((r) => r.left)), Math.max(...rs.map((r) => r.bottom)) - Math.min(...rs.map((r) => r.top)))));
      }
    } else setBox(null);
    const imgEl = wrap.querySelector("[data-imgbox]");
    if (d.imgSel && imgEl && d.boxSel.length === 0 && !d.hlSel) setIm(rel(imgEl.getBoundingClientRect())); else setIm(null);
    setImgRect(imgEl ? rel(imgEl.getBoundingClientRect()) : null);
    const lis = [...wrap.querySelectorAll("main li, main ul li")];
    setListBottom(lis.length > 0 ? Math.max(...lis.map((l) => l.getBoundingClientRect().bottom)) - wr.top : null);
    const sel = window.getSelection();
    if (d.hlSel && sel && sel.rangeCount > 0 && !sel.isCollapsed) setHl(rel(sel.getRangeAt(0).getBoundingClientRect()));
    else setHl(null);
  };
  useEffect(() => {
    measure();
    const t = setTimeout(measure, 30);
    return () => clearTimeout(t);
  }, [d.boxSel, d.hlSel, d.curId, d.slides, d.regenOpen, d.imgSel, d.modal]);
  const tool = (icon: IconName, label: string, onClick: () => void, danger?: boolean) => (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={label} aria-label={label} style={{ minHeight: 32, padding: "0 9px", borderRadius: 9, border: "none", background: "transparent", color: danger ? "var(--d-danger)" : "var(--d-ink)", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
      <Icon name={icon} size={16} /> {label}
    </button>
  );
  const lockedTool = (icon: IconName, label: string) => (
    <span className="hm-tip"><button type="button" disabled aria-label={label + ". Slide is locked. Unlock to use AI"} style={{ minHeight: 32, padding: "0 9px", borderRadius: 9, border: "none", background: "transparent", color: "var(--d-ink)", fontWeight: 800, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", opacity: 0.45, cursor: "not-allowed" }}><Icon name={icon} size={16} /> {label}</button><span className="hm-tipbox" role="tooltip">Slide is locked. Unlock to use AI</span></span>
  );
  const shell: CSSProperties = { position: "absolute", zIndex: 40, display: "inline-flex", alignItems: "center", gap: 2, padding: 3, background: "var(--d-surface)", border: "2px solid var(--d-ink)", borderRadius: 12, boxShadow: "0 4px 0 var(--d-accentshadow), 0 10px 20px rgba(0,0,0,0.18)" };
  const clampTop = (t: number) => Math.max(6, t);
  return (
    <Fragment>
      {box && !d.regenOpen && d.modal === null && (() => {
        const est = 270;
        const h = 42;
        let left = Math.max(6, Math.min(box.left - 4, box.w - est - 6));
        let top = box.bottom + 12;
        const rightFits = box.right + 14 + est < box.w - 6 && !(imgRect && box.right + 14 < imgRect.right && box.right + 14 + est > imgRect.left && box.bottom > imgRect.top && box.top < imgRect.bottom);
        if (rightFits) {
          left = box.right + 14;
          top = Math.max(6, box.top + (box.bottom - box.top) / 2 - h / 2);
        } else if (top + h > slideH - 6) {
          top = Math.max(6, box.top - h - 12);
        } else if (listBottom !== null && box.bottom < listBottom - 4 && listBottom + 12 + h < slideH - 6) {
          top = listBottom + 14;
        }
        return (
          <div role="toolbar" aria-label="Selected text box actions" data-box-tools="1" style={{ ...shell, left, top }}>
            {d.curLocked ? lockedTool("sparkle", "Regenerate") : tool("sparkle", "Regenerate", () => d.openRegenFor({ kind: "boxes", keys: d.boxSel }))}
            {d.curLocked ? lockedTool("motion", "Animate") : tool("motion", "Animate", d.animateBoxes)}
            {tool("trash", "Delete", d.deleteBoxes, true)}
          </div>
        );
      })()}
      {hl && d.hlSel && !d.regenOpen && d.modal === null && (() => {
        const est = 170;
        const fitsRight = hl.right + 10 + est < hl.w - 6 && !(imgRect && hl.right + 10 + est > imgRect.left - 4 && hl.top < imgRect.bottom && hl.bottom > imgRect.top);
        const left = fitsRight ? hl.right + 10 : Math.max(6, Math.min(hl.left, hl.w - est - 6));
        const belowList = listBottom !== null && listBottom + 12 + 44 < slideH - 4 ? listBottom + 14 : hl.bottom + 10;
        const top = fitsRight ? Math.max(4, (hl.top + hl.bottom) / 2 - 21) : belowList;
        const leftR = hl.right + 10;
        const useRight = top === hl.top - 50 && false;
        const fmt = (cmd: string) => { try { document.execCommand(cmd); } catch (err) { /* ignore */ } };
        return (
          <div role="toolbar" aria-label="Highlighted text actions" data-hl-bubble="1" style={{ ...shell, left, top }}>
            <button type="button" disabled={d.curLocked} title={d.curLocked ? "Slide is locked. Unlock to use AI" : undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => d.openRegenFor({ kind: "highlight", text: d.hlSel ? d.hlSel.text : "", box: d.hlSel ? d.hlSel.box : "title" })} style={{ minHeight: 32, padding: "0 10px", borderRadius: 9, border: "none", background: "var(--d-primary)", color: "var(--d-primaryink)", fontWeight: 900, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}><Icon name="sparkle" size={15} /> Regenerate</button>
            <span aria-hidden="true" style={{ width: 2, height: 20, background: "var(--d-border)", borderRadius: 2, margin: "0 2px" }} />
            <button type="button" aria-label="Bold" title="Bold" onMouseDown={(e) => e.preventDefault()} onClick={() => fmt("bold")} style={{ width: 30, height: 32, borderRadius: 8, border: "none", background: "transparent", color: "var(--d-ink)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>B</button>
            <button type="button" aria-label="Italic" title="Italic" onMouseDown={(e) => e.preventDefault()} onClick={() => fmt("italic")} style={{ width: 30, height: 32, borderRadius: 8, border: "none", background: "transparent", color: "var(--d-ink)", fontStyle: "italic", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>I</button>
          </div>
        );
      })()}
      {im && !d.regenOpen && d.modal === null && !d.animOpen && (() => {
        const est = 250;
        const left = Math.max(6, Math.min(im.left, im.w - est - 6));
        const capEl = wrapRef.current ? wrapRef.current.querySelector("main [data-box='cap']") : null;
        const capBottom = capEl ? capEl.getBoundingClientRect().bottom - wrapRef.current!.getBoundingClientRect().top : im.bottom;
        let top = Math.max(im.bottom, capBottom) + 10;
        if (top + 44 > slideH - 4) top = Math.max(6, im.top - 54);
        return (
          <div role="toolbar" aria-label="Selected image actions" data-img-tools="1" style={{ ...shell, left, top }}>
            {d.curLocked ? lockedTool("image", "Replace image") : tool("image", "Replace image", d.openReplace)}
            {tool("trash", "Delete", d.deleteImage, true)}
          </div>
        );
      })()}
    </Fragment>
  );
}

function EditorLayout({ d, pal }: { d: Deck; pal: PalId }) {
  const s = d.cur;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const firstCur = useRef<boolean>(true);
  const cite: Cite = { hl: d.hl, toggle: (n) => d.setHl(d.hl === n ? null : n), sources: BASE_SOURCES.concat(d.chatSources) };
  useEffect(() => {
    const p = d.play;
    if (!p || !p.playing) return;
    const a = d.anims[p.id];
    if (!a || !p.auto) return;
    const tl = timeline(a.steps);
    const span = tl.groups > 0 ? (tl.groupEnd[p.step] ?? 0) - (tl.groupStart[p.step] ?? 0) : 0;
    const t = setTimeout(() => d.nextStep(), Math.max(700, span + 450));
    return () => clearTimeout(t);
  }, [d.play]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = d.play;
      if (!p || d.present) return;
      const tgt = e.target as HTMLElement | null;
      if (tgt && (tgt.tagName === "TEXTAREA" || tgt.tagName === "INPUT" || tgt.tagName === "SELECT" || tgt.isContentEditable)) return;
      if (e.key === " " || e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); d.nextStep(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); d.prevStep(); }
      else if (e.key === "Escape") d.stopPlay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [d.play]);
  useEffect(() => { if (firstCur.current) { firstCur.current = false; return; } d.setPlay(null); d.setBoxSel([]); d.setHlSel(null); d.setImgSel(false); d.setRegenOpen(false); }, [d.curId]);
  return (
    <Frame d={d} pal={pal}>
      <div style={{ display: "grid", gridTemplateColumns: "236px minmax(0,1fr) 300px", flex: 1, minHeight: 0, width: "100%" }}>
        <aside aria-label="Slides" className="hmd-scroll" style={{ borderRight: "2px solid var(--d-border)", background: "var(--d-soft)", overflowY: "auto", padding: "10px 10px 90px 8px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, paddingLeft: 6 }}>
            <strong style={{ fontSize: 14, whiteSpace: "nowrap" }}>{d.sel.length > 0 ? d.sel.length + " selected" : d.slides.length + " slides"}</strong>
            <button type="button" onClick={d.selectAll} style={{ ...btn("ghost", true), minHeight: 30, padding: "0 9px", fontSize: 12.5 }}>{d.sel.length === d.slides.length ? "Clear all" : "Select all"}</button>
          </div>
          {d.slides.map((x, i) => <Thumb key={x.id} d={d} s={x} i={i} />)}
          <div style={{ paddingLeft: 58 }}>
            <span style={{ position: "relative", display: "block" }}>
            {d.addMenu === "rail" && <AddSlideMenu d={d} style={{ bottom: "calc(100% + 6px)", left: 0, right: 0 }} />}
            <button type="button" aria-haspopup="menu" aria-expanded={d.addMenu === "rail"} onClick={() => d.setAddMenu(d.addMenu === "rail" ? null : "rail")} style={{ ...btn("ghost", true), width: "100%", borderStyle: "dashed", borderColor: "var(--d-accent)", color: "var(--d-accentink)", background: "var(--d-surface)" }}>
              <Icon name="plus" size={17} stroke={2.5} /> Add slide
            </button>
            </span>
          </div>
        </aside>
        <main className="hmd-scroll" style={{ padding: "14px 26px 26px", overflowY: "auto", minWidth: 0, display: "flex", flexDirection: "column", gap: 12, background: "var(--d-bg)" }}>
          <Nudge d={d} />
          {d.hint && (
            <div role="status" data-hint="1" style={{ width: "100%", maxWidth: 720, margin: "0 auto", display: "flex", alignItems: "center", gap: 10, padding: "7px 8px 7px 14px", borderRadius: 999, background: "var(--d-accentsoft)", border: "2px dashed #A9C3A4", color: "var(--d-accentink)", fontSize: 14, fontWeight: 800 }}>
              <Icon name="sparkle" size={16} />
              <span>Click a text box or highlight words to regenerate just that part</span>
              <button type="button" aria-label="Dismiss hint" onClick={() => d.setHint(false)} style={{ marginLeft: "auto", width: 28, height: 28, borderRadius: 999, border: "none", background: "transparent", color: "var(--d-accentink)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="x" size={15} /></button>
            </div>
          )}
          <div ref={wrapRef} style={{ width: "100%", maxWidth: 720, margin: "0 auto", borderRadius: 12, border: "2px solid var(--d-border)", overflow: "visible", boxShadow: "0 6px 0 var(--d-accentshadow), 0 16px 30px rgba(0,0,0,0.10)", flex: "none", position: "relative" }}>
            <div onClick={() => { if (d.play && d.play.id === s.id) d.nextStep(); }} style={{ position: "relative" }}>
            <SlideView key={s.id} s={s} imgPick={d.play && d.play.id === s.id ? null : { sel: d.imgSel, onPick: d.pickImg }} pick={d.play && d.play.id === s.id ? null : { sel: d.boxSel, onPick: d.pickBox }} editable={!(d.play && d.play.id === s.id)} cite={cite} anim={d.anims[s.id] && d.play && d.play.id === s.id ? { steps: d.anims[s.id].steps, group: d.play.step, animate: d.play.playing } : null} onEdit={(p) => d.edit(s.id, p)} onOpenIllo={() => d.openIllo(s.id)} onGenNow={() => d.applyIllo(s.id, s.img ? s.img.desc : "")} />
            </div>
            {d.anims[s.id] && (() => {
              const p = d.play && d.play.id === s.id ? d.play : null;
              const total = Math.max(0, timeline(d.anims[s.id].steps).groups - 1);
              const done = !!p && p.step >= total + 1;
              return (
                <div style={{ position: "absolute", left: 10, bottom: 10, zIndex: 5, display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.96)", border: "2px solid #2B2A22", borderRadius: 999, padding: 3, boxShadow: "0 3px 0 rgba(0,0,0,0.25)" }}>
                  {!p || done ? (
                    <Fragment>
                    <button type="button" onClick={() => d.startPlay(s.id)} style={{ minHeight: 30, padding: "0 12px 0 9px", borderRadius: 999, border: "none", background: "transparent", color: "#2B2A22", fontWeight: 900, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}><Icon name="play" size={15} /> {done ? "Play again" : "Play"}</button>
                    <button type="button" onClick={() => d.startPlay(s.id, true)} style={{ minHeight: 30, padding: "0 12px", borderRadius: 999, border: "none", borderLeft: "2px solid #D9D6C8", background: "transparent", color: "#2B2A22", fontWeight: 900, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>Play all</button>
                    </Fragment>
                  ) : (
                    <Fragment>
                      <button type="button" onClick={d.nextStep} style={{ minHeight: 30, padding: "0 12px 0 9px", borderRadius: 999, border: "none", background: "transparent", color: "#2B2A22", fontWeight: 900, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}><Icon name="play" size={15} /> Next</button>
                      {!p.auto && <button type="button" onClick={() => d.setAuto(true)} style={{ minHeight: 30, padding: "0 10px", borderRadius: 999, border: "none", background: "transparent", color: "#2B2A22", fontWeight: 900, fontSize: 13, cursor: "pointer" }}>Play all</button>}
                      <span style={{ fontSize: 12.5, fontWeight: 800, color: "#4A4B40", whiteSpace: "nowrap" }}>{p.auto ? "Auto · " : ""}Click {Math.min(p.step, total)} of {total}</span>
                      <button type="button" onClick={d.stopPlay} aria-label="Stop preview" style={{ width: 28, height: 28, borderRadius: 999, border: "none", background: "transparent", color: "#2B2A22", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="x" size={15} /></button>
                    </Fragment>
                  )}
                </div>
              );
            })()}
            <SelectionTools d={d} wrapRef={wrapRef} />
            <AiTargetPreview d={d} wrapRef={wrapRef} />
          </div>
          <div style={{ width: "100%", maxWidth: 720, margin: "4px auto 0" }}><NotesArea d={d} /></div>
        </main>
        <SourcesPanel d={d} />
      </div>
    </Frame>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const d = useDeck();
  return (
    <Page title="Homeroom deck page: slide editor" summary="The screen a teacher lands on right after a deck is generated, laid out like Google Slides. Each deck is individual. Garden palette, in Nunito." width="full">
      <style>{CSS_TEXT}</style>
      <Section id="mockup" heading="Google Slides-style editor">
        <Text>Click any text on the slide to edit it. Tick the boxes next to slide thumbnails to select several slides; the AI actions in the toolbar then apply to the selection, otherwise to the slide you are on. Click a [number] on the slide or in the notes to highlight its source on the right.</Text>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Button label="Select slides 6 and 8" variant="quiet" onClick={() => { d.setBoxSel([]); d.setHlSel(null); d.setSel(["s6", "s8"]); }} />
          <Button label="Clear selection" variant="quiet" onClick={() => d.setSel([])} />
          <Button label="Show export heads-up" variant="quiet" onClick={() => d.setModal("export")} />
          <Button label="Open My style" variant="quiet" onClick={() => d.setModal("style")} />
          <Button label="Bring back the style nudge" variant="quiet" onClick={() => d.setNudge(true)} />
        </div>
        <EditorLayout d={d} pal="garden" />
        <div style={{ color: theme.text.secondary, fontSize: 14.5, lineHeight: 1.5 }}>
          What changed from the three options: one layout instead of three, a top toolbar for all editing and AI actions, no week tabs, speaker notes under the slide, citations inline on the slide as well as in the notes, and a My style panel for a writing sample.
        </div>
      </Section>
    </Page>
  );
}
