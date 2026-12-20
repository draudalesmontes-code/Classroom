import { readFileSync } from "node:fs";
import { join } from "node:path";
import { textElements, type EditorDeck, type EditorSlide, type SlideElement } from "../editor/types";
import { textStyle, themeStyle } from "../editor/themes";

const layoutCss = readFileSync(join(process.cwd(), "src/lib/editor/layouts.css"), "utf8");

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function css(properties: object) {
  return escapeHtml(Object.entries(properties).filter(([, value]) => value != null)
    .map(([key, value]) => key.replace(/[A-Z]/g, c => "-" + c.toLowerCase()) + ":" + value).join(";"));
}

function box(element: SlideElement) {
  return `<div class="element ${escapeHtml(element.kind)}"><span style="${css(textStyle(element.style))}">${escapeHtml(element.text)}</span></div>`;
}

export function deckDocument(input: {
  planTitle: string;
  dayIndex: number;
  dayCount: number;
  deckTitle: string;
  theme?: EditorDeck["theme"];
  slides: (EditorSlide | { title: string; bullets: string[] })[];
}): string {
  const slides = input.slides.map(slide => {
    const elements = "elements" in slide ? slide.elements : textElements(slide.title, slide.bullets);
    const layout = "layout" in slide && slide.layout || "title-bullets";
    const image = "image" in slide && slide.image;
    const body = elements.filter(e => e.kind === "body" || e.kind === "bullet");
    const size = Math.min(2.85, Math.sqrt((image ? 2100 : 4300) / Math.max(1, body.reduce((n,e) => n + e.text.length, 0))));
    const media = image || layout === "image-text";
    return `<section class="slide-size"><div class="sheet" data-layout="${escapeHtml(layout)}" style="${css(themeStyle(input.theme))}">
      ${elements.filter(e => e.kind === "title").map(box).join("")}
      <div class="columns${media ? " illustrated" : ""}">
        <div class="lines" style="font-size:${size}cqw">${body.map(box).join("")}</div>
        ${image ? `<div class="image"><img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt)}"><small>${escapeHtml(image.sourceLine)}</small></div>` : media ? '<div class="media-slot"></div>' : ""}
      </div>
    </div></section>`;
  }).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https://upload.wikimedia.org https://commons.wikimedia.org">
  <title>${escapeHtml(input.deckTitle)}</title><style>
    @page { size: 13.333in 7.5in; margin: 0; }
    body { margin: 0; }
    .slide-size { width: 13.333in; container-type: inline-size; break-after: page; }
    .sheet { height: 7.5in; box-sizing: border-box; padding: 4.2cqw 5cqw; line-height: 1.28; overflow-wrap: anywhere; overflow: hidden; }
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
