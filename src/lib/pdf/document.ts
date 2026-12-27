import { readFileSync } from "node:fs";
import { join } from "node:path";
import { textElements, type EditorDeck, type EditorSlide, type SlideElement } from "../editor/types";
import {
  chromeShapes,
  resolveLayout,
  resolveTheme,
  SLIDE_H,
  SLIDE_W,
  textStyle,
  themeStyle,
} from "../editor/themes";

const layoutCss = readFileSync(join(process.cwd(), "src/lib/editor/layouts.css"), "utf8");

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function css(properties: object) {
  return escapeHtml(
    Object.entries(properties)
      .filter(([, value]) => value != null)
      .map(([key, value]) => (key.startsWith("--") ? key : key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())) + ":" + value)
      .join(";"),
  );
}

function box(element: SlideElement, listIndex?: number) {
  const cls = "element " + escapeHtml(element.kind) + (element.style?.callout ? " callout" : "");
  const listAttr = element.style?.listType ? ` data-list="${escapeHtml(element.style.listType)}"` : "";
  const idxAttr = listIndex != null ? ` data-list-index="${listIndex}"` : "";
  return `<div class="${cls}"${listAttr}${idxAttr}><span style="${css(textStyle(element.style))}">${escapeHtml(element.text)}</span></div>`;
}

export function deckDocument(input: {
  planTitle: string;
  dayIndex: number;
  dayCount: number;
  deckTitle: string;
  theme?: EditorDeck["theme"];
  slides: (EditorSlide | { title: string; bullets: string[] })[];
}): string {
  const resolvedTheme = resolveTheme(input.theme);
  const slides = input.slides
    .map((slide) => {
      const elements = "elements" in slide ? slide.elements : textElements(slide.title, slide.bullets);
      const image = "image" in slide ? slide.image : undefined;
      const layout = resolveLayout({
        layout: "layout" in slide ? slide.layout : undefined,
        image,
      });
      const shapesSvg = chromeShapes(resolvedTheme, layout)
        .map((s) => {
          const sw = (((s.linePt ?? 1) / 72) * 1.15).toFixed(4);
          const dash = s.dash === "dash" ? ' stroke-dasharray="0.14 0.08"' : s.dash === "dot" ? ' stroke-dasharray="0.03 0.06"' : "";
          const op = s.opacity != null ? ` opacity="${s.opacity}"` : "";
          if (s.shape === "line") {
            return `<line x1="${s.x}" y1="${s.y}" x2="${s.x + s.w}" y2="${s.y + s.h}" stroke="${escapeHtml(s.line)}" stroke-width="${sw}"${dash}${op} />`;
          }
          if (s.shape === "ellipse") {
            const stroke = s.line ? ` stroke="${escapeHtml(s.line)}" stroke-width="${sw}"` : "";
            return `<ellipse cx="${s.x + s.w / 2}" cy="${s.y + s.h / 2}" rx="${s.w / 2}" ry="${s.h / 2}" fill="${escapeHtml(s.fill ?? "none")}"${stroke}${dash}${op} />`;
          }
          const r = s.shape === "roundRect" ? ` rx="${s.radius ?? 0.14}" ry="${s.radius ?? 0.14}"` : "";
          const stroke = s.line ? ` stroke="${escapeHtml(s.line)}" stroke-width="${sw}"` : "";
          return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}"${r} fill="${escapeHtml(s.fill ?? "none")}"${stroke}${dash}${op} />`;
        })
        .join("");
      const shapes = `<svg class="chrome-svg" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}" preserveAspectRatio="none">${shapesSvg}</svg>`;
      const body = elements.filter((e) => e.kind === "body" || e.kind === "bullet");
      const media = !!image || layout === "image-text" || layout === "image-left";
      const size = Math.min(
        2.85,
        Math.sqrt((media ? 2100 : 4300) / Math.max(1, body.reduce((n, e) => n + e.text.length, 0))),
      );
      return `<section class="slide-size"><div class="sheet" data-layout="${escapeHtml(layout)}" data-chrome="${escapeHtml(resolvedTheme.chrome)}" style="${css(themeStyle(input.theme))}">
      <div class="chrome-layer">${shapes}</div>
      ${elements.filter((e) => e.kind === "title").map((e) => box(e)).join("")}
      <div class="columns${media ? " illustrated" : ""}">
        <div class="lines" style="font-size:${size}cqw">${(() => {
          let num = 0;
          return body
            .map((e) => {
              if (e.style?.listType === "number" && !e.style?.callout) {
                num += 1;
                return box(e, num);
              }
              num = 0;
              return box(e);
            })
            .join("");
        })()}</div>
        ${image ? `<div class="image"><img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt)}"><small>${escapeHtml(image.sourceLine)}</small></div>` : media ? '<div class="media-slot"></div>' : ""}
      </div>
    </div></section>`;
    })
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https://upload.wikimedia.org https://commons.wikimedia.org">
  <title>${escapeHtml(input.deckTitle)}</title><style>
    @page { size: 13.333in 7.5in; margin: 0; }
    body { margin: 0; }
    .slide-size { width: 13.333in; container-type: inline-size; break-after: page; }
    .sheet { position: relative; height: 7.5in; box-sizing: border-box; padding: 4.2cqw 5cqw; line-height: 1.28; overflow-wrap: anywhere; overflow: hidden; }
    .title { font-size: 4.4cqw; line-height: 1.1; font-weight: 900; margin-bottom: 2.4cqw; }
    .columns,.lines { display: grid; gap: 1.7cqw; align-items: start; }
    .illustrated { grid-template-columns: 1.1fr 1fr; gap: 3.4cqw; }
    .element { white-space: pre-wrap; position: relative; min-width: 0; }
    .bullet { margin-left: 3cqw; }
    .bullet:before { content: ""; position: absolute; left: -3cqw; top: .42em; width: 1.5cqw; height: 1.5cqw; border-radius: 50%; }
    .image img { width: 100%; height: 28cqw; object-fit: contain; }
    .image small { display: block; font-size: 1.55cqw; text-align: center; }
    ${layoutCss}
  </style></head><body class="editor">${slides}</body></html>`;
}
