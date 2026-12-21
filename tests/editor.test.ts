import assert from "node:assert/strict";
import test from "node:test";
import { SampleLessonProvider } from "../src/lib/ai/sample";
import { editorRequest } from "../src/lib/ai/editor-request";
import { SUPPORTED_EFFECTS, START, normalizeEffect, parseAnimationRequest } from "../src/lib/editor/animations";
import { applyProposal, proposalText, type Proposal } from "../src/lib/editor/chat";
import { history, undo, redo } from "../src/lib/editor/history";
import {
  imageAction,
  imageAllowance,
  imageSourceLine,
  orderPicks,
  suggestImageDescription,
} from "../src/lib/editor/images";
import { recapProposal, sampleDeck } from "../src/lib/editor/sample-deck";
import { animateButtonLabel, animationTargets, describeAnimations, resolveTargets } from "../src/lib/editor/targets";
import { textElements, type Selection } from "../src/lib/editor/types";
import { emptyLessonContext } from "../src/lib/lesson-context";
import { openAiRequestError, publicError } from "../src/lib/errors";

const none = { kind: "none" } as const;
const boxes: Selection = { kind: "elements", slideId: "s3", elementIds: ["b0", "b1"] };
const highlight: Selection = { kind: "text", slideId: "s1", elementId: "b0", start: 7, end: 14 };
const mock = new SampleLessonProvider();

test("animation labels only count elements with steps", () => {
  const { targets } = resolveTargets(sampleDeck(), none, "s4", "Animate");
  const label = (prompt: string) =>
    describeAnimations(targets, [
      { slideId: "s4", steps: parseAnimationRequest(prompt, targets[0].elements) },
    ]);
  const steps = parseAnimationRequest("make the bullets bounce in", targets[0].elements);
  const button = (steps: ReturnType<typeof parseAnimationRequest>) =>
    animateButtonLabel(targets, [{ slideId: "s4", steps }], "Animate slide 4");
  assert.equal(label("make the bullets bounce in"), "Will edit: slide 4 (3 bullets)");
  assert.equal(button(steps), "Animate 3 bullets");
  assert.equal(button([]), "Animate slide 4");
  assert.equal(button(parseAnimationRequest("fade title, bullets and image", targets[0].elements)), "Animate slide 4");
  const multi = resolveTargets(sampleDeck(), { kind: "slides", slideIds: ["s3", "s4"] }, "s4", "Animate");
  assert.equal(animateButtonLabel(multi.targets, [], multi.label), "Animate 2 slides");
  const animated = animationTargets(targets, [{ slideId: "s4", steps }]);
  assert.deepEqual(
    animated[0].elements.map((e) => e.id),
    ["b0", "b1", "b2"],
  );
  assert.equal(label("fade title and bullets"), "Will edit: slide 4 (title, 3 bullets)");
  assert.equal(label("fade title, bullets and image"), "Will edit: slide 4 (title, 3 bullets, 1 image)");
});

test("current slide, multiple slides, boxes and highlights have explicit labels", () => {
  const deck = sampleDeck();
  const current = resolveTargets(deck, none, "s4");
  assert.equal(current.label, "Regenerate slide 4");
  assert.equal(resolveTargets(deck, boxes, "s4").willEdit, "Will edit: slide 3 (2 text boxes)");
  assert.equal(
    resolveTargets(deck, highlight, "s1").willEdit,
    "Will edit: slide 1 (highlighted text in bullet 1)",
  );
  assert.equal(current.willEdit, "Will edit: slide 4 (title, 3 bullets, 1 image)");
  assert.equal(resolveTargets(deck, none, "s4", "Animate").label, "Animate slide 4");
  assert.equal(
    resolveTargets(deck, { kind: "slides", slideIds: ["s1", "s2", "s3"] }, "s4").label,
    "Regenerate 3 slides",
  );
  assert.equal(resolveTargets(deck, boxes, "s4").label, "Regenerate 2 text boxes");
  assert.equal(resolveTargets(deck, boxes, "s4", "Animate").label, "Animate 2 text boxes");
  assert.equal(resolveTargets(deck, highlight, "s4").label, "Regenerate highlighted text");
  assert.deepEqual(
    textElements("", []).map((e) => [e.kind, e.text]),
    [
      ["title", ""],
      ["body", ""],
    ],
  );
});

