import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { describeStages, parseTeachingField, pendingStages } from "../src/lib/home";
import { SAMPLE_LESSON_TEXT } from "../src/lib/sources/sample-lesson";

test("a teaching note keeps up to three links and the topic", () => {
  const parsed = parseTeachingField(
    "Rivers https://example.com/a and https://example.com/b. Also https://example.com/c, plus https://example.com/d",
  );
  assert.equal(parsed.urls.length, 4);
  assert.equal(parsed.urls[0], "https://example.com/a");
  assert.equal(parsed.urls[2], "https://example.com/c");
  assert.match(parsed.title, /^Rivers/);
  assert.equal(parsed.title.includes("https://"), false);
});

test("generation stages follow the job status", () => {
  const reading = pendingStages(5);
  assert.equal(reading[0]?.state, "active");
  assert.equal(reading[0]?.estimate, "About 20 seconds");
  assert.equal(reading[2]?.estimate, "About 4 minutes");

  const outline = describeStages({
    status: "outlining",
    dayCount: 1,
    jobs: [
      { stage: "sources", status: "done", dayIndex: 0 },
      { stage: "outline", status: "running", dayIndex: 0 },
    ],
  });
  assert.deepEqual(
    outline.map((stage) => stage.state),
    ["done", "active", "waiting"],
  );
  assert.equal(outline[2]?.estimate, "About 2 minutes");

  const slides = describeStages({
    status: "generating",
    dayCount: 5,
    jobs: [
      { stage: "sources", status: "done", dayIndex: 0 },
      { stage: "outline", status: "done", dayIndex: 0 },
      { stage: "slides", status: "running", dayIndex: 1 },
    ],
  });
  assert.deepEqual(
    slides.map((stage) => stage.state),
    ["done", "done", "active"],
  );

  const ready = describeStages({ status: "ready", dayCount: 1, jobs: [] });
  assert.deepEqual(
    ready.map((stage) => stage.state),
    ["done", "done", "done"],
  );
});

test("the sample lesson is long enough to draft and sign-in stays invite-only", async () => {
  assert.ok(SAMPLE_LESSON_TEXT.trim().length >= 400);
  const login = await readFile(new URL("../src/app/login/page.tsx", import.meta.url), "utf8");
  const actions = await readFile(new URL("../src/app/login/actions.ts", import.meta.url), "utf8");
  assert.match(login, /invite-only/);
  assert.equal(login.toLowerCase().includes("sign up"), false);
  assert.match(actions, /shouldCreateUser: false/);
  assert.equal(actions.includes("signUp"), false);
});
