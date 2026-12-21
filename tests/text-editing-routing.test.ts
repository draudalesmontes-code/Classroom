import assert from "node:assert/strict";
import test from "node:test";
import { InMemoryDeckRepository, InMemoryRevisionRepository } from "../src/lib/adapters/memory";
import { editorRequest } from "../src/lib/ai/editor-request";
import { MockEditor } from "../src/lib/ai/mock-editor";
import { createModelRouter, DEFAULT_FAST_MODEL, DEFAULT_IMAGE_MODEL, DEFAULT_PRIMARY_MODEL } from "../src/lib/domain/model-router";
import { applyProposal, chatSelection } from "../src/lib/editor/chat";
import { history } from "../src/lib/editor/history";
import type { EditorDeck } from "../src/lib/editor/types";
import { emptyLessonContext } from "../src/lib/lesson-context";
import { AutosaveService } from "../src/lib/services/autosave-service";

function makeCitedDeck(): EditorDeck {
  return {
    id: crypto.randomUUID(),
    title: "Cell Respiration",
    theme: "classroom-light",
    slides: [
      {
        id: crypto.randomUUID(),
        position: 0,
        locked: false,
        marked: false,
        notes: "Opening hook",
        elements: [
          { id: "title", kind: "title", text: "How Cells Make Energy", position: 0, style: { bold: true, fontSize: 32 } },
          {
            id: "b1",
            kind: "bullet",
            text: "Mitochondria convert glucose and oxygen into usable ATP energy for every cell [1].",
            position: 1,
            style: { italic: true, listType: "bullet", fontSize: 18 },
          },
        ],
        citations: [
          {
            target: "bullet",
            targetIndex: 0,
            chunkId: "chunk-1",
            claim: "Mitochondria convert glucose into ATP",
            labelTitle: "Biology Ch. 4",
            kind: "pdf",
            url: null,
            filename: "bio.pdf",
            pageNumber: 12,
            chunkIndex: 0,
          },
        ],
        animations: [],
      },
      {
        id: crypto.randomUUID(),
        position: 1,
        locked: true,
        marked: false,
        notes: "Locked lab safety slide",
        elements: [
          { id: "title", kind: "title", text: "Locked Safety Rules", position: 0 },
          { id: "b1", kind: "bullet", text: "Always wear goggles during the yeast lab.", position: 1 },
        ],
        citations: [],
        animations: [],
      },
    ],
  };
}

test("ModelRouter routes outline/deck to primary model, text_edit/animation/style to fast model, and respects env overrides", () => {
  const defaultRouter = createModelRouter({});
  assert.equal(defaultRouter.resolve("outline").model, DEFAULT_PRIMARY_MODEL);
  assert.equal(defaultRouter.resolve("deck_generation").model, DEFAULT_PRIMARY_MODEL);
  assert.equal(defaultRouter.resolve("text_edit").model, DEFAULT_FAST_MODEL);
  assert.equal(defaultRouter.resolve("style_summary").model, DEFAULT_FAST_MODEL);
  assert.equal(defaultRouter.resolve("animation_spec").model, DEFAULT_FAST_MODEL);

  const imgRoute = defaultRouter.resolve("image_generation");
  assert.equal(imgRoute.model, DEFAULT_IMAGE_MODEL);
  assert.equal(imgRoute.imageQuality, "medium");
  assert.equal(imgRoute.imageQuotaWeight, 1);

  // Operation-level routing
  assert.equal(defaultRouter.resolveOperation("generateOutline").tier, "primary");
  assert.equal(defaultRouter.resolveOperation("generateDeck").tier, "primary");
  assert.equal(defaultRouter.resolveOperation("regenerateText").tier, "fast");
  assert.equal(defaultRouter.resolveOperation("chatEdit").tier, "fast");
  assert.equal(defaultRouter.resolveOperation("suggestAnimations").tier, "fast");
  assert.equal(defaultRouter.resolveOperation("generateIllustration").tier, "image");

  // Env overrides + high-quality opt-in with tighter quota weight
  const customRouter = createModelRouter({
    HOMEROOM_MODEL_PRIMARY: "gpt-5.4",
    HOMEROOM_MODEL_FAST: "gpt-4.1-mini",
    HOMEROOM_IMAGE_MODEL: "gpt-image-2",
    HOMEROOM_IMAGE_QUALITY: "high",
  });
  assert.equal(customRouter.resolve("outline").model, "gpt-5.4");
  assert.equal(customRouter.resolve("text_edit").model, "gpt-4.1-mini");
  assert.equal(customRouter.resolve("image_generation").imageQuality, "high");
  assert.equal(customRouter.resolve("image_generation").imageQuotaWeight, 4);
});

