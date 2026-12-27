import PptxGenJS from "pptxgenjs";
import {
  chromeShapes,
  fonts,
  resolveFontSizePt,
  resolveLayout,
  resolveTheme,
  SLIDE_H,
  SLIDE_W,
  type ChromeStyle,
  type DeckThemeId,
  type SlideLayoutId,
} from "../editor/themes";
import type { EditorDeck, EditorSlide, SlideElement, TextAlign, TextStyle } from "../editor/types";

export const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const W = SLIDE_W;
const H = SLIDE_H;
const PAD = 0.7;

export type Palette = {
  background: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accentSoft: string;
  border: string;
  onAccent: string;
  heading: string;
  body: string;
  chrome: ChromeStyle;
};

export function hex6(c: string): string {
  const clean = c.replace(/^#/, "").trim().toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean)) return clean;
  if (/^[0-9A-F]{3}$/.test(clean)) {
    return clean
      .split("")
      .map((ch) => ch + ch)
      .join("");
  }
  return "18181B";
}

export function pptxPalette(id: DeckThemeId = "garden"): Palette {
  const t = resolveTheme(id);
  return {
    background: hex6(t.background),
    surface: hex6(t.surface),
    ink: hex6(t.ink),
    muted: hex6(t.muted),
    accent: hex6(t.accent),
    accentSoft: hex6(t.accentSoft),
    border: hex6(t.border),
    onAccent: hex6(t.onAccent),
    heading: sanitizeSlidesFont(t.pptxHeading, "Arial"),
    body: sanitizeSlidesFont(t.pptxBody, "Arial"),
    chrome: t.chrome,
  };
}

export function pptxFilename(title: string) {
  const slug = (title || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return (slug || "homeroom-deck") + ".pptx";
}

const GENERIC_CSS_FONTS = new Set([
  "sans-serif",
  "serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "-apple-system",
  "blinkmacsystemfont",
]);

const SLIDES_NATIVE_FACES = new Map<string, string>(
  Object.values(fonts).map(([, , face]) => [face.toLowerCase(), face]),
);

/**
 * Guarantees a Google Slides / PowerPoint native typeface name with no CSS
 * variables or generic fallback families (system-ui, ui-sans-serif, etc.).
 */
export function sanitizeSlidesFont(face: string | undefined, fallback = "Arial"): string {
  if (!face) return fallback;
  const parts = face.split(",").map((p) => p.trim().replace(/^["']|["']$/g, ""));
  for (const part of parts) {
    if (!part || part.startsWith("var(")) continue;
    const lower = part.toLowerCase();
    if (GENERIC_CSS_FONTS.has(lower)) continue;
    const exact = SLIDES_NATIVE_FACES.get(lower);
    if (exact) return exact;
    return part;
  }
  return fallback;
}

function resolveFontFace(fontFamily: TextStyle["fontFamily"], fallback: string): string {
  if (fontFamily && Object.hasOwn(fonts, fontFamily)) {
    return sanitizeSlidesFont(fonts[fontFamily][2], "Arial");
  }
  return sanitizeSlidesFont(fallback, "Arial");
}

function runOptions(style: TextStyle | undefined, base: number, font: string, defaultAlign?: TextAlign) {
  const s = style ?? {};
  const hl = s.highlightColor ? hex6(s.highlightColor) : s.highlight ? "FFE681" : undefined;
  const color = s.color ? hex6(s.color) : hl ? "18181B" : undefined;
  return {
    fontFace: resolveFontFace(s.fontFamily, font),
    fontSize: resolveFontSizePt(s.fontSize, base),
    bold: s.bold,
    italic: s.italic || undefined,
    underline: s.underline ? { style: "sng" as const } : undefined,
    strike: s.strikethrough ? true : undefined,
    highlight: hl,
    align: s.align ?? defaultAlign,
    ...(color ? { color } : {}),
  };
}

function resolveBullet(e: SlideElement, mode: "bullets" | "numbered" | "plain") {
  const lt = e.style?.listType;
  if (lt === "bullet") return { indent: 20 };
  if (lt === "number") return { type: "number" as const };
  if (lt === "none") return false as const;
  if (mode === "numbered") return { type: "number" as const };
  if (mode === "bullets" && e.kind === "bullet") return { indent: 20 };
  return false as const;
}

type Img = { data: string; w: number; h: number } | null;

function dims(buf: Uint8Array): { w: number; h: number } | null {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf.length > 24) return { w: v.getUint32(16), h: v.getUint32(20) };
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf.length > 10) return { w: v.getUint16(6, true), h: v.getUint16(8, true) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { w: v.getUint16(i + 7), h: v.getUint16(i + 5) };
      }
      i += 2 + v.getUint16(i + 2);
    }
  }
  return null;
}

function sniff(buf: Uint8Array) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf[0] === 0x47 && buf[1] === 0x49) return "image/gif";
  return null;
}

