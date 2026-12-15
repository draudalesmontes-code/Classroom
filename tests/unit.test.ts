import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { zodTextFormat } from "openai/helpers/zod";
import { SampleLessonProvider } from "../src/lib/ai/sample";
import { estimateCost } from "../src/lib/ai/pricing";
import { repairDeck, repairOutline } from "../src/lib/ai/repair";
import { deckSchema, outlineSchema } from "../src/lib/ai/schemas";
import { chunkPlainText } from "../src/lib/sources/chunk";
import { extractHtml } from "../src/lib/sources/html";
import { extractPdf } from "../src/lib/sources/pdf";
import { assertPublicHttpsUrl, isPrivateAddress } from "../src/lib/sources/safe-url";
import { composeSpeakerNotes, httpsHref } from "../src/lib/notes";
import type { SourceChunkInput } from "../src/lib/ai/types";

const article = `
The water cycle moves water from oceans to clouds and back to the land through rain.
Evaporation lifts water into the air, where it cools and becomes clouds.
Precipitation returns that water as rain or snow that soaks into the ground.
Rivers carry some of the water back toward the ocean, and the path begins again.
Students can trace a drop from the sea, into a cloud, and down a river valley.
Groundwater stays underground for a long time before it seeps into a spring.
`;

test("blocks private and non-https destinations", async () => {
  assert.equal(isPrivateAddress("127.0.0.1"), true);
  assert.equal(isPrivateAddress("10.1.2.3"), true);
  assert.equal(isPrivateAddress("169.254.169.254"), true);
  assert.equal(isPrivateAddress("8.8.8.8"), false);
  assert.equal(isPrivateAddress("::ffff:127.0.0.1"), true);
  const resolve = async () => [{ address: "93.184.216.34" }];
  const local = async () => [{ address: "10.0.0.8" }];
  await assert.rejects(() => assertPublicHttpsUrl("http://example.com/a", resolve));
  await assert.rejects(() => assertPublicHttpsUrl("https://user:pass@example.com/a", resolve));
  await assert.rejects(() => assertPublicHttpsUrl("https://127.0.0.1/secret", resolve));
  await assert.rejects(() => assertPublicHttpsUrl("https://localhost/admin", resolve));
  await assert.rejects(() => assertPublicHttpsUrl("https://metadata.google.internal/computeMetadata/v1/", resolve));
  await assert.rejects(() => assertPublicHttpsUrl("https://example.com:8443/a", resolve));
  await assert.rejects(() => assertPublicHttpsUrl("https://internal.example/a", local));
  const ok = await assertPublicHttpsUrl("https://example.com/water", resolve);
  assert.equal(ok, "https://example.com/water");
  assert.equal(httpsHref("javascript:alert(1)"), null);
  assert.equal(httpsHref("http://example.com"), null);
  assert.equal(httpsHref("https://example.com/a"), "https://example.com/a");
});

test("chunks keep page numbers", () => {
  const text = Array.from({ length: 40 }, (_, index) => `Paragraph ${index} explains a distinct classroom idea about rivers and clouds in enough detail to stand alone as its own source sentence.`).join("\n\n");
  const chunks = chunkPlainText(text, 3);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.pageNumber === 3 && chunk.text.length > 40));
});

test("html extraction keeps the article and drops the nav", () => {
  const html = `<html><head><title>Water</title><style>.mw-parser-output .cite { color: red; }</style></head><body><nav><p>Skip to navigation and other chrome that should stay out of the lesson source text entirely.</p></nav><article><h1>The water cycle</h1><style>.mw-parser-output .cs1-ws-icon a{background-image:url("data:image/svg")}</style><p>${article}</p><ol class="references"><li>Archived from the original on 2011-12-26. Retrieved 2012-01-01.</li></ol></article></body></html>`;
  const extracted = extractHtml(html, "https://example.com/water");
  assert.match(extracted.title, /water cycle|Water/i);
  assert.match(extracted.text, /Evaporation lifts water/);
  assert.equal(extracted.text.includes("Skip to navigation"), false);
  assert.equal(extracted.text.includes("mw-parser-output"), false);
  assert.equal(/archived from the original/i.test(extracted.text), false);
});

test("pdf text extraction keeps the page", async () => {
  const pages = await extractPdf(tinyPdf("Photosynthesis uses sunlight to build sugars."));
  const combined = pages.pages.map((page) => page.text).join(" ");
  assert.match(combined, /Photosynthesis uses sunlight/);
  assert.equal(pages.pages[0]?.pageNumber, 1);
});

