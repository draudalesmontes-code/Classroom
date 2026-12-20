import assert from "node:assert/strict";
import test from "node:test";
import { deckToPptx } from "../src/lib/export/pptx";
import { extractStyleSampleFromBuffer, formatStyleSamplePrompt } from "../src/lib/sources/style-sample";
import { emptyLessonContext, lessonContextToPrompt } from "../src/lib/lesson-context";
import type { EditorDeck } from "../src/lib/editor/types";

test("extractStyleSampleFromBuffer parses real .pptx slides and computes style metrics", async () => {
  const sampleDeck: EditorDeck = {
    id: "teacher-sample",
    title: "Cell Structure & Function",
    theme: "science-lab",
    slides: [
      {
        id: "s1",
        position: 0,
        layout: "title-cover",
        locked: false,
        notes: "",
        citations: [],
        animations: [],
        elements: [
          { id: "t1", kind: "title", text: "Warm-Up: What Makes Something Alive?", position: 0 },
          { id: "b1", kind: "bullet", text: "Think-Pair-Share with your table partner", position: 1 },
          { id: "b2", kind: "bullet", text: "List two things every living organism needs", position: 2 },
        ],
      },
      {
        id: "s2",
        position: 1,
        layout: "title-bullets",
        locked: false,
        notes: "",
        citations: [],
        animations: [],
        elements: [
          { id: "t2", kind: "title", text: "Key Organelles & Their Jobs", position: 0 },
          { id: "b3", kind: "bullet", text: "Nucleus stores genetic instructions", position: 1 },
          { id: "b4", kind: "bullet", text: "Mitochondria release usable energy", position: 2 },
          { id: "b5", kind: "bullet", text: "Cell membrane controls what enters and exits", position: 3 },
        ],
      },
      {
        id: "s3",
        position: 2,
        layout: "title-bullets",
        locked: false,
        notes: "",
        citations: [],
        animations: [],
        elements: [
          { id: "t3", kind: "title", text: "Exit Ticket: Quick Check", position: 0 },
          { id: "b6", kind: "bullet", text: "Compare plant and animal cells in one sentence", position: 1 },
        ],
      },
    ],
  };

  const pptxBuf = await deckToPptx(sampleDeck);
  const sample = await extractStyleSampleFromBuffer(new Uint8Array(pptxBuf), "ms-garcia-cells.pptx");

  assert.equal(sample.kind, "pptx");
  assert.equal(sample.filename, "ms-garcia-cells.pptx");
  assert.equal(sample.pageCount, 3);
  assert.ok(sample.avgWordsPerSlide >= 10, "computes average words per slide");
  assert.equal(sample.bulletDensity, "concise");
  assert.ok(sample.headings.some((h) => h.includes("Warm-Up")));
  assert.ok(sample.headings.some((h) => h.includes("Exit Ticket")));

  const formatted = formatStyleSamplePrompt(sample);
  assert.ok(formatted.includes("ms-garcia-cells.pptx"));
  assert.ok(formatted.includes("3 slides"));
  assert.ok(formatted.length <= 1500);

  const prompt = lessonContextToPrompt({ ...emptyLessonContext(), teachingStyle: formatted });
  assert.ok(prompt.includes("Teacher's style sample:"));
  assert.ok(prompt.includes("ms-garcia-cells.pptx"));
});

test("extractStyleSampleFromBuffer rejects unsupported extensions and empty files", async () => {
  await assert.rejects(() => extractStyleSampleFromBuffer(new Uint8Array(0), "empty.pptx"), /empty/i);
  await assert.rejects(
    () => extractStyleSampleFromBuffer(new Uint8Array([1, 2, 3]), "notes.docx"),
    /PowerPoint.*pptx.*PDF/i,
  );
});