const MAX_IMAGE = 8 * 1024 * 1024;

export async function loadImage(url: string, fetcher: typeof fetch = fetch): Promise<Img> {
  try {
    let bytes: Uint8Array;
    if (url.startsWith("data:")) {
      const m = /^data:[^;,]+;base64,([\s\S]*)$/.exec(url);
      if (!m) return null;
      bytes = new Uint8Array(Buffer.from(m[1], "base64"));
    } else if (url.startsWith("https://")) {
      const res = await fetcher(url, { signal: AbortSignal.timeout(8000), redirect: "follow" });
      if (!res.ok) return null;
      bytes = new Uint8Array(await res.arrayBuffer());
    } else return null;
    if (!bytes.length || bytes.length > MAX_IMAGE) return null;
    const mime = sniff(bytes);
    const d = dims(bytes);
    if (!mime || !d || !d.w || !d.h) return null;
    return { data: mime + ";base64," + Buffer.from(bytes).toString("base64"), w: d.w, h: d.h };
  } catch {
    return null;
  }
}

const texts = (s: EditorSlide) => [...s.elements].filter((e) => e.kind !== "image").sort((a, b) => a.position - b.position);
const titleOf = (s: EditorSlide) => texts(s).find((e) => e.kind === "title");
const bodyOf = (s: EditorSlide) => texts(s).filter((e) => e.kind !== "title" && e.text.trim());

