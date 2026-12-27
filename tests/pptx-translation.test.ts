import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { deckToPptx, pptxPalette, sanitizeSlidesFont } from "../src/lib/export/pptx";
import { fonts, layouts, themes, type DeckThemeId, type SlideLayoutId } from "../src/lib/editor/themes";
import { textStyle } from "../src/lib/editor/themes";
import type { EditorDeck, EditorSlide } from "../src/lib/editor/types";

const PNG_1X1 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const W_EMU = 12192000; // 13.333 in
const H_EMU = 6858000;  // 7.5 in
const EMU_TOLERANCE = 5000;

function makeSlide(
  id: string,
  position: number,
  layout: SlideLayoutId,
  overrides: Partial<EditorSlide> = {},
): EditorSlide {
  return {
    id,
    position,
    layout,
    locked: false,
    notes: "Teacher speaker notes for " + layout,
    citations: [
      {
        chunkId: "c1",
        target: "bullet",
        targetIndex: 0,
        claim: "Supported fact",
        labelTitle: "NASA Earth Observatory",
        url: "https://earthobservatory.nasa.gov",
        filename: null,
        pageNumber: null,
        excerpt: "Earth orbits the Sun.",
      },
    ],
    animations: [],
    elements: [
      { id: id + "-t", kind: "title", text: "Title for " + layout, position: 0 },
      { id: id + "-b0", kind: "bullet", text: "First key point for " + layout, position: 1 },
      { id: id + "-b1", kind: "bullet", text: "Second key point for " + layout, position: 2 },
      { id: id + "-b2", kind: "bullet", text: "Third key point for " + layout, position: 3 },
    ],
    ...overrides,
  };
}

function assertValidOoxmlSlide(xml: string, context: string) {
  assert.ok(xml.length > 500, `${context}: slide XML unexpectedly short`);
  assert.ok(!xml.includes("NaN"), `${context}: slide XML contains NaN`);
  assert.ok(!xml.includes("undefined"), `${context}: slide XML contains undefined`);
  // Every srgbClr val must be strict 6-digit hex with NO '#'
  for (const m of xml.matchAll(/<a:srgbClr val="([^"]+)"/g)) {
    assert.match(m[1], /^[0-9A-Fa-f]{6}$/, `${context}: invalid srgbClr val="${m[1]}"`);
  }
  // Every shape/picture/text box xfrm off+ext must stay within widescreen 16:9 bounds
  for (const m of xml.matchAll(/<p:spPr><a:xfrm[^>]*><a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(-?\d+)" cy="(-?\d+)"\/>/g)) {
    const x = Number(m[1]);
    const y = Number(m[2]);
    const cx = Number(m[3]);
    const cy = Number(m[4]);
    assert.ok(x >= -EMU_TOLERANCE, `${context}: x out of bounds (${x})`);
    assert.ok(y >= -EMU_TOLERANCE, `${context}: y out of bounds (${y})`);
    assert.ok(cx >= 0 && cy >= 0 && (cx > 0 || cy > 0), `${context}: non-positive dimensions (${cx}x${cy})`);
    assert.ok(x + cx <= W_EMU + EMU_TOLERANCE, `${context}: right edge out of bounds (${x + cx} > ${W_EMU})`);
    assert.ok(y + cy <= H_EMU + EMU_TOLERANCE, `${context}: bottom edge out of bounds (${y + cy} > ${H_EMU})`);
  }
}

test("all 26 design templates export valid OOXML with background, chrome shapes, accent, and safe fonts", async () => {
  const themeIds = Object.keys(themes) as DeckThemeId[];
  assert.equal(themeIds.length, 26);

  for (const themeId of themeIds) {
    const pal = pptxPalette(themeId);
    assert.ok(!pal.heading.includes(",") && !/system-ui|ui-monospace/i.test(pal.heading), themeId + " heading font");
    assert.ok(!pal.body.includes(",") && !/system-ui|ui-monospace/i.test(pal.body), themeId + " body font");

    const deck: EditorDeck = {
      id: "deck-" + themeId,
      title: "Template Test: " + themes[themeId].name,
      theme: themeId,
      slides: [
        makeSlide("s1", 0, "title-cover"),
        makeSlide("s2", 1, "title-bullets"),
      ],
    };

    const buf = await deckToPptx(deck);
    const zip = await JSZip.loadAsync(buf);
    const presXml = await zip.file("ppt/presentation.xml")!.async("string");
    assert.match(presXml, /sldSz cx="12192000" cy="6858000"/, themeId + " widescreen 16:9");

    const slide1 = await zip.file("ppt/slides/slide1.xml")!.async("string");
    const slide2 = await zip.file("ppt/slides/slide2.xml")!.async("string");
    assertValidOoxmlSlide(slide1, themeId + " slide1");
    assertValidOoxmlSlide(slide2, themeId + " slide2");

    // Background color, accent color, and template chrome shapes present
    assert.ok(slide2.includes(`val="${pal.background}"`), `${themeId}: missing background ${pal.background}`);
    assert.ok(slide2.includes(`val="${pal.accent}"`), `${themeId}: missing accent ${pal.accent}`);
    assert.ok((slide2.match(/<p:sp>/g) ?? []).length >= 3, `${themeId}: expected chrome + content shapes`);
    assert.ok(slide2.includes(`typeface="${pal.heading}"`), `${themeId}: missing heading font ${pal.heading}`);
    assert.ok(slide2.includes(`typeface="${pal.body}"`), `${themeId}: missing body font ${pal.body}`);
  }
});

