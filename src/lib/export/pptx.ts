import PptxGenJS from "pptxgenjs";
import { fonts, themes, type DeckThemeId, type SlideLayoutId } from "../editor/themes";
import type { EditorDeck, EditorSlide, SlideElement, TextStyle } from "../editor/types";

export const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const W = 13.333;
const H = 7.5;
const PAD = 0.7;

type Palette = { background: string; ink: string; accent: string; muted: string; heading: string; body: string };

const hex = (c: string) => c.replace("#", "").toUpperCase();
const firstFont = (stack: string) => stack.split(",")[0].replace(/["']/g, "").trim();

function mix(a: string, b: string, t: number) {
  const pa = parseInt(hex(a), 16);
  const pb = parseInt(hex(b), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function pptxPalette(id: DeckThemeId = "garden"): Palette {
  const t = Object.hasOwn(themes, id) ? themes[id] : themes.garden;
  return {
    background: hex(t.background),
    ink: hex(t.ink),
    accent: hex(t.accent),
    muted: mix(t.ink, t.background, 0.4),
    heading: firstFont(t.heading),
    body: firstFont(t.body),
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

function runOptions(style: TextStyle | undefined, base: number, font: string) {
  const s = style ?? {};
  const scale = Math.min(160, Math.max(70, s.fontSize ?? 100)) / 100;
  return {
    fontFace: s.fontFamily && fonts[s.fontFamily] ? firstFont(fonts[s.fontFamily][0]) : font,
    fontSize: Math.round(base * scale),
    bold: s.bold,
    italic: s.italic || undefined,
    underline: s.underline ? { style: "sng" as const } : undefined,
    highlight: s.highlight ? "FFE681" : undefined,
    ...(s.highlight ? { color: "18181B" } : {}),
  };
}

type Img = { data: string; w: number; h: number } | null;

function dims(buf: Uint8Array): { w: number; h: number } | null {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf.length > 24) return { w: v.getUint32(16), h: v.getUint32(20) };
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf.length > 10) return { w: v.getUint16(6, true), h: v.getUint16(8, true) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: v.getUint16(i + 7), h: v.getUint16(i + 5) };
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
    if (label && !seen.has(label)) { seen.add(label); labels.push(label); }
  }
  if (labels.length) parts.push("Sources:\n" + labels.map((l, i) => "[" + (i + 1) + "] " + l).join("\n"));
  if (slide.image?.sourceLine) parts.push("Image: " + slide.image.sourceLine);
  return parts.filter(Boolean).join("\n\n");
}

type Box = { x: number; y: number; w: number; h: number };

export async function deckToPptx(deck: EditorDeck, opts: { fetcher?: typeof fetch } = {}): Promise<Buffer> {
  const pal = pptxPalette(deck.theme);
  const pres = new PptxGenJS();
  pres.layout = "LAYOUT_WIDE";
  pres.title = deck.title || "Homeroom deck";
  pres.author = "Homeroom";
  pres.theme = { headFontFace: pal.heading, bodyFontFace: pal.body };

  const images = await Promise.all(deck.slides.map((s) => (s.image ? loadImage(s.image.url, opts.fetcher) : Promise.resolve(null))));
  const ordered = deck.slides.map((s, i) => [s, images[i]] as const).sort((a, b) => a[0].position - b[0].position);

  for (const [slide, img] of ordered) {
    const p = pres.addSlide();
    p.background = { color: pal.background };
    const layout: SlideLayoutId = slide.image ? "image-text" : (slide.layout ?? "title-bullets");
    const title = titleOf(slide);
    const body = bodyOf(slide);

    const addTitle = (box: Box, size: number, align: "left" | "center", color = pal.ink) => {
      if (!title?.text.trim()) return;
      p.addText([{ text: title.text, options: runOptions(title.style, size, pal.heading) }], {
        ...box, color, bold: title.style?.bold ?? true, align, valign: "middle", fit: "shrink", margin: 0, fontFace: pal.heading,
      });
    };
    const addBody = (els: SlideElement[], box: Box, size: number, align: "left" | "center" = "left") => {
      if (!els.length) return;
      p.addText(
        els.map((e) => ({
          text: e.text,
          options: { ...runOptions(e.style, size, pal.body), bullet: e.kind === "bullet" ? { indent: 22 } : false, breakLine: true, paraSpaceAfter: 8 },
        })),
        { ...box, color: pal.ink, align, valign: "top", fit: "shrink", margin: 0, fontFace: pal.body },
      );
    };
    const accentBar = (x: number, y: number, w = 1.2) => p.addShape("rect", { x, y, w, h: 0.08, fill: { color: pal.accent }, line: { color: pal.accent } });

    switch (layout) {
      case "title-cover":
        addTitle({ x: PAD + 0.5, y: 1.9, w: W - 2 * PAD - 1, h: 2 }, 48, "center");
        accentBar(W / 2 - 0.6, 4.1);
        addBody(body, { x: PAD + 1.2, y: 4.45, w: W - 2 * PAD - 2.4, h: 2.2 }, 22, "center");
        break;
      case "section-divider":
        p.addShape("rect", { x: 0, y: 0, w: 0.35, h: H, fill: { color: pal.accent }, line: { color: pal.accent } });
        addTitle({ x: PAD + 0.4, y: 2.3, w: W - 2 * PAD - 0.4, h: 1.7 }, 44, "left");
        addBody(body, { x: PAD + 0.4, y: 4.2, w: W - 2 * PAD - 0.4, h: 2.4 }, 20);
        break;
      case "callout-quote": {
        addTitle({ x: PAD, y: 0.55, w: W - 2 * PAD, h: 0.8 }, 22, "center", pal.muted);
        const [lead, ...rest] = body;
        if (lead) {
          p.addText([{ text: lead.text, options: runOptions(lead.style, 36, pal.heading) }], {
            x: PAD + 0.8, y: 1.7, w: W - 2 * PAD - 1.6, h: 3.2, color: pal.accent, align: "center", valign: "middle", fit: "shrink", margin: 0, fontFace: pal.heading,
          });
        }
        addBody(rest, { x: PAD + 1.6, y: 5.2, w: W - 2 * PAD - 3.2, h: 1.6 }, 18, "center");
        break;
      }
      case "two-column": {
        addTitle({ x: PAD, y: 0.5, w: W - 2 * PAD, h: 1.1 }, 34, "left");
        accentBar(PAD, 1.7);
        const half = Math.ceil(body.length / 2);
        const colW = (W - 2 * PAD - 0.6) / 2;
        addBody(body.slice(0, half), { x: PAD, y: 2.05, w: colW, h: H - 2.05 - PAD }, 20);
        addBody(body.slice(half), { x: PAD + colW + 0.6, y: 2.05, w: colW, h: H - 2.05 - PAD }, 20);
        break;
      }
      case "image-text": {
        const textW = 5.9;
        addTitle({ x: PAD, y: 0.5, w: textW, h: 1.3 }, 32, "left");
        accentBar(PAD, 1.9);
        addBody(body, { x: PAD, y: 2.25, w: textW, h: H - 2.25 - PAD }, 19);
        const box: Box = { x: PAD + textW + 0.5, y: 0.7, w: W - 2 * PAD - textW - 0.5, h: 5.3 };
        if (img) {
          const r = Math.min(box.w / img.w, box.h / img.h);
          const w = img.w * r;
          const h = img.h * r;
          p.addImage({ data: img.data, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h, altText: slide.image?.alt || "" });
        } else {
          p.addShape("rect", { ...box, fill: { color: mix("#" + pal.background, "#" + pal.ink, 0.06) }, line: { color: pal.muted, width: 0.75 } });
          p.addText(slide.image?.alt || "Image unavailable", { ...box, color: pal.muted, fontSize: 14, align: "center", valign: "middle", fontFace: pal.body });
        }
        const line = slide.image?.sourceLine || "Source unavailable";
        p.addText(line, { x: box.x, y: box.y + box.h + 0.1, w: box.w, h: 0.6, fontSize: 10, color: pal.muted, fontFace: pal.body, valign: "top", fit: "shrink", margin: 0 });
        break;
      }
      default:
        addTitle({ x: PAD, y: 0.5, w: W - 2 * PAD, h: 1.1 }, 34, "left");
        accentBar(PAD, 1.7);
        addBody(body, { x: PAD, y: 2.05, w: W - 2 * PAD, h: H - 2.05 - PAD }, 22);
    }
    const notes = notesFor(slide);
    if (notes) p.addNotes(notes);
  }
  const out = await pres.write({ outputType: "nodebuffer" });
  return out as Buffer;
}