test("locks exclude whole slides and nested selections before provider dispatch", () => {
  const deck = sampleDeck();
  deck.slides[0]!.locked = true;
  deck.slides[2]!.locked = true;
  for (const selection of [none, boxes, highlight]) {
    const result = resolveTargets(deck, selection, "s1");
    assert.equal(result.disabled, true);
    assert.equal(result.label, "Skipped (locked)");
    assert.equal(result.note, "1 locked slide skipped");
    assert.throws(() => editorRequest(deck, selection, "s1", null, "rewrite"), /locked/);
  }
  const multiple: Selection = { kind: "slides", slideIds: ["s1", "s2", "s3"] };
  const result = resolveTargets(deck, multiple, "s1");
  assert.deepEqual(result.skippedLocked, ["s1", "s3"]);
  assert.equal(result.note, "2 locked slides skipped");
  assert.equal(result.label, "Regenerate slide 2");
  const input = editorRequest(deck, multiple, "s1", null, "rewrite");
  assert.deepEqual(
    input.targets.map((t) => t.slideId),
    ["s2"],
  );
  deck.slides[1]!.locked = true;
  assert.equal(resolveTargets(deck, multiple, "s1").disabled, true);
});

test("mock chat preview rechecks locks at apply time", async () => {
  const deck = sampleDeck();
  const proposal = await mock.chatEdit(editorRequest(deck, boxes, "s3", null, "Simplify"));
  assert.equal(proposalText(proposal), "Will edit: slide 3 (2 bullets)");
  deck.slides[2]!.locked = true;
  assert.throws(() => applyProposal(history(deck), proposal), /locked/);
});

test("chat inserts a reversible preview after the selected slide", async () => {
  const deck = sampleDeck();
  const proposal = await mock.chatEdit(editorRequest(deck, none, "s6", null, "Add a slide recapping this"));
  assert.equal(proposalText(proposal), "Will add: new slide after slide 6");
  const preview = applyProposal(history(deck), proposal);
  assert.equal(preview.present.slides.length, 9);
  assert.equal(preview.present.slides[7]!.id, "s7");
  assert.equal(preview.present.slides[7]!.position, 7);
  assert.equal(undo(preview).present, deck);
  assert.deepEqual(redo(undo(preview)), preview);
});

test("only the requested fragment changes and no file metadata reaches the provider", async () => {
  const deck = sampleDeck();
  const context = {
    ...emptyLessonContext(),
    topic: "Plants",
    sourceFiles: [{ name: "private.png", storagePath: "private" }],
  };
  const input = editorRequest(deck, highlight, "s1", context, "Reword");
  assert.equal(input.lesson_context, "Topic: Plants");
  assert.equal(input.targets[0]!.elements[0]!.text, "capture");
  const proposal: Proposal = { kind: "edit", targets: await mock.regenerateText(input) };
  const edited = applyProposal(history(deck), proposal).present;
  assert.equal(edited.slides[0]!.elements[1]!.text, "Plants collect light energy [1]");
  assert.equal(deck.slides[0]!.elements[1]!.text, "Plants capture light energy [1]");
  assert.doesNotMatch(
    JSON.stringify(editorRequest(deck, none, "s4", context, "Draw")),
    /private|FilePath|sourceLine/,
  );
});

test("animation vocabulary and nearest effect stay exportable", () => {
  assert.deepEqual(
    Object.values(SUPPORTED_EFFECTS).map((e) => e.label),
    [
      "None",
      "Appear",
      "Fade in",
      "Fade out",
      "Fly in from left",
      "Fly in from right",
      "Fly in from bottom",
      "Fly in from top",
      "Zoom in",
      "Zoom out",
      "Fade",
      "Fly in",
      "Zoom",
      "Wipe",
      "Spin",
    ],
  );
  for (const id of [
    "none",
    "appear",
    "fade-in",
    "fade-out",
    "fly-in-left",
    "fly-in-right",
    "fly-in-bottom",
    "fly-in-top",
    "zoom-in",
    "zoom-out",
  ] as const) {
    assert.equal(normalizeEffect(id).effect, id);
    assert.equal(normalizeEffect(id).message, "");
  }
  assert.deepEqual(Object.values(START), ["On click", "With previous", "After previous"]);
  assert.deepEqual(normalizeEffect("Bounce"), {
    effect: "zoom",
    message: 'Google Slides has no "Bounce" effect, so Homeroom used "Zoom" instead.',
  });
  assert.equal(normalizeEffect("Fly in").effect, "fly_in");
  assert.equal(normalizeEffect("Twirl").effect, "spin");
});