test("all 10 slide layouts export valid OOXML with shapes, lists, images, and bounds", async () => {
  const layoutIds = Object.keys(layouts) as SlideLayoutId[];
  assert.equal(layoutIds.length, 10);

  const deck: EditorDeck = {
    id: "all-layouts",
    title: "All 10 Layouts",
    theme: "science-lab",
    slides: layoutIds.map((layout, idx) =>
      makeSlide("l-" + idx, idx, layout, {
        ...(layout === "image-text" || layout === "image-left"
          ? {
              image: {
                url: PNG_1X1,
                alt: "Sample classroom diagram for " + layout,
                description: "Diagram",
                sourceKind: "upload",
                sourceLine: "Uploaded by teacher (" + layout + ")",
                license: null,
                creator: null,
                landingUrl: null,
              },
            }
          : {}),
      }),
    ),
  };

  const buf = await deckToPptx(deck);
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => parseInt(a.match(/\d+/)![0]) - parseInt(b.match(/\d+/)![0]));
  assert.equal(slideFiles.length, 10);

  for (let i = 0; i < layoutIds.length; i++) {
    const layout = layoutIds[i];
    const xml = await zip.file(slideFiles[i])!.async("string");
    assertValidOoxmlSlide(xml, "layout:" + layout);
    assert.ok(xml.includes("Title for " + layout), `${layout}: missing title`);

    if (layout === "title-bullets") {
      assert.ok(xml.includes("<a:buChar"), "title-bullets: expected native OOXML bullet list");
    }
    if (layout === "steps") {
      assert.ok(xml.includes("<a:buAutoNum"), "steps: expected native OOXML numbered list");
    }
    if (layout === "image-text" || layout === "image-left") {
      assert.ok(xml.includes("<p:pic>"), `${layout}: expected embedded image`);
      assert.ok(xml.includes("Uploaded by teacher (" + layout + ")"), `${layout}: expected mandatory source line`);
    }
  }
});

test("all text formatting, alignment, callout boxes, custom fonts, and speaker notes translate to OOXML", async () => {
  const deck: EditorDeck = {
    id: "formatting-test",
    title: "Formatting & Elements",
    theme: "terracotta",
    slides: [
      {
        id: "fmt-1",
        position: 0,
        layout: "title-bullets",
        locked: false,
        notes: "Remind students to check the diagram.",
        citations: [
          {
            chunkId: "c1",
            target: "bullet",
            targetIndex: 0,
            claim: "Water boils at 100C",
            labelTitle: "Lab Handbook",
            url: null,
            filename: "lab-handbook.pdf",
            pageNumber: 12,
            excerpt: "Water boils at 100C at sea level.",
          },
        ],
        animations: [],
        elements: [
          {
            id: "t1",
            kind: "title",
            text: "States of Matter",
            position: 0,
            style: { fontFamily: "georgia", fontSize: 120, bold: true, align: "center" },
          },
          {
            id: "b1",
            kind: "bullet",
            text: "Formatted bullet with italic, underline, highlight",
            position: 1,
            style: { fontFamily: "mono", fontSize: 110, italic: true, underline: true, highlight: true, align: "right" },
          },
          {
            id: "c1",
            kind: "body",
            text: "Key takeaway: Heating increases particle kinetic energy.",
            position: 2,
            style: { callout: true, bold: true },
          },
        ],
      },
    ],
  };

  const buf = await deckToPptx(deck);
  const zip = await JSZip.loadAsync(buf);
  const slideXml = await zip.file("ppt/slides/slide1.xml")!.async("string");
  assertValidOoxmlSlide(slideXml, "formatting-slide");

  // Formatting checks
  assert.ok(slideXml.includes('typeface="Georgia"'), "custom Georgia font");
  assert.ok(slideXml.includes('typeface="Courier New"'), "custom Courier New font");
  assert.match(slideXml, /b="1"/, "bold");
  assert.match(slideXml, /i="1"/, "italic");
  assert.match(slideXml, /u="sng"/, "underline");
  assert.match(slideXml, /<a:highlight><a:srgbClr val="FFE681"/, "highlight");
  assert.match(slideXml, /algn="ctr"/, "center alignment");
  assert.match(slideXml, /algn="r"/, "right alignment");

  // Callout box shape + text
  const pal = pptxPalette("terracotta");
  assert.ok(slideXml.includes(`val="${pal.accentSoft}"`), "callout box accentSoft fill");
  assert.ok(slideXml.includes("Key takeaway: Heating increases particle kinetic energy."), "callout text");

  // Notes + citation
  const notesXml = await zip.file("ppt/notesSlides/notesSlide1.xml")!.async("string");
  assert.ok(notesXml.includes("Remind students to check the diagram."), "speaker notes");
  assert.ok(notesXml.includes("Lab Handbook — lab-handbook.pdf, p. 12"), "citation in notes");

  // Every font option maps to a safe PPTX/Google Slides face
  for (const [id, [, , face]] of Object.entries(fonts)) {
    assert.ok(face && !face.includes(",") && !/system-ui|ui-monospace/i.test(face), `font ${id} safe face`);
  }
});

