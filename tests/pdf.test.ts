import assert from "node:assert/strict";
import test from "node:test";
import { deckDocument } from "../src/lib/pdf/document";
import { lastPdfEngine, renderSlidesPdf } from "../src/lib/pdf/render";

test("a deck renders to a PDF", { timeout: 120_000 }, async () => {
  const html = deckDocument({
    planTitle: "Water cycle",
    dayIndex: 1,
    dayCount: 3,
    deckTitle: "Day 1",
    slides: [
      { title: "Rain returns water", bullets: ["Clouds cool.", "Rain soaks into the ground."] },
      { title: "Evaporation lifts water", bullets: ["The sun warms the ocean."] },
    ],
  });
  assert.equal(html.includes("<script"), false);
  assert.equal(html.includes("&lt;script&gt;"), false);
  const bytes = await renderSlidesPdf(html.replace("Rain returns water", "Rain returns <script>"));
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), "%PDF-");
  assert.ok(bytes.byteLength > 1000);
  assert.ok(lastPdfEngine === "sparticuz" || lastPdfEngine === "local-chrome");
  console.log(`pdf-engine=${lastPdfEngine} bytes=${bytes.byteLength}`);
});