test("animation steps follow the requested order and direction", async () => {
  const text = "make the bullets fly in one by one from the left after the title fades in";
  const deck = sampleDeck();
  const steps = parseAnimationRequest(text, deck.slides[3]!.elements);
  assert.deepEqual(
    steps.map((s) => [s.elementId, s.effect, s.direction, s.start]),
    [
      ["title", "fade", null, "on_click"],
      ...["b0", "b1", "b2"].map((id) => [id, "fly_in", "left", "after_previous"]),
    ],
  );
  assert.deepEqual(await mock.suggestAnimations(editorRequest(deck, none, "s4", null, text)), [
    { slideId: "s4", steps },
  ]);
});

test("open images have attribution and precede the AI fallback", async () => {
  const deck = sampleDeck();
  const description = suggestImageDescription(deck.slides[3]!);
  assert.deepEqual(imageAction(deck.slides[3]!), {
    title: "Replace image",
    line: "Will edit: slide 4 (1 image)",
  });
  assert.equal(imageAction(deck.slides[0]!).line, "Will add: 1 image to slide 1");
  assert.match(description, /chloroplast/);
  assert.doesNotMatch(description, /\[\d+\]|\s[.,!?;:]/);
  assert.ok(description.length <= 140);
  const slide = deck.slides[3]!;
  const punctuated = suggestImageDescription({
    ...slide,
    elements: [
      { ...slide.elements[0], text: "Inside [2] . Chloroplasts" },
      { ...slide.elements[1], text: "Thylakoids [2] , grana [2] ." },
    ],
  });
  assert.equal(punctuated, "Inside. Chloroplasts, Thylakoids, grana");
  const input = { ...editorRequest(deck, none, "s4", null, "Draw"), description, remaining: 2 };
  const picks = await mock.findImages(input);
  assert.equal(picks.length, 3);
  assert.ok(picks.every((p) => p.creator && p.license && p.landingUrl && p.sourceLine === imageSourceLine(p)));
  const ai = await mock.generateIllustration(input);
  assert.equal(ai.sourceLine, "AI-generated illustration");
  assert.ok(imageSourceLine({ ...ai, sourceKind: "wikimedia" }).trim());
  assert.deepEqual(
    orderPicks([ai, ...picks.reverse()]).map((p) => p.sourceKind),
    ["openverse", "wikimedia", "wikimedia", "ai"],
  );
  assert.equal(imageAllowance(4).label, "36 AI images left this month");
  assert.equal(imageAllowance(50).left, 0);
  await assert.rejects(mock.generateIllustration({ ...input, remaining: 0 }), /No AI images/);
});

test("quota failures give the teacher a safe explanation", () => {
  assert.equal(
    publicError(openAiRequestError({ status: 429, code: "insufficient_quota" })),
    "AI is unavailable right now: the OpenAI account has no credits left. Your slides were not changed.",
  );
});

test("search clients filter restricted licenses and incomplete credits without a network", async (t) => {
  const { searchImages } = await import("../src/lib/ai/image-search");
  const calls: URL[] = [];
  t.mock.method(globalThis, "fetch", async (address: string) => {
    const url = new URL(address);
    calls.push(url);
    const result = {
      url: "https://example.com/photo",
      foreign_landing_url: "https://example.com",
      license: "by",
      license_version: "4.0",
      creator: "Creator",
    };
    if (url.hostname === "api.openverse.org")
      return Response.json({
        results: [
          result,
          { ...result, license: "by-nc", url: result.url + "2" },
          { ...result, creator: "", url: result.url + "3" },
        ],
      });
    return Response.json({
      query: {
        pages: [
          {
            title: "File:Leaf",
            imageinfo: [
              {
                url: "https://example.com/leaf",
                descriptionurl: "https://example.com/file",
                extmetadata: {
                  Artist: { value: "<b>Artist</b>" },
                  LicenseShortName: { value: "CC BY-SA 3.0" },
                },
              },
            ],
          },
        ],
      },
    });
  });
  const picks = await searchImages("green leaf");
  assert.equal(calls.length, 2);
  assert.equal(calls[0]!.searchParams.get("license_type"), "commercial,modification");
  assert.equal(calls[1]!.hostname, "commons.wikimedia.org");
  assert.deepEqual(
    picks.map((p) => p.sourceLine),
    ["Creator, CC BY 4.0, Openverse", "Artist, CC BY-SA 3.0, Wikimedia Commons"],
  );
});

