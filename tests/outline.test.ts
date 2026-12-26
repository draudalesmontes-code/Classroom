import assert from "node:assert/strict";
import test from "node:test";
import { SampleLessonProvider } from "../src/lib/ai/sample";
import { normalizeOutline } from "../src/lib/forms";
import { clampSlideCount, deckSlideTarget, emptyLessonContext } from "../src/lib/lesson-context";
import { chunkPlainText } from "../src/lib/sources/chunk";
import { SAMPLE_LESSON_TEXT, SAMPLE_LESSON_TITLE } from "../src/lib/sources/sample-lesson";

test("outline edits allow one through five complete days", () => {
  const day = { title: "Rain", objectives: "", points: ["Rain falls."] };
  const draft = { title: "Water", days: [day] };
  assert.ok(normalizeOutline(draft).ok);
  for (const length of [0, 2, 5, 6]) {
    assert.equal(normalizeOutline({ ...draft, days: Array(length).fill(day) }).ok, length >= 1 && length <= 5);
  }
  assert.equal(normalizeOutline({ ...draft, days: [day, { ...day, points: [" "] }] }).ok, false);
});

test("sample decks follow class length with citations even beyond the default slide range", async () => {
  const provider = new SampleLessonProvider();
  const chunks = chunkPlainText(SAMPLE_LESSON_TEXT, null).map(({ text }, chunkIndex) => ({
    id: String(chunkIndex),
    text,
    chunkIndex,
    sourceTitle: SAMPLE_LESSON_TITLE,
    sourceKind: "text" as const,
    filename: null,
    url: null,
    pageNumber: null,
  }));
  const context = { ...emptyLessonContext(), learningGoals: "Explain evaporation." };
  const {
    days: [day],
  } = await provider.generateOutline({
    titleHint: SAMPLE_LESSON_TITLE,
    dayCount: 1,
    chunks,
    lessonContext: context,
  });
  assert.equal(day.objectives, context.learningGoals);
  for (const [classMinutes, count] of [
    [15, 4],
    [30, 8],
    [45, 12],
    [60, 16],
    [90, 24],
  ]) {
    const { slides } = await provider.generateDeck({
      planTitle: SAMPLE_LESSON_TITLE,
      dayTitle: day.title,
      objectives: day.objectives,
      dayIndex: 1,
      dayCount: 1,
      points: day.points.map((point) => point.text),
      otherDayTitles: [],
      chunks,
      lessonContext: { ...context, classMinutes },
    });
    assert.equal(slides.length, count);
    for (const slide of slides) {
      assert.ok(slide.bullets.length);
      slide.bullets.forEach((bullet, i) => {
        const ref = slide.citations.find((c) => c.target === "bullet" && c.targetIndex === i);
        assert.ok(chunks.some((chunk) => chunk.id === ref?.chunkId && chunk.text.includes(bullet)));
      });
    }
  }
});

test("outline slide counts are clamped to 4..30 and optional", () => {
  const day = { title: "Rain", objectives: "", points: ["Rain falls."] };
  const plain = normalizeOutline({ title: "W", days: [day] });
  assert.ok(plain.ok && plain.value.days[0].slideCount === undefined);
  const counts = [1, 9, 99].map((slideCount) => {
    const r = normalizeOutline({ title: "W", days: [{ ...day, slideCount }] });
    return r.ok ? r.value.days[0].slideCount : null;
  });
  assert.deepEqual(counts, [4, 9, 30]);
  assert.equal(clampSlideCount(Number.NaN), undefined);
  assert.equal(deckSlideTarget({ slideCount: 7, lessonContext: { ...emptyLessonContext(), classMinutes: 45 } }), 7);
  assert.equal(deckSlideTarget({ lessonContext: { ...emptyLessonContext(), classMinutes: 45 } }), 12);
});

test("sample provider writes the teacher's chosen slide count", async () => {
  const provider = new SampleLessonProvider();
  const chunks = chunkPlainText(SAMPLE_LESSON_TEXT).map((chunk, index) => ({
    ...chunk, id: "c" + index, sourceTitle: SAMPLE_LESSON_TITLE, sourceKind: "text" as const, url: null, filename: "lesson.txt", pageNumber: null,
  }));
  for (const slideCount of [5, 15]) {
    const deck = await provider.generateDeck({
      planTitle: "Water", dayIndex: 1, dayCount: 1, dayTitle: "Rain", objectives: "Explain rain.", points: ["Water evaporates."],
      otherDayTitles: [], lessonContext: { ...emptyLessonContext(), classMinutes: 45 }, slideCount, chunks,
    });
    assert.equal(deck.slides.length, slideCount);
  }
});

test("outline recap shows a static proposed-slides pill without stepper buttons and still passes slideCount", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile("src/app/plans/[planId]/outline-editor.tsx", "utf8");
  const globals = await readFile("src/app/globals.css", "utf8");
  assert.match(source, /<output\s+className="slide-count-pill"/);
  assert.match(source, /Proposed: <strong>\{day\.slideCount\}<\/strong>/);
  assert.doesNotMatch(source, /slide-stepper|stepper-button|stepper-value/);
  assert.doesNotMatch(source, /Add a slide to Day|Remove a slide from Day/);
  assert.doesNotMatch(globals, /\.stepper-button|\.slide-stepper|\.stepper-value/);
  assert.match(globals, /\.slide-count-pill \{/);
  // slideCount stays in the draft, the saved payload, and the generateDay call.
  assert.match(source, /slideCount: clampSlideCount\(day\.slideCount\) \?\? startSlides/);
  assert.match(source, /points: day\.points\.map\(\(point\) => point\.text\),\s+slideCount: day\.slideCount,/);
  assert.match(source, /generateDay\(planId, day, retry, draft\[day - 1\]\?\.slideCount\)/);
});