export function notesFor(slide: EditorSlide) {
  const parts = [slide.notes?.trim() ?? ""];
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const c of slide.citations ?? []) {
    const where = c.url ?? (c.filename ? c.filename + (c.pageNumber ? ", p. " + c.pageNumber : "") : "");
    const label = [c.labelTitle, where].filter(Boolean).join(" — ");
    if (label && !seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  if (labels.length) parts.push("Sources:\n" + labels.map((l, i) => "[" + (i + 1) + "] " + l).join("\n"));
  if (slide.image?.sourceLine) parts.push("Image: " + slide.image.sourceLine);
  return parts.filter(Boolean).join("\n\n");
}

type Box = { x: number; y: number; w: number; h: number };

function clampBox(b: Box): Box {
  const x = Math.max(0, Math.min(W - 0.1, Number.isFinite(b.x) ? b.x : 0));
  const y = Math.max(0, Math.min(H - 0.1, Number.isFinite(b.y) ? b.y : 0));
  const w = Math.max(0.04, Math.min(W - x, Number.isFinite(b.w) ? b.w : 1));
  const h = Math.max(0.04, Math.min(H - y, Number.isFinite(b.h) ? b.h : 1));
  return { x, y, w, h };
}

export async function deckToPptx(deck: EditorDeck, opts: { fetcher?: typeof fetch } = {}): Promise<Buffer> {
  const theme = resolveTheme(deck.theme);
  const pal = pptxPalette(deck.theme);
  const pres = new PptxGenJS();
  pres.layout = "LAYOUT_WIDE";
  pres.title = deck.title || "Homeroom deck";
  pres.author = "Homeroom";
  pres.theme = { headFontFace: pal.heading, bodyFontFace: pal.body };

  const images = await Promise.all(
    deck.slides.map((s) => (s.image ? loadImage(s.image.url, opts.fetcher) : Promise.resolve(null))),
  );
  const ordered = deck.slides.map((s, i) => [s, images[i]] as const).sort((a, b) => a[0].position - b[0].position);

  for (const [slide, img] of ordered) {
    const p = pres.addSlide();
    p.background = { color: pal.background };
    const layout: SlideLayoutId = resolveLayout(slide);
    const title = titleOf(slide);
    const body = bodyOf(slide);

    // 1. Render shared template chrome shapes (native PPTX vector shapes: rect, roundRect, ellipse, line)
    for (const shape of chromeShapes(theme, layout)) {
      const dashType = shape.dash === "dash" ? "dash" : shape.dash === "dot" ? "sysDot" : undefined;
      const transparency = shape.opacity != null ? Math.round((1 - Math.max(0, Math.min(1, shape.opacity))) * 100) : undefined;
      if (shape.shape === "line") {
        const lx = Math.max(0, Math.min(W, Number.isFinite(shape.x) ? shape.x : 0));
        const ly = Math.max(0, Math.min(H, Number.isFinite(shape.y) ? shape.y : 0));
        const lw = Math.max(0, Math.min(W - lx, Number.isFinite(shape.w) ? shape.w : 0));
        const lh = Math.max(0, Math.min(H - ly, Number.isFinite(shape.h) ? shape.h : 0));
        p.addShape("line", {
          x: lx,
          y: ly,
          w: lw,
          h: lh,
          line: {
            color: hex6(shape.line),
            width: shape.linePt ?? 1,
            ...(dashType ? { dashType } : {}),
            ...(transparency != null ? { transparency } : {}),
          },
        });
        continue;
      }
      const box = clampBox({ x: shape.x, y: shape.y, w: shape.w, h: shape.h });
      p.addShape(shape.shape, {
        ...box,
        ...(shape.fill
          ? { fill: { color: hex6(shape.fill), ...(transparency != null ? { transparency } : {}) } }
          : { fill: { type: "none" } }),
        line: shape.line
          ? {
              color: hex6(shape.line),
              width: shape.linePt ?? 1,
              ...(dashType ? { dashType } : {}),
              ...(transparency != null ? { transparency } : {}),
            }
          : { color: hex6(shape.fill ?? pal.background), width: 0 },
        ...(shape.shape === "roundRect" && shape.radius ? { rectRadius: shape.radius } : {}),
      });
    }

    // Safe content inset accounting for template chrome (prevents overlap on Google Slides import)
    const leftPad =
      pal.chrome === "lab-notebook"
        ? 0.96
        : pal.chrome === "left-rail" || pal.chrome === "museum-plaque" || pal.chrome === "index-card"
          ? 0.85
          : pal.chrome === "blueprint" || pal.chrome === "botanical" || pal.chrome === "comic-strip"
            ? 0.78
            : PAD;
    const rightPad =
      pal.chrome === "travel-poster"
        ? 1.55
        : pal.chrome === "museum-plaque" || pal.chrome === "index-card"
          ? 0.85
          : pal.chrome === "blueprint" || pal.chrome === "botanical" || pal.chrome === "comic-strip"
            ? 0.78
            : PAD;
    const topPad =
      pal.chrome === "index-card"
        ? 0.96
        : pal.chrome === "broadsheet" || pal.chrome === "comic-strip" || pal.chrome === "museum-plaque"
          ? 0.78
          : pal.chrome === "lab-notebook" || pal.chrome === "blueprint" || pal.chrome === "botanical"
            ? 0.68
            : pal.chrome === "top-band"
              ? 0.55
              : pal.chrome === "framed-card"
                ? 0.6
                : 0.5;
    const bottomPad =
      pal.chrome === "travel-poster"
        ? 1.35
        : pal.chrome === "museum-plaque" || pal.chrome === "blueprint" || pal.chrome === "botanical"
          ? 0.95
          : pal.chrome === "bottom-bar" || pal.chrome === "comic-strip"
            ? 0.82
            : pal.chrome === "framed-card" || pal.chrome === "index-card"
              ? 0.68
              : 0.55;
    const contentW = W - leftPad - rightPad;

    const addTitle = (box: Box, size: number, align: TextAlign, color = pal.ink) => {
      if (!title?.text.trim()) return;
      const b = clampBox(box);
      const effectiveAlign = title.style?.align ?? align;
      p.addText([{ text: title.text, options: runOptions(title.style, size, pal.heading, effectiveAlign) }], {
        ...b,
        color,
        bold: title.style?.bold ?? true,
        align: effectiveAlign,
        valign: "middle",
        wrap: true,
        fit: "shrink",
        margin: [3, 6, 3, 6],
        lineSpacingMultiple: 1.12,
        fontFace: sanitizeSlidesFont(pal.heading, "Arial"),
      });
    };

    const accentBar = (x: number, y: number, w = 1.2) => {
      if (pal.chrome === "split-header" && layout !== "title-cover" && layout !== "section-divider") return;
      const b = clampBox({ x, y, w, h: 0.08 });
      p.addShape("rect", { ...b, fill: { color: pal.accent }, line: { color: pal.accent, width: 0 } });
    };

    const addCalloutBox = (el: SlideElement, box: Box, size: number) => {
      const b = clampBox(box);
      p.addShape("roundRect", {
        ...b,
        fill: { color: pal.accentSoft },
        line: { color: pal.border, width: 1 },
        rectRadius: 0.12,
      });
      p.addShape("rect", {
        ...clampBox({ x: b.x, y: b.y, w: 0.1, h: b.h }),
        fill: { color: pal.accent },
        line: { color: pal.accent, width: 0 },
      });
      const inner = clampBox({ x: b.x + 0.24, y: b.y + 0.1, w: Math.max(0.2, b.w - 0.36), h: Math.max(0.2, b.h - 0.2) });
      p.addText(
        [{ text: el.text, options: runOptions(el.style, size, pal.body, el.style?.align ?? "left") }],
        {
          ...inner,
          color: pal.ink,
          align: el.style?.align ?? "left",
          valign: "middle",
          wrap: true,
          fit: "shrink",
          margin: [4, 6, 4, 6],
          lineSpacingMultiple: 1.15,
          fontFace: sanitizeSlidesFont(pal.body, "Arial"),
        },
      );
    };

    const addBody = (
      els: SlideElement[],
      box: Box,
      size: number,
      align: TextAlign = "left",
      mode: "bullets" | "numbered" | "plain" = "bullets",
    ) => {
      if (!els.length) return;
      const b = clampBox(box);
      const hasCallout = els.some((e) => e.style?.callout);

      const totalChars = els.reduce((sum, e) => sum + e.text.length, 0);
      const safeSize = totalChars > 420 || els.length >= 6 ? Math.max(13, size - 2) : totalChars > 280 ? Math.max(14, size - 1) : size;
      if (!hasCallout) {
        p.addText(
          els.map((e) => ({
            text: e.text,
            options: {
              ...runOptions(e.style, safeSize, pal.body, align),
              bullet: resolveBullet(e, mode),
              breakLine: true,
              paraSpaceAfter: 8,
            },
          })),
          {
            ...b,
            color: pal.ink,
            align,
            valign: "top",
            wrap: true,
            fit: "shrink",
            margin: [4, 6, 4, 6],
            lineSpacingMultiple: 1.16,
            fontFace: sanitizeSlidesFont(pal.body, "Arial"),
          },
        );
        return;
      }

      // Partition into contiguous normal groups and individual callout cards
      type Segment = { kind: "group"; items: SlideElement[] } | { kind: "callout"; item: SlideElement };
      const segments: Segment[] = [];
      for (const el of els) {
        if (el.style?.callout) {
          segments.push({ kind: "callout", item: el });
        } else {
          const prev = segments.at(-1);
          if (prev && prev.kind === "group") prev.items.push(el);
          else segments.push({ kind: "group", items: [el] });
        }
      }
      const gap = 0.18;
      const totalGap = gap * Math.max(0, segments.length - 1);
      const usableH = Math.max(0.5, b.h - totalGap);
      const weights = segments.map((seg) => (seg.kind === "callout" ? 1.35 : Math.max(1, seg.items.length)));
      const weightSum = weights.reduce((a, c) => a + c, 0);
      let cursorY = b.y;
      segments.forEach((seg, i) => {
        const segH = Math.max(0.55, (usableH * weights[i]) / weightSum);
        const segBox = clampBox({ x: b.x, y: cursorY, w: b.w, h: segH });
        if (seg.kind === "callout") {
          addCalloutBox(seg.item, segBox, Math.max(15, size - 1));
        } else {
          p.addText(
            seg.items.map((e) => ({
              text: e.text,
              options: {
                ...runOptions(e.style, size, pal.body, align),
                bullet: resolveBullet(e, mode),
                breakLine: true,
                paraSpaceAfter: 6,
              },
            })),
            {
              ...segBox,
              color: pal.ink,
              align,
              valign: "top",
              wrap: true,
              fit: "shrink",
              margin: [4, 6, 4, 6],
              lineSpacingMultiple: 1.16,
              fontFace: sanitizeSlidesFont(pal.body, "Arial"),
            },
          );
        }
        cursorY += segH + gap;
      });
    };

    const addImagePanel = (box: Box) => {
      const b = clampBox(box);
      const sourceH = 0.52;
      const frame = clampBox({ x: b.x, y: b.y, w: b.w, h: Math.max(0.8, b.h - sourceH - 0.1) });
      p.addShape("roundRect", {
        ...frame,
        fill: { color: pal.surface },
        line: { color: pal.border, width: 1 },
        rectRadius: 0.1,
      });
      if (img) {
        const pad = 0.12;
        const maxW = Math.max(0.4, frame.w - pad * 2);
        const maxH = Math.max(0.4, frame.h - pad * 2);
        const r = Math.min(maxW / img.w, maxH / img.h);
        const iw = img.w * r;
        const ih = img.h * r;
        p.addImage({
          data: img.data,
          x: frame.x + (frame.w - iw) / 2,
          y: frame.y + (frame.h - ih) / 2,
          w: iw,
          h: ih,
          altText: slide.image?.alt || "",
        });
      } else {
        p.addText(slide.image?.alt || "Add an image", {
          ...frame,
          color: pal.muted,
          fontSize: 14,
          align: "center",
          valign: "middle",
          wrap: true,
          fontFace: pal.body,
        });
      }
      const line = slide.image?.sourceLine || (slide.image ? "Source unavailable" : "Image placeholder");
      p.addText(line, {
        ...clampBox({ x: frame.x, y: frame.y + frame.h + 0.08, w: frame.w, h: sourceH }),
        fontSize: 10,
        color: pal.muted,
        fontFace: pal.body,
        align: "center",
        valign: "top",
        wrap: true,
        fit: "shrink",
        margin: 0,
      });
    };

    const bodyTop = pal.chrome === "split-header" ? 2.02 : topPad + 1.5;
    const bodyH = H - bodyTop - bottomPad;

    switch (layout) {
      case "title-cover":
        addTitle({ x: leftPad + 0.4, y: 1.85, w: contentW - 0.8, h: 2.0 }, 46, "center");
        p.addShape("rect", {
          ...clampBox({ x: W / 2 - 0.7, y: 4.0, w: 1.4, h: 0.09 }),
          fill: { color: pal.accent },
          line: { color: pal.accent, width: 0 },
        });
        addBody(body, { x: leftPad + 1.0, y: 4.35, w: contentW - 2.0, h: 2.2 }, 22, "center", "plain");
        break;

      case "section-divider": {
        const barX = pal.chrome === "framed-card" ? 0.34 : 0;
        const barY = pal.chrome === "framed-card" ? 0.3 : 0;
        const barH = pal.chrome === "framed-card" ? H - 0.6 : H;
        p.addShape("rect", {
          ...clampBox({ x: barX, y: barY, w: 0.38, h: barH }),
          fill: { color: pal.accent },
          line: { color: pal.accent, width: 0 },
        });
        addTitle({ x: leftPad + 0.45, y: 2.2, w: contentW - 0.5, h: 1.8 }, 42, "left", pal.accent);
        addBody(body, { x: leftPad + 0.45, y: 4.15, w: contentW - 0.5, h: 2.3 }, 20, "left", "plain");
        break;
      }

      case "callout-quote": {
        addTitle({ x: leftPad, y: topPad, w: contentW, h: 0.85 }, 24, "center", pal.muted);
        const [lead, ...rest] = body;
        const cardBox = clampBox({ x: leftPad + 0.45, y: topPad + 1.1, w: contentW - 0.9, h: 3.35 });
        p.addShape("roundRect", {
          ...cardBox,
          fill: { color: pal.accentSoft },
          line: { color: pal.border, width: 1.25 },
          rectRadius: 0.14,
        });
        p.addShape("rect", {
          ...clampBox({ x: cardBox.x, y: cardBox.y, w: 0.14, h: cardBox.h }),
          fill: { color: pal.accent },
          line: { color: pal.accent, width: 0 },
        });
        if (lead) {
          p.addText([{ text: lead.text, options: runOptions(lead.style, 32, pal.heading, lead.style?.align ?? "center") }], {
            ...clampBox({ x: cardBox.x + 0.4, y: cardBox.y + 0.25, w: cardBox.w - 0.7, h: cardBox.h - 0.5 }),
            color: pal.accent,
            align: lead.style?.align ?? "center",
            valign: "middle",
            wrap: true,
            fit: "shrink",
            margin: 4,
            fontFace: pal.heading,
          });
        }
        addBody(rest, { x: leftPad + 1.2, y: cardBox.y + cardBox.h + 0.3, w: contentW - 2.4, h: H - (cardBox.y + cardBox.h + 0.3) - bottomPad }, 18, "center", "plain");
        break;
      }

      case "two-column": {
        addTitle({ x: leftPad, y: topPad, w: contentW, h: 1.05 }, 34, "left");
        accentBar(leftPad, topPad + 1.18);
        const half = Math.ceil(body.length / 2);
        const colGap = 0.4;
        const colW = (contentW - colGap) / 2;
        const leftCard = clampBox({ x: leftPad, y: bodyTop, w: colW, h: bodyH });
        const rightCard = clampBox({ x: leftPad + colW + colGap, y: bodyTop, w: colW, h: bodyH });
        for (const card of [leftCard, rightCard]) {
          p.addShape("roundRect", {
            ...card,
            fill: { color: pal.surface },
            line: { color: pal.border, width: 1 },
            rectRadius: 0.12,
          });
        }
        addBody(body.slice(0, half), { x: leftCard.x + 0.25, y: leftCard.y + 0.22, w: leftCard.w - 0.5, h: leftCard.h - 0.44 }, 19);
        addBody(body.slice(half), { x: rightCard.x + 0.25, y: rightCard.y + 0.22, w: rightCard.w - 0.5, h: rightCard.h - 0.44 }, 19);
        break;
      }

      case "three-cards": {
        addTitle({ x: leftPad, y: topPad, w: contentW, h: 1.05 }, 34, "left");
        accentBar(leftPad, topPad + 1.18);
        const gap = 0.3;
        const cardW = (contentW - gap * 2) / 3;
        const buckets: SlideElement[][] = [[], [], []];
        body.forEach((el, idx) => buckets[idx % 3].push(el));
        for (let i = 0; i < 3; i++) {
          const card = clampBox({ x: leftPad + i * (cardW + gap), y: bodyTop, w: cardW, h: bodyH });
          p.addShape("roundRect", {
            ...card,
            fill: { color: pal.surface },
            line: { color: pal.border, width: 1 },
            rectRadius: 0.12,
          });
          p.addShape("rect", {
            ...clampBox({ x: card.x + 0.18, y: card.y, w: card.w - 0.36, h: 0.1 }),
            fill: { color: pal.accent },
            line: { color: pal.accent, width: 0 },
          });
          addBody(
            buckets[i],
            { x: card.x + 0.22, y: card.y + 0.3, w: card.w - 0.44, h: card.h - 0.5 },
            18,
            "left",
            buckets[i].length > 1 ? "bullets" : "plain",
          );
        }
        break;
      }

      case "big-stat": {
        addTitle({ x: leftPad, y: topPad, w: contentW, h: 1.05 }, 34, "left");
        accentBar(leftPad, topPad + 1.18);
        const [stat, ...rest] = body;
        const statW = contentW * 0.42;
        const gap = 0.45;
        const statCard = clampBox({ x: leftPad, y: bodyTop, w: statW, h: bodyH });
        p.addShape("roundRect", {
          ...statCard,
          fill: { color: pal.accentSoft },
          line: { color: pal.border, width: 1.25 },
          rectRadius: 0.14,
        });
        p.addShape("rect", {
          ...clampBox({ x: statCard.x + 0.3, y: statCard.y, w: statCard.w - 0.6, h: 0.12 }),
          fill: { color: pal.accent },
          line: { color: pal.accent, width: 0 },
        });
        if (stat) {
          p.addText([{ text: stat.text, options: runOptions(stat.style, 44, pal.heading, stat.style?.align ?? "center") }], {
            ...clampBox({ x: statCard.x + 0.25, y: statCard.y + 0.35, w: statCard.w - 0.5, h: statCard.h - 0.6 }),
            color: pal.accent,
            bold: stat.style?.bold ?? true,
            align: stat.style?.align ?? "center",
            valign: "middle",
            wrap: true,
            fit: "shrink",
            margin: 4,
            fontFace: pal.heading,
          });
        }
        addBody(rest, { x: leftPad + statW + gap, y: bodyTop + 0.15, w: contentW - statW - gap, h: bodyH - 0.15 }, 20);
        break;
      }

      case "steps": {
        addTitle({ x: leftPad, y: topPad, w: contentW, h: 1.05 }, 34, "left");
        accentBar(leftPad, topPad + 1.18);
        const card = clampBox({ x: leftPad, y: bodyTop, w: contentW, h: bodyH });
        p.addShape("roundRect", {
          ...card,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 1 },
          rectRadius: 0.12,
        });
        addBody(
          body,
          { x: card.x + 0.35, y: card.y + 0.25, w: card.w - 0.7, h: card.h - 0.5 },
          21,
          "left",
          "numbered",
        );
        break;
      }

      case "image-text": {
        const gap = 0.45;
        const textW = contentW * 0.52;
        const imgW = contentW - textW - gap;
        addTitle({ x: leftPad, y: topPad, w: textW, h: 1.15 }, 31, "left");
        accentBar(leftPad, topPad + 1.25);
        addBody(body, { x: leftPad, y: bodyTop, w: textW, h: bodyH }, 19);
        addImagePanel({ x: leftPad + textW + gap, y: bodyTop - 0.1, w: imgW, h: bodyH + 0.1 });
        break;
      }

      case "image-left": {
        const gap = 0.45;
        const imgW = contentW * 0.46;
        const textW = contentW - imgW - gap;
        const textX = leftPad + imgW + gap;
        addImagePanel({ x: leftPad, y: bodyTop - 0.1, w: imgW, h: bodyH + 0.1 });
        addTitle({ x: textX, y: topPad, w: textW, h: 1.15 }, 31, "left");
        accentBar(textX, topPad + 1.25);
        addBody(body, { x: textX, y: bodyTop, w: textW, h: bodyH }, 19);
        break;
      }

      default:
        addTitle({ x: leftPad, y: topPad, w: contentW, h: 1.05 }, 34, "left");
        accentBar(leftPad, topPad + 1.18);
        addBody(body, { x: leftPad, y: bodyTop, w: contentW, h: bodyH }, 22);
    }

    const notes = notesFor(slide);
    if (notes) p.addNotes(notes);
  }
  const out = await pres.write({ outputType: "nodebuffer" });
  return out as Buffer;
}