test("playback waits for clicks and schedules simultaneous and sequential steps", async () => {
  const { playback, effectNotice } = await import("../src/lib/editor/animations");
  assert.match(effectNotice("Twirl the title"), /Spin/);
  assert.equal(effectNotice("Fade in the title"), "");
  const steps = parseAnimationRequest("fade", textElements("Sun", ["a", "b", "c"]));
  steps[1].start = "with_previous";
  steps[2].start = "after_previous";
  assert.deepEqual(
    playback(steps).map((s) => [s.group, s.delay]),
    [
      [1, 0],
      [1, 0],
      [1, 600],
      [2, 0],
    ],
  );
  assert.equal(playback(steps, true).at(-1)?.delay, 1700);
});

test("replacing an image preserves its steps and deleting it removes only those steps", async () => {
  const { withImage } = await import("../src/lib/editor/images");
  const s = sampleDeck().slides[3]!;
  s.animations = parseAnimationRequest("fade title and image", s.elements);
  const replacement = withImage(s, s.image);
  assert.equal(replacement.elements.filter((e) => e.kind === "image").length, 1);
  assert.equal(replacement.animations.length, 2);
  assert.deepEqual(
    withImage(replacement).animations.map((a) => a.elementId),
    ["title"],
  );
});

test("chat previews a named slide, respects explicit selections and skips locks", async () => {
  const { chatSelection } = await import("../src/lib/editor/chat");
  const deck = sampleDeck();
  const current = deck.slides[0]!;
  const select = (prompt: string) => resolveTargets(deck, chatSelection(deck, none, current, prompt), current.id);
  assert.equal(select("Shorten the bullets on slide 3").willEdit, "Will edit: slide 3 (2 text boxes)");
  assert.equal(select("Add a new slide after slide 6").targets[0]?.position, 5);
  assert.equal(chatSelection(deck, boxes, current, "slide 2"), boxes);
  deck.slides[2]!.locked = true;
  assert.equal(select("Shorten slide 3").note, "1 locked slide skipped");
  assert.ok(select("Edit slide 18").disabled);
});

test("chat and Generate with AI cite an existing deck source for every inserted bullet", async () => {
  const deck = sampleDeck();
  const input = editorRequest(deck, none, "s6", null, "Add a recap slide");
  const chat = await mock.chatEdit(input);
  assert.equal(chat.kind, "add_slide");
  const generated = await mock.generateSlide(input);
  for (const slide of [chat.slide, generated, recapProposal.slide]) {
    const bullets = slide.elements.filter((e) => e.kind === "bullet");
    assert.ok(bullets.length);
    for (const bullet of bullets) {
      const citation = slide.citations.find(
        (c) => c.target === "bullet" && c.targetIndex === bullet.position - 1,
      );
      assert.ok(citation);
      assert.equal(citation.chunkId, deck.slides[5].citations[0].chunkId);
      assert.equal(bullet.text, citation.claim + " [2]");
    }
  }
});

test("presenter marks never render on the slide; edit mode shows the flag", async () => {
  const { readFileSync } = await import("node:fs");
  const slideSrc = readFileSync("src/components/editor/slide.tsx", "utf8");
  assert.ok(!/slide\.marked/.test(slideSrc), "slide canvas must not render mark overlays");
  const editor = readFileSync("src/app/plans/[planId]/days/[day]/deck-editor.tsx", "utf8");
  assert.match(editor, /!present && slide\.marked/);
  assert.match(editor, /Flagged during presentation/);
  assert.match(editor, /s\.marked && \(/);
});
