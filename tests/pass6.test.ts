import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { CodexLessonProvider, localEnabled, parseCodexJson, resolveCodexBinary } from "../src/lib/ai/codex-local";
import { SampleLessonProvider } from "../src/lib/ai/sample";
import { editorRequest } from "../src/lib/ai/editor-request";
import { history, push, redo, undo } from "../src/lib/editor/history";
import { formatElements, layouts, textStyle } from "../src/lib/editor/themes";
import { textElements, type EditorSlide } from "../src/lib/editor/types";
import { UserError } from "../src/lib/errors";
import { deckDocument } from "../src/lib/pdf/document";

const slide: EditorSlide = {
  id: "s1", position: 0, locked: false, elements: textElements("Fractions", ["Half", "Quarter"]),
  notes: "", citations: [], animations: [],
};

test("Codex parses fences, prose, nested braces and arrays, rejecting malformed JSON", () => {
  assert.deepEqual(parseCodexJson('Result: ```json\n{"items":["}"]}\n```'), {items:["}"]});
  assert.deepEqual(parseCodexJson('Here [1,{"n":2}] done'), [1,{n:2}]);
  assert.throws(() => parseCodexJson("{bad}"), UserError);
});

test("Codex discovers executable override then PATH, gates runs, validates and cleans up", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lesson-test-"));
  const keys = ["PATH","CODEX_BIN","HOMEROOM_AI","VERCEL"];
  const before = keys.map(key => process.env[key]);
  try {
    const executable = join(dir, "codex");
    const override = join(dir, "override");
    await writeFile(override, "#!/bin/sh\nexit 1", {mode:0o700});
    await writeFile(executable, `#!/bin/sh
[ "$1" = exec ] && [ "$4" = read-only ] && [ "$6" = "$PWD" ] && [ "$9" = "-" ] || exit 1
echo "$PWD" > "${dir}/cwd"
read operation
data=$(cat)
case "$operation" in
generateOutline) echo '{"title":"Fractions","days":[{"title":"Parts","objectives":"Compare","points":[{"text":"Half","chunkIds":["fake"]},{"text":"Quarter","chunkIds":[]}]}]}' ;;
regenerateElements) echo '{"texts":["One half"]}' ;;
*) echo '{}' ;;
esac > "$8"
`, {mode:0o700});
    process.env.PATH = dir + ":" + process.env.PATH;
    process.env.CODEX_BIN = override;
    assert.equal(resolveCodexBinary(), override);
    process.env.CODEX_BIN = dir;
    assert.equal(resolveCodexBinary(), executable);
    const provider = new CodexLessonProvider();
    const input = {titleHint:"Fractions", dayCount:1, chunks:[]};
    process.env.HOMEROOM_AI = "codex-local";
    process.env.VERCEL = "1";
    await assert.rejects(provider.generateOutline(input), /disabled/);
    delete process.env.VERCEL;
    process.env.HOMEROOM_AI = "mock";
    assert.equal(localEnabled(), false);
    process.env.HOMEROOM_AI = "codex-local";
    const outline = await provider.generateOutline(input);
    assert.deepEqual(outline.days[0].points[0].chunkIds, []);
    const request = editorRequest({id:"d", title:"Lesson", slides:[slide]},
      {kind:"elements", slideId:"s1", elementIds:["b0"]}, "s1", null, "Expand");
    assert.equal((await provider.regenerateElements(request))[0].elements[0].text, "One half");
    await assert.rejects(provider.suggestAnimations(request), UserError);
    const cwd = (await readFile(join(dir, "cwd"), "utf8")).trim();
    await assert.rejects(readFile(join(cwd, "lesson.json")), {code:"ENOENT"});
  } finally {
    keys.forEach((key,i) => {
      if (before[i] === undefined) delete process.env[key];
      else process.env[key] = before[i];
    });
    await rm(dir, {recursive:true, force:true});
  }
});

test("prompt-only mock lessons keep the topic and have no sample evidence", async () => {
  const provider = new SampleLessonProvider();
  const titleHint = "Photosynthesis for 5th grade";
  const outline = await provider.generateOutline({titleHint, dayCount:2, chunks:[]});
  assert.ok(outline.days.every(d => d.title.includes(titleHint)));
  const deck = await provider.generateDeck({planTitle:titleHint, dayTitle:outline.days[0].title,
    dayCount:2, dayIndex:1, points:["Describe a leaf"], otherDayTitles:[], objectives:"Compare leaves", chunks:[]});
  assert.ok(deck.slides.length && deck.slides.every(s => !s.citations.length));
});

test("formatting changes only selected elements and survives undo, redo and PDF rendering", () => {
  const style = {fontFamily:"mono", fontSize:130, bold:true, italic:true, underline:true, highlight:true} as const;
  const elements = formatElements(slide, {kind:"elements", slideId:"s1", elementIds:["b0","b1"]}, style);
  const state = push(history(slide), {...slide, elements});
  assert.equal(undo(state).present, slide);
  assert.equal(elements[0], slide.elements[0]);
  assert.deepEqual(redo(undo(state)).present.elements[2].style, style);
  assert.equal(textStyle(style).fontSize, "130%");
  assert.equal(formatElements(slide, {kind:"none"}, style)[0].style?.italic,true);
  assert.deepEqual(Object.keys(layouts), ["title-cover","section-divider","title-bullets","two-column","three-cards","big-stat","callout-quote","steps","image-text","image-left"]);
  const html = deckDocument({planTitle:"Test", dayIndex:1, dayCount:1, deckTitle:"Test", theme:"chalkboard",
    slides:(Object.keys(layouts) as (keyof typeof layouts)[]).map(layout => ({...slide, elements, layout}))});
  for (const layout of Object.keys(layouts)) assert.ok(html.includes('data-layout="' + layout + '"'));
  for (const value of ["#1B342B","Courier New","130%","font-weight:900","italic","underline","#FFE681"]) assert.ok(html.includes(value));
});

test("outline retains editing and approval without manual point creation", async () => {
  const source = await readFile("src/app/plans/[planId]/outline-editor.tsx", "utf8");
  assert.doesNotMatch(source, /Add point/i);
  assert.match(source, /Save outline/);
  assert.match(source, /Approve and write/);
});
