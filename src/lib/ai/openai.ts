import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { ZodType } from "zod";
import { UserError, openAiRequestError } from "../errors";
import { deckSlideTarget, lessonContextToPrompt, requestedSlides } from "../lesson-context";
import { repairDeck, repairOutline } from "./repair";
import { deckSchema, outlineSchema, type DeckJson, type OutlineJson } from "./schemas";
import { createModelRouter, type ModelRouter } from "../domain/model-router";
import { configuredModel, estimateCost, reasoningEffort } from "./pricing";
import type {
  DeckDraft,
  DeckRequest,
  LessonProvider,
  OutlineDraft,
  OutlineRequest,
  ImageRequest,
  UsageEvent,
  SourceChunkInput,
  UsageSink,
} from "./types";
import { isPrompt } from "./types";
import { LIMITS } from "../limits";

import { StructuredEditor } from "./structured-editor";
import { illustration } from "../editor/images";
import { searchImages } from "./image-search";

let client: OpenAI | null = null;

export class OpenAILessonProvider extends StructuredEditor implements LessonProvider {
  readonly mode = "openai" as const;
  readonly model: string;
  private readonly router: ModelRouter;

  constructor(
    private readonly sink: UsageSink,
    model = configuredModel(),
    private readonly storeIllustration?: (base64Png: string, description: string) => Promise<string>,
    router: ModelRouter = createModelRouter(),
  ) {
    super();
    this.model = model;
    this.router = router;
  }

  async generateOutline(input: OutlineRequest): Promise<OutlineDraft> {
    const parsed = await this.complete(
      "generateOutline",
      "lesson_outline",
      outlineSchema,
      outlineSystem(input),
      outlineUser(input),
      6000,
    );
    if (input.chunks.every(isPrompt)) return parsed;
    return repairOutline(outlineFromJson(parsed, input.chunks), input.dayCount, input.chunks);
  }

  async generateDeck(input: DeckRequest): Promise<DeckDraft> {
    const parsed = await this.complete(
      "generateDeck",
      "lesson_deck",
      deckSchema,
      deckSystem(input),
      deckUser(input),
      Math.max(12000, (deckSlideTarget(input) ?? 0) * 1000),
    );
    if (input.chunks.every(isPrompt)) return parsed;
    return repairDeck(deckFromJson(parsed, input.chunks), input.chunks, deckSlideTarget(input));
  }

  async findImages(input: ImageRequest) {
    const picks = await searchImages(input.description);
    if (!picks.length && input.remaining > 0) {
      picks.push(await this.generateIllustration({ ...input, remaining: input.remaining }));
    }
    return picks;
  }

  async generateIllustration(input: ImageRequest) {
    if (!(input.remaining > 0)) throw new UserError("No AI images left this month.");
    const imageRoute = this.router.resolve("image_generation");
    const model = imageRoute.model;
    const quality = imageRoute.imageQuality ?? "medium";
    try {
      const result = await getClient().images.generate({
        model,
        n: 1,
        quality,
        prompt:
          "Draw a clear educational illustration. " +
          input.description +
          "\n" +
          input.lesson_context +
          "\nTarget text: " +
          input.targets.flatMap((t) => t.elements.map((e) => e.text)).join(" "),
      });
      const data = result.data?.[0]?.b64_json;
      if (!data) throw new UserError("The illustration didn't come back. Try again.");
      await this.sink({
        operation: "generateIllustration",
        model,
        inputTokens: result.usage?.input_tokens ?? 0,
        outputTokens: result.usage?.output_tokens ?? 0,
        cachedInputTokens: 0,
        cacheWriteTokens: 0,
        estimatedCostUsd: 0,
      });
      const imageUrl = this.storeIllustration
        ? await this.storeIllustration(data, input.description)
        : "data:image/png;base64," + data;
      return illustration(input.description, imageUrl);
    } catch (error) {
      throw friendlyAiError(error);
    }
  }

  protected async complete<T>(
    operation: UsageEvent["operation"],
    name: string,
    schema: ZodType<T>,
    system: string,
    user: string,
    maxOutputTokens: number,
  ): Promise<T> {
    const routed = this.router.resolveOperation(operation);
    const targetModel = routed.tier === "primary" ? this.model : routed.model;
    const effort = reasoningEffort(targetModel);
    let response;
    try {
      response = await getClient().responses.parse({
        model: targetModel,
        store: false,
        max_output_tokens: maxOutputTokens,
        ...(effort ? { reasoning: { effort } } : {}),
        input: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        text: { format: zodTextFormat(schema, name) },
      });
    } catch (error) {
      throw friendlyAiError(error);
    }
    const usage = response.usage;
    const inputTokens = usage?.input_tokens ?? 0;
    const outputTokens = usage?.output_tokens ?? 0;
    const cachedInputTokens = usage?.input_tokens_details?.cached_tokens ?? 0;
    const cacheWriteTokens = usage?.input_tokens_details?.cache_write_tokens ?? 0;
    const model = response.model || targetModel;
    await this.sink({
      operation,
      model,
      inputTokens,
      outputTokens,
      cachedInputTokens,
      cacheWriteTokens,
      estimatedCostUsd: estimateCost({ model, inputTokens, outputTokens, cachedInputTokens, cacheWriteTokens }),
    });
    if (response.status !== "completed" || response.output_parsed == null) {
      throw new UserError("The draft was cut short. Try again.");
    }
    return response.output_parsed;
  }
}

