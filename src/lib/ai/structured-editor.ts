import { z, type ZodType } from "zod";
import { UserError } from "../errors";
import type { UsageEvent } from "./types";
import { textElements } from "../editor/types";
import { slideEvidence, type EditorRequest } from "./editor-request";
import type { Proposal } from "../editor/chat";
import { citedContent } from "../editor/citations";
import { SUPPORTED_EFFECTS } from "../editor/animations";

export abstract class StructuredEditor {
  protected abstract complete<T>(
    operation: UsageEvent["operation"], name: string, schema: ZodType<T>,
    system: string, user: string, maxOutputTokens: number,
  ): Promise<T>;

  private async rewrite(
    input: EditorRequest,
    operation: "regenerateSlides" | "regenerateElements" | "regenerateText" | "chatEdit",
  ) {
    const fields = input.targets.flatMap((t) => t.elements.filter((e) => e.kind !== "image"));
    const { texts } = await this.complete(
      operation,
      "rewrite",
      z.object({ texts: z.array(z.string()) }),
      "Rewrite the targeted text following the instruction and lesson context. Preserve facts and inline citation markers. Return one string per non-image element in order. For ranges return only replacement text.",
      JSON.stringify(input),
      6000,
    );
    if (texts.length !== fields.length) throw new UserError("The rewrite did not match the selection. Try again.");
    let i = 0;
    return input.targets.map((t) => ({
      ...t,
      elements: t.elements.filter((e) => e.kind !== "image").map((e) => ({ ...e, text: texts[i++]! })),
    }));
  }

  regenerateSlides(input: EditorRequest) {
    return this.rewrite(input, "regenerateSlides");
  }
  regenerateElements(input: EditorRequest) {
    return this.rewrite(input, "regenerateElements");
  }
  regenerateText(input: EditorRequest) {
    return this.rewrite(input, "regenerateText");
  }

  async suggestAnimations(input: EditorRequest) {
    const schema = z.object({
      steps: z.array(
        z.object({
          slideId: z.string(),
          elementId: z.string(),
          effect: z.enum([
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
            "fade",
            "fly_in",
            "zoom",
            "wipe",
            "spin",
          ]),
          start: z.enum(["on_click", "with_previous", "after_previous"]),
          direction: z.string().nullable(),
          durationMs: z.number().int(),
        }),
      ),
    });
    const { steps } = await this.complete(
      "suggestAnimations",
      "animations",
      schema,
      "Create ordered steps for the selected elements. Use only these effects and directions: " +
        JSON.stringify(SUPPORTED_EFFECTS),
      JSON.stringify(input),
      4000,
    );
    return input.targets.map((t) => ({
      slideId: t.slideId,
      steps: steps.flatMap(({ slideId, ...s }) => {
        if (slideId !== t.slideId || !t.elements.some((e) => e.id === s.elementId)) return [];
        const direction = SUPPORTED_EFFECTS[s.effect].directions.find((d) => d === s.direction) ?? null;
        return [{ ...s, direction, durationMs: Math.max(0, s.durationMs) }];
      }),
    }));
  }

  async generateSlide(input: EditorRequest) {
    const { sources, sourceIds } = slideEvidence(input);
    if (!sources.length) {
      const draft = await this.complete("generateSlide", "new_slide", z.object({
        title: z.string().min(1), bullets: z.array(z.string().min(1)).min(2).max(4), notes: z.string(),
      }), "Write a new classroom slide following the instruction and lesson context. Include concise teaching notes. No citation markers.", JSON.stringify(input), 2000);
      return {
        id: crypto.randomUUID(), position: input.targets.at(-1)!.position + 1, locked: false,
        elements: textElements(draft.title, draft.bullets), notes: draft.notes, citations: [], animations: [],
      };
    }
    const draft = await this.complete(
      "generateSlide",
      "new_slide",
      z.object({
        title: z.string(),
        bullets: z.array(z.object({ text: z.string(), sourceIndex: z.number().int() })).min(1),
        notes: z.string(),
      }),
      "Write one new lesson slide based on the targets and instruction. Respect the source policy. Support every bullet with a supplied claim and return its sourceIndex. Omit inline citation numbers.",
      JSON.stringify({ ...input, claims: sources.map(({ claim }, sourceIndex) => ({ claim, sourceIndex })) }),
      2000,
    );
    return {
      id: crypto.randomUUID(),
      position: input.targets.at(-1)!.position + 1,
      locked: false,
      ...citedContent(draft.title, draft.bullets, sources, sourceIds),
      notes: draft.notes,
      animations: [],
    };
  }

  async chatEdit(input: EditorRequest): Promise<Proposal> {
    const { add } = await this.complete(
      "chatEdit",
      "intent",
      z.object({ add: z.boolean() }),
      "Set add true if the teacher asks for a new slide, false for a rewrite.",
      JSON.stringify(input),
      500,
    );
    if (add)
      return {
        kind: "add_slide",
        afterPosition: input.targets.at(-1)!.position,
        slide: await this.generateSlide(input),
      };
    return { kind: "edit", targets: await this.rewrite(input, "chatEdit") };
  }

}