test("sample planner builds three cited decks", async () => {
  const chunks = chunkPlainText(article.repeat(6), null).map((chunk, index) => ({
    id: `11111111-1111-4111-8111-11111111111${index}`,
    text: chunk.text,
    pageNumber: null,
    chunkIndex: index,
    sourceTitle: "Water cycle",
    sourceKind: "url" as const,
    url: "https://simple.wikipedia.org/wiki/Water_cycle",
    filename: null,
  }));
  assert.ok(chunks.length >= 2);
  const provider = new SampleLessonProvider();
  const outline = await provider.generateOutline({ dayCount: 3, titleHint: "Water cycle", chunks });
  assert.equal(outline.days.length, 3);
  assert.ok(outline.days.every((day) => day.points.length >= 1 && day.points.every((point) => point.chunkIds.length > 0)));
  for (const day of outline.days) {
    const deck = await provider.generateDeck({
      planTitle: outline.title,
      dayIndex: outline.days.indexOf(day) + 1,
      dayCount: 3,
      dayTitle: day.title,
      objectives: day.objectives,
      points: day.points.map((point) => point.text),
      otherDayTitles: [],
      chunks,
    });
    assertCited(deck.slides, chunks);
  }
  const notes = composeSpeakerNotes("Say this plainly.", [
    `Evaporation — Water cycle (https://simple.wikipedia.org/wiki/Water_cycle), chunk 1`,
  ]);
  assert.match(notes, /Sources:/);
  assert.match(notes, /simple\.wikipedia\.org/);
});

test("repair drops unsupported bullets and still reaches eight cited slides", () => {
  const chunks = [{ id: "c-real", text: article.repeat(4) }];
  const repaired = repairDeck(
    {
      title: "Day",
      slides: [
        {
          title: "Made up",
          bullets: ["This sentence invents a factory on Mars that the source never mentions at all."],
          notes: "Ignore.",
          citations: [],
        },
      ],
    },
    chunks,
  );
  assertCited(repaired.slides, chunks.map((chunk) => ({ ...chunk, sourceTitle: "S", sourceKind: "text" as const, url: null, filename: "s.txt", pageNumber: null, chunkIndex: 0 })));
  const messy = repairOutline({ title: "", days: [] }, 3, chunks);
  assert.equal(messy.days.length, 3);
  assert.ok(messy.days.every((day) => day.points.every((point) => point.chunkIds.includes("c-real"))));
});

test("cost estimate uses terra rates and cached input", () => {
  const cost = estimateCost({
    model: "gpt-6.1-terra",
    inputTokens: 100_000,
    outputTokens: 100_000,
    cachedInputTokens: 25_000,
    cacheWriteTokens: 0,
  });
  assert.equal(cost, (75_000 * 1 + 25_000 * 0.05 + 100_000 * 5) / 1_000_000);
  const long = estimateCost({
    model: "gpt-6.1-terra",
    inputTokens: 300_000,
    outputTokens: 10_000,
    cachedInputTokens: 0,
    cacheWriteTokens: 0,
  });
  assert.equal(long, (300_000 * 1 * 2 + 10_000 * 5 * 1.5) / 1_000_000);
});

test("structured output schemas build", () => {
  const outline = zodTextFormat(outlineSchema, "lesson_outline");
  const deck = zodTextFormat(deckSchema, "lesson_deck");
  assert.equal(outline.type, "json_schema");
  assert.equal(deck.type, "json_schema");
  assert.equal(outline.strict, true);
});

test("database migration applies", async () => {
  const db = new PGlite();
  const migration = await readFile(new URL("../migrations/001_init.sql", import.meta.url), "utf8");
  await db.exec(migration);
  const plans = await db.query<{ id: string }>(
    "insert into plans (id, teacher_id, title, day_count) values ($1, $2, $3, $4) returning id",
    ["22222222-2222-4222-8222-222222222222", "teacher-test", "Rivers", 3],
  );
  assert.equal(plans.rows[0]?.id, "22222222-2222-4222-8222-222222222222");
  const age = await db.query<{ ok: boolean }>("select now() - interval '2 minutes' < now() as ok");
  assert.equal(age.rows[0]?.ok, true);
  const cited = await db.query<{ n: number }>(
    `insert into sources (id, plan_id, teacher_id, kind, title, url, position)
     values ('33333333-3333-4333-8333-333333333333', '22222222-2222-4222-8222-222222222222', 'teacher-test', 'url', 'Water', 'https://example.com/w', 0)
     returning position as n`,
  );
  assert.equal(cited.rows[0]?.n, 0);
  await db.close();
});

function assertCited(slides: { title: string; bullets: string[]; citations: { target: string; targetIndex: number; chunkId: string }[] }[], chunks: SourceChunkInput[]) {
  assert.ok(slides.length >= 8 && slides.length <= 12);
  const ids = new Set(chunks.map((chunk) => chunk.id));
  for (const slide of slides) {
    assert.ok(slide.citations.some((citation) => citation.target === "title" && ids.has(citation.chunkId)));
    slide.bullets.forEach((_, index) => {
      assert.ok(slide.citations.some((citation) => citation.target === "bullet" && citation.targetIndex === index && ids.has(citation.chunkId)));
    });
  }
}

function tinyPdf(text: string): Uint8Array {
  const safe = text.replace(/[()\\]/g, "");
  const stream = `BT /F1 18 Tf 72 120 Td (${safe}) Tj ET`;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(body.length);
    body += object;
  }
  const xrefAt = body.length;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= objects.length; index += 1) {
    xref += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  return new TextEncoder().encode(body + xref + trailer);
}
