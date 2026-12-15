import { createHash } from "node:crypto";
import { parseAnimationRequest } from "../editor/animations";
import type { Proposal } from "../editor/chat";
import { illustration } from "../editor/images";
import { sampleImages } from "../editor/sample-deck";
import { citedContent } from "../editor/citations";
import { UserError } from "../errors";
import { slideEvidence, type EditorRequest } from "./editor-request";
import type { EditorProvider, ImageRequest } from "./types";

function rewrite(text: string) {
  const changed = text
    .replace(/\buse\b/i, "rely on")
    .replace(/\bcontains?\b/i, (m) => (m.endsWith("s") ? "holds" : "hold"))
    .replace(/\bmake\b/i, "produce")
    .replace(/\btake up\b/i, "absorb")
    .replace(/\bcapture\b/i, "collect")
    .replace(/\babsorbs\b/i, "takes in")
    .replace(/\bform\b/i, "create");
  return changed !== text
    ? changed
    : !text.includes(" ")
      ? text.toUpperCase()
      : text.replace(/^(.+?)\s+(is|are)\s+(.+)$/, "$1 — $3").replace(/([^.!?])$/, "$1.");
}

export class MockEditor implements EditorProvider {
  async regenerateSlides({ targets }: EditorRequest) {
    return targets.map((t) => ({
      ...t,
      elements: t.elements.filter((e) => e.kind !== "image").map((e) => ({ ...e, text: rewrite(e.text) })),
    }));
  }
  regenerateElements(input: EditorRequest) {
    return this.regenerateSlides(input);
  }
  regenerateText(input: EditorRequest) {
    return this.regenerateSlides(input);
  }
  async suggestAnimations({ targets, instruction }: EditorRequest) {
    return targets.map((t) => ({ slideId: t.slideId, steps: parseAnimationRequest(instruction, t.elements) }));
  }
  async generateSlide(input: EditorRequest) {
    const { targets, instruction } = input;
    const { sources, sourceIds, references } = slideEvidence(input);
    const target = targets.at(-1)!;
    const topic = target.elements.find((e) => e.kind === "title")?.text || instruction;
    const bullets = target.elements
      .filter((e) => e.kind === "bullet")
      .flatMap((e) => {
        const claim = e.text.replace(/\[\d+\]/g, "").trim();
        const sourceIndex = references.findIndex(
          ({ slideId, citation }) =>
            slideId === target.slideId &&
            citation.target === "bullet" &&
            citation.targetIndex === e.position - 1,
        );
        return sourceIndex < 0 ? [] : [{ text: rewrite(claim), sourceIndex }];
      });
    if (!bullets.length) {
      if (!sources.length) throw new UserError("Add a source before generating a slide.");
      const sourceIndex = Math.max(
        0,
        references.findIndex((r) => r.slideId === target.slideId),
      );
      bullets.push({ text: rewrite(sources[sourceIndex].claim), sourceIndex });
    }
    const hash = createHash("sha256")
      .update(JSON.stringify([targets, instruction]))
      .digest("hex");
    const id = [
      hash.slice(0, 8),
      hash.slice(8, 12),
      "8" + hash.slice(13, 16),
      "a" + hash.slice(17, 20),
      hash.slice(20, 32),
    ].join("-");
    return {
      id,
      position: target.position + 1,
      locked: false,
      ...citedContent("Recap: " + topic, bullets, sources, sourceIds),
      notes: "",
      animations: [],
    };
  }
  async chatEdit(input: EditorRequest): Promise<Proposal> {
    if (/\b(add|insert|new)\b.*\bslide\b/i.test(input.instruction)) {
      return {
        kind: "add_slide",
        afterPosition: input.targets.at(-1)!.position,
        slide: await this.generateSlide(input),
      };
    }
    return { kind: "edit", targets: await this.regenerateElements(input) };
  }
  async findImages(input: ImageRequest) {
    return sampleImages(input.description);
  }
  async generateIllustration({ description, remaining }: ImageRequest) {
    if (remaining <= 0) throw new UserError("No AI images left this month.");
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140"><path fill="currentColor" fill-opacity=".4" d="M25 120Q15 15 175 15Q165 125 25 120"/><path stroke="currentColor" fill="none" stroke-width="3" d="M25 120L165 23M75 85V42M75 85H132"/></svg>';
    return illustration(description, "data:image/svg+xml," + encodeURIComponent(svg));
  }
}
