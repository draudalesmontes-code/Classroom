import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { deckToPptx, notesFor, pptxFilename, pptxPalette } from "../src/lib/export/pptx";
import { themes } from "../src/lib/editor/themes";
import type { EditorDeck, EditorSlide } from "../src/lib/editor/types";

const png1x1 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function slide(position: number, layout: EditorSlide["layout"], extra: Partial<EditorSlide> = {}): EditorSlide {
  return {
    id: "s" + position, position, layout, locked: false, notes: "Say hello " + position, citations: [], animations: [],
    elements: [
      { id: "t", kind: "title", text: "Title " + layout, position: 0, style: { bold: true } },
      { id: "b0", kind: "bullet", text: "First point", position: 1, style: { italic: true, underline: true, highlight: true, fontFamily: "georgia", fontSize: 120 } },
      { id: "b1", kind: "bullet", text: "Second point", position: 2 },
    ],
    ...extra,
  };
}

const deck: EditorDeck = {
  id: "d", title: "Volcanoes for 6th Grade!", theme: "chalkboard",
  slides: [
    slide(0, "title-cover"), slide(1, "section-divider"), slide(2, "title-bullets"), slide(3, "two-column"),
    slide(4, "callout-quote", {
      citations: [{ target: "title", targetIndex: 0, chunkId: "c", claim: "x", labelTitle: "USGS Volcanoes", kind: "link", url: "https://usgs.gov/v", filename: null, pageNumber: null, chunkIndex: 0 }],
    }),
    slide(5, "image-text", { image: { url: png1x1, alt: "Dot", description: "", sourceKind: "wikimedia", sourceLine: "Photo: Jane Doe, CC BY 4.0, Wikimedia Commons", license: "CC BY", creator: "Jane", landingUrl: null } }),
    slide(6, "image-text", { image: { url: "https://example.invalid/missing.png", alt: "Missing", description: "", sourceKind: "openverse", sourceLine: "Photo: Nobody, CC0", license: null, creator: null, landingUrl: null } }),
  ],
};

test("deck exports to a valid widescreen pptx with theme, layouts, formatting, images and notes", async () => {
  const failing = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
  const buf = await deckToPptx(deck, { fetcher: failing });
  assert.equal(buf.subarray(0, 4).toString("binary"), "PK\x03\x04");
  const zip = await JSZip.loadAsync(buf);
  const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
  assert.equal(slides.length, 7);
  const pres = await zip.file("ppt/presentation.xml")!.async("string");
  assert.match(pres, /sldSz cx="12192000" cy="6858000"/);
  const xml = await Promise.all(slides.sort((a, b) => parseInt(a.match(/\d+/)![0]) - parseInt(b.match(/\d+/)![0])).map((f) => zip.file(f)!.async("string")));
  const all = xml.join("");
  assert.ok(all.includes(themes.chalkboard.background.slice(1)));
  assert.ok(all.includes(themes.chalkboard.accent.slice(1)));
  assert.ok(all.includes(themes.chalkboard.ink.slice(1)));
  assert.ok(all.includes('typeface="Georgia"'));
  assert.match(all, /i="1"/);
  assert.match(all, /u="sng"/);
  assert.match(all, /<a:highlight><a:srgbClr val="FFE681"/);
  for (const x of xml) assert.ok(x.includes("Title "));
  assert.ok(xml[5].includes("<p:pic>"));
  assert.ok(xml[5].includes("Jane Doe, CC BY 4.0"));
  assert.ok(!xml[6].includes("<p:pic>"));
  assert.ok(xml[6].includes("Photo: Nobody, CC0"));
  const notes = await Promise.all(Object.keys(zip.files).filter((f) => /notesSlide\d+\.xml$/.test(f)).map((f) => zip.file(f)!.async("string")));
  const n = notes.join("");
  assert.ok(n.includes("Say hello 4"));
  assert.ok(n.includes("USGS Volcanoes — https://usgs.gov/v"));
});

test("every theme maps to a palette", () => {
  for (const id of Object.keys(themes) as (keyof typeof themes)[]) {
    const p = pptxPalette(id);
    assert.equal(p.background, themes[id].background.slice(1).toUpperCase());
    assert.match(p.muted, /^[0-9A-F]{6}$/);
    assert.ok(p.heading && p.body && !p.heading.includes(","));
  }
});

test("safe filenames and notes", () => {
  assert.equal(pptxFilename("Volcanoes for 6th Grade!"), "volcanoes-for-6th-grade.pptx");
  assert.equal(pptxFilename('../../"evil"\r\nname'), "evil-name.pptx");
  assert.equal(pptxFilename("Ciencias: ¿Qué es la fotosíntesis?"), "ciencias-que-es-la-fotosintesis.pptx");
  assert.equal(pptxFilename("   "), "homeroom-deck.pptx");
  assert.match(notesFor(deck.slides[4]), /Sources:\n\[1\] USGS Volcanoes/);
});