test("all 15 fonts export with exact PowerPoint / Google Slides typeface names in OOXML", async () => {
  const fontIds = Object.keys(fonts) as (keyof typeof fonts)[];
  assert.equal(fontIds.length, 15);

  const deck: EditorDeck = {
    id: "deck-all-fonts",
    title: "All 15 Fonts",
    theme: "coral",
    slides: fontIds.map((fontId, idx) => ({
      id: "font-slide-" + idx,
      position: idx,
      layout: "title-bullets",
      locked: false,
      notes: "",
      citations: [],
      animations: [],
      elements: [
        { id: "t-" + idx, kind: "title", text: "Font: " + fonts[fontId][1], position: 0, style: { fontFamily: fontId } },
        { id: "b-" + idx, kind: "bullet", text: "Sample bullet in " + fonts[fontId][1], position: 1, style: { fontFamily: fontId } },
      ],
    })),
  };

  const buf = await deckToPptx(deck);
  const zip = await JSZip.loadAsync(buf);
  for (let i = 0; i < fontIds.length; i += 1) {
    const fontId = fontIds[i]!;
    const expectedFace = fonts[fontId][2];
    const xml = await zip.file(`ppt/slides/slide${i + 1}.xml`)!.async("string");
    assertValidOoxmlSlide(xml, "font-" + fontId);
    assert.ok(xml.includes(`typeface="${expectedFace}"`), `slide ${i + 1} should include typeface="${expectedFace}"`);
  }
});

test("Google Slides toolbar styles (exact pt fontSize, strikethrough, text color, highlight color, bullet & numbered lists) export 1:1 to OOXML", async () => {
  const deck: EditorDeck = {
    id: "deck-gslides-styles",
    title: "Google Slides Toolbar Export",
    theme: "garden",
    slides: [
      {
        id: "gs-1",
        position: 0,
        layout: "title-bullets",
        locked: false,
        notes: "",
        citations: [],
        animations: [],
        elements: [
          {
            id: "t1",
            kind: "title",
            text: "Exact 44pt Title",
            position: 0,
            style: { fontSize: 44, color: "#1D4ED8", bold: true, align: "center" },
          },
          {
            id: "b0",
            kind: "bullet",
            text: "28pt struck & crimson bullet",
            position: 1,
            style: { fontSize: 28, strikethrough: true, color: "#B91C1C", listType: "bullet" },
          },
          {
            id: "b1",
            kind: "body",
            text: "Numbered mint highlight item",
            position: 2,
            style: { fontSize: 20, highlight: true, highlightColor: "#BBF7D0", listType: "number" },
          },
          {
            id: "b2",
            kind: "bullet",
            text: "Plain paragraph with list removed",
            position: 3,
            style: { fontSize: 16, listType: "none" },
          },
        ],
      },
    ],
  };

  // Verify web textStyle matches
  const titleCss = textStyle(deck.slides[0]!.elements[0]!.style);
  assert.equal(titleCss.fontSize, (44 / 9.6).toFixed(3) + "cqw");
  assert.equal(titleCss.color, "#1D4ED8");

  const strikeCss = textStyle(deck.slides[0]!.elements[1]!.style);
  assert.equal(strikeCss.textDecoration, "line-through");
  assert.equal(strikeCss.color, "#B91C1C");

  const hlCss = textStyle(deck.slides[0]!.elements[2]!.style);
  assert.equal(hlCss.background, "#BBF7D0");

  // Verify PPTX OOXML
  const buf = await deckToPptx(deck);
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
  assertValidOoxmlSlide(xml, "gslides-styles");

  assert.ok(xml.includes('sz="4400"'), "exact 44pt font size in OOXML");
  assert.ok(xml.includes('sz="2800"'), "exact 28pt font size in OOXML");
  assert.ok(xml.includes('sz="2000"'), "exact 20pt font size in OOXML");
  assert.ok(xml.includes('sz="1600"'), "exact 16pt font size in OOXML");
  assert.ok(xml.includes('strike="sngStrike"'), "strikethrough in OOXML");
  assert.ok(xml.includes('val="1D4ED8"'), "custom navy title color in OOXML");
  assert.ok(xml.includes('val="B91C1C"'), "custom crimson text color in OOXML");
  assert.ok(xml.includes("<a:highlight>") && xml.includes('val="BBF7D0"'), "custom mint highlight color in OOXML");
  assert.ok(xml.includes("<a:buChar"), "bulleted list (<a:buChar) in OOXML");
  assert.ok(xml.includes("<a:buAutoNum"), "numbered list (<a:buAutoNum) in OOXML");
});

