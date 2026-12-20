import assert from "node:assert/strict";
import test from "node:test";
import { SampleLessonProvider } from "../src/lib/ai/sample";
import { normalizeOutline } from "../src/lib/forms";
import { emptyLessonContext } from "../src/lib/lesson-context";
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
