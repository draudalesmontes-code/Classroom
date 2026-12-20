import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { gatherDemoSources } from "../src/lib/demo-sources";

const curriculum = "Photosynthesis lets plants turn light energy into chemical energy. ".repeat(12);

test("demo prompt-only builds keep the topic and no evidence chunks", async () => {
  const form = new FormData();
  form.set("teaching", "Fractions for 4th grade");
  const result = await gatherDemoSources(form);
  assert.equal(result.prompt, "Fractions for 4th grade");
  assert.equal(result.chunks.length, 0);
});

test("demo builds read an attached text file without a topic", async () => {
  const form = new FormData();
  form.set("teaching", "");
  form.append("files", new File([curriculum], "photosynthesis-unit.txt", { type: "text/plain" }));
  const result = await gatherDemoSources(form);
  assert.equal(result.prompt, "photosynthesis-unit");
  assert.deepEqual(result.titles, ["photosynthesis-unit"]);
  assert.ok(result.chunks.length > 0);
  assert.equal(result.chunks[0].sourceKind, "text");
  assert.equal(result.chunks[0].filename, "photosynthesis-unit.txt");
  assert.match(result.chunks[0].text, /Photosynthesis/);
});

test("demo builds reject unreadable files and empty input", async () => {
  const empty = new FormData();
  await assert.rejects(gatherDemoSources(empty), /Enter a topic/);
  const bad = new FormData();
  bad.append("files", new File(["x"], "notes.docx"));
  await assert.rejects(gatherDemoSources(bad), /PDF or a .txt/);
});

test("demo pages contain no water-cycle sample", async () => {
  for (const file of ["src/app/demo/mvp/page.tsx", "src/app/demo/mvp/flow.tsx", "src/app/demo/mvp/actions.ts", "src/lib/demo-sources.ts"]) {
    const text = await readFile(file, "utf8");
    assert.doesNotMatch(text, /water|SAMPLE_LESSON|useSample/i, file);
  }
  const home = await readFile("src/components/home-screen.tsx", "utf8");
  assert.doesNotMatch(home, /water cycle/i);
  const box = await readFile("src/components/build-box.tsx", "utf8");
  assert.doesNotMatch(box, /try-demo|useSample/);
  assert.doesNotMatch(box, /!onDemoBuild && \(\s*<>\s*<button\s+className="clip-button"/);
});