test("Text editing & regeneration: highlighted range, single box, chips, Ask Homeroom, locked-slide skip, citation & style preservation, and autosave", async () => {
  const editor = new MockEditor();
  const deckRepo = new InMemoryDeckRepository();
  const revRepo = new InMemoryRevisionRepository();
  const autosave = new AutosaveService(deckRepo, revRepo);

  const initial = makeCitedDeck();
  deckRepo.seed("teacher-1", initial, 1);
  let h = history(initial);
  const slide0 = initial.slides[0]!;
  const slide1Locked = initial.slides[1]!;

  // 1. Highlighted text range edit ("usable ATP energy")
  const textSel = {
    kind: "text" as const,
    slideId: slide0.id,
    elementId: "b1",
    start: 47,
    end: 64,
  };
  const rangeReq = editorRequest(h.present, textSel, slide0.id, emptyLessonContext(), "Simpler words");
  const rangeTargets = await editor.regenerateText(rangeReq);
  h = applyProposal(h, { kind: "edit", targets: rangeTargets });
  assert.notEqual(h.present.slides[0]!.elements[1]!.text, initial.slides[0]!.elements[1]!.text);
  // Preserves formatting style and citation records
  assert.equal(h.present.slides[0]!.elements[1]!.style?.italic, true);
  assert.equal(h.present.slides[0]!.citations.length, 1);

  // 2. Single text box chip instructions ("Shorter", "Fix tone")
  for (const instruction of ["Shorter", "Fix tone"]) {
    const boxSel = { kind: "elements" as const, slideId: slide0.id, elementIds: ["b1"] };
    const boxReq = editorRequest(h.present, boxSel, slide0.id, emptyLessonContext(), instruction);
    const boxTargets = await editor.regenerateElements(boxReq);
    h = applyProposal(h, { kind: "edit", targets: boxTargets });
    assert.equal(h.present.slides[0]!.elements[1]!.style?.fontSize, 18);
  }

  // 3. Ask Homeroom micro-edit across all slides -> locked slide is skipped!
  const selAll = chatSelection(h.present, { kind: "slides", slideIds: [slide0.id, slide1Locked.id] }, slide0, "Make this shorter");
  const chatReq = editorRequest(h.present, selAll, slide0.id, emptyLessonContext(), "Make this shorter");
  assert.equal(chatReq.targets.some((t) => t.slideId === slide1Locked.id), false, "Locked slide must be excluded from targets");
  const proposal = await editor.chatEdit({
    ...chatReq,
    deckTitle: h.present.title,
    outline: h.present.slides.filter((s) => !s.locked).map((s) => ({ slide: s.position + 1, text: s.elements.map((e) => e.text) })),
  });
  h = applyProposal(h, proposal);
  assert.equal(h.present.slides[1]!.elements[0]!.text, "Locked Safety Rules", "Locked slide content must remain untouched");

  // 4. Autosave persists the edited deck cleanly
  const saved = await autosave.saveDeck({
    userId: "teacher-1",
    deck: h.present,
    expectedVersion: 1,
    mutationId: "edit-seq-1",
  });
  assert.equal(saved.ok, true);
  if (saved.ok) assert.equal(saved.value.version, 2);
});