function getClient(): OpenAI {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!key) throw new UserError("Add OPENAI_API_KEY to draft with OpenAI.");
  client ??= new OpenAI({ apiKey: key, maxRetries: 0, timeout: 120_000 });
  return client;
}

function friendlyAiError(error: unknown): UserError {
  if (error instanceof UserError) return error;
  if (error instanceof OpenAI.APIError) return openAiRequestError(error);
  return new UserError("The lesson draft didn't come back. Try again.");
}

function sourceInstruction(input: OutlineRequest | DeckRequest) {
  if (input.chunks.every(isPrompt)) return "Use the teacher prompt and general knowledge. No sources are attached.";
  return input.lessonContext?.sourcePolicy === "general-knowledge"
    ? "You may use general knowledge to frame explanations. Ground every key point, slide title and bullet in the supplied excerpts."
    : "Use only the source excerpts. Omit unsupported facts.";
}

function outlineSystem(input: OutlineRequest): string {
  return [
    "You plan classroom lessons for a teacher.",
    `Split the learning across exactly ${input.dayCount} days that build on each other.`,
    sourceInstruction(input),
    "Each day needs a short title, one or two objective sentences, and 4 key points a teacher could put on the board.",
    input.chunks.every(isPrompt) ? "Use empty chunkIds." : "Every key point must include one or more chunk ids from the excerpts, written like c1 or c2.",
    "Write plain classroom language. Short sentences.",
    input.lessonContext?.teachingStyle
      ? "Mirror the pacing, tone, heading style, and structure described in the teacher's style sample."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function deckSystem(input: DeckRequest): string {
  return [
    "You write one day's slide deck for a teacher.",
    `Produce ${deckSlideTarget(input) ?? 10} slides.`,
    "Each slide has a title, 2 to 4 short bullets, and speaker notes of two or three sentences that tell the teacher what to say.",
    "Adapt the lesson to the requested language, level, goals and text density. Do not include URLs in speaker notes.",
    input.chunks.every(isPrompt) ? "Use empty citations." : 'Every bullet and the slide title needs a citation. target is "title" or "bullet". targetIndex is 0 for the title and the bullet index for a bullet. chunkId is an excerpt id like c3. claim repeats the statement you are supporting.',
    sourceInstruction(input),
    `This is day ${input.dayIndex} of ${input.dayCount}: ${input.dayTitle}.`,
    input.lessonContext?.teachingStyle
      ? "Mirror the pacing, tone, heading style, and bullet density described in the teacher's style sample."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function outlineUser(input: OutlineRequest): string {
  const hint = input.titleHint ? `Working title: ${input.titleHint}\n\n` : "";
  return `${lessonContextToPrompt(input.lessonContext)}\n${hint}Day count: ${input.dayCount}\n\nExcerpts:\n\n${formatChunks(input.chunks)}`;
}

function deckUser(input: DeckRequest): string {
  const points = input.points.map((point, index) => `${index + 1}. ${point}`).join("\n");
  const others = input.otherDayTitles.filter(Boolean).join("; ");
  return [
    lessonContextToPrompt(input.lessonContext),
    `Plan: ${input.planTitle}`,
    `Day ${input.dayIndex} of ${input.dayCount}: ${input.dayTitle}`,
    `Objectives: ${input.objectives}`,
    others ? `Other days, which this deck should not retell: ${others}` : "",
    "Key points the teacher approved:",
    points,
    "",
    "Excerpts:",
    formatChunks(input.chunks),
  ]
    .filter(Boolean)
    .join("\n");
}

function formatChunks(chunks: SourceChunkInput[]): string {
  return chunks
    .map((chunk, index) => {
      const alias = `c${index + 1}`;
      const place = chunk.pageNumber != null ? `page ${chunk.pageNumber}` : `chunk ${chunk.chunkIndex + 1}`;
      const origin = chunk.url ?? chunk.filename ?? chunk.sourceTitle;
      return `[${alias}] ${chunk.sourceTitle} — ${origin} — ${place}\n${chunk.text.slice(0, LIMITS.promptExcerpt)}`;
    })
    .join("\n\n");
}

function outlineFromJson(parsed: OutlineJson, chunks: SourceChunkInput[]): OutlineDraft {
  return {
    title: parsed.title,
    days: parsed.days.map((day) => ({
      title: day.title,
      objectives: day.objectives,
      points: day.points.map((point) => ({
        text: point.text,
        chunkIds: resolveIds(point.chunkIds, chunks),
      })),
    })),
  };
}

function deckFromJson(parsed: DeckJson, chunks: SourceChunkInput[]): DeckDraft {
  return {
    title: parsed.title,
    slides: parsed.slides.map((slide) => ({
      title: slide.title,
      bullets: slide.bullets,
      notes: slide.notes,
      citations: slide.citations.map((citation) => ({
        target: citation.target,
        targetIndex: Math.max(0, Math.round(citation.targetIndex)),
        chunkId: resolveIds([citation.chunkId], chunks)[0] ?? "",
        claim: citation.claim,
      })),
    })),
  };
}

function resolveIds(rawIds: string[], chunks: SourceChunkInput[]): string[] {
  const aliases = new Map(chunks.map((chunk, index) => [`c${index + 1}`, chunk.id]));
  const ids = new Set(chunks.map((chunk) => chunk.id));
  const resolved: string[] = [];
  for (const raw of rawIds) {
    const token = raw.trim();
    const alias = aliases.get(token) ?? aliases.get(token.toLowerCase());
    if (alias) resolved.push(alias);
    else if (ids.has(token)) resolved.push(token);
  }
  return resolved;
}