test("8 new creative templates export ellipse and line chrome shapes, Google Slides-safe fonts, margins, images, notes, and citations", async () => {
  // Verify font sanitization strips CSS vars and generic fallbacks
  assert.equal(sanitizeSlidesFont('var(--font-roboto-mono), "Roboto Mono", monospace'), "Roboto Mono");
  assert.equal(sanitizeSlidesFont("ui-sans-serif, system-ui, sans-serif"), "Arial");
  assert.equal(sanitizeSlidesFont("Playfair Display"), "Playfair Display");

  const creativeWithEllipse: DeckThemeId[] = [
    "lab-notebook",
    "museum-plaque",
    "botanical",
    "comic-strip",
    "index-card",
    "travel-poster",
  ];
  const creativeWithLine: DeckThemeId[] = [
    "lab-notebook",
    "broadsheet",
    "museum-plaque",
    "blueprint",
    "botanical",
    "comic-strip",
    "index-card",
    "travel-poster",
  ];

  // Minimal valid 1x1 PNG for image + source line test
  const png1x1 = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const mockFetcher: typeof fetch = async () =>
    new Response(png1x1, { status: 200, headers: { "content-type": "image/png" } });

  for (const themeId of creativeWithLine) {
    const deck: EditorDeck = {
      title: "Creative Template " + themeId,
      theme: themeId,
      slides: [
        {
          id: "s1",
          position: 1,
          layout: "image-text",
          locked: false,
          animations: [],
          notes: "Teacher talking point for " + themeId,
          citations: [
            {
              chunkId: "c1",
              target: "bullet",
              targetIndex: 0,
              claim: "Photosynthesis converts light energy into chemical energy.",
              labelTitle: "OpenStax Biology",
              url: "https://openstax.org/books/biology",
              filename: null,
              pageNumber: null,
              excerpt: "Photosynthesis converts light energy into chemical energy.",
            },
          ],
          image: {
            url: "https://example.org/diagram.png",
            alt: "Diagram",
            sourceLine: "Photo: OpenStax CC BY 4.0",
          },
          elements: [
            { id: "t1", kind: "title", text: "Template " + themeId, position: 0 },
            { id: "b1", kind: "bullet", text: "First cited point [1]", position: 1 },
            { id: "b2", kind: "bullet", text: "Second clear point", position: 2 },
          ],
        },
      ],
    };

    const buf = await deckToPptx(deck, { fetcher: mockFetcher });
    const zip = await JSZip.loadAsync(buf);
    const slideXml = await zip.file("ppt/slides/slide1.xml")!.async("string");
    assertValidOoxmlSlide(slideXml, "creative-" + themeId);

    // Line shapes must appear as native OOXML line presets
    assert.ok(slideXml.includes('prst="line"'), themeId + " exports native OOXML line chrome");
    if (creativeWithEllipse.includes(themeId)) {
      assert.ok(slideXml.includes('prst="ellipse"'), themeId + " exports native OOXML ellipse chrome");
    }

    // No generic CSS fallback families leaking into OOXML
    assert.ok(!slideXml.includes("system-ui"), themeId + " must not emit system-ui");
    assert.ok(!slideXml.includes("ui-sans-serif"), themeId + " must not emit ui-sans-serif");

    // Safe text-box breathing room / line spacing present for Google Slides import
    assert.ok(slideXml.includes("<a:lnSpc>"), themeId + " includes line spacing for Google Slides");

    // Image + source line + speaker notes + citations present
    assert.ok(slideXml.includes("Photo: OpenStax CC BY 4.0"), themeId + " includes image source line");
    const notesFile = zip.file("ppt/notesSlides/notesSlide1.xml");
    assert.ok(notesFile, themeId + " includes speaker notes slide");
    const notesXml = await notesFile!.async("string");
    assert.ok(notesXml.includes("Teacher talking point for " + themeId), themeId + " preserves speaker notes");
    assert.ok(notesXml.includes("OpenStax Biology"), themeId + " preserves citation in speaker notes");
  }
});
