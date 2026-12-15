import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { ZodType } from "zod";
import { UserError } from "../errors";
import { repairDeck, repairOutline } from "./repair";
import { deckSchema, outlineSchema, type DeckJson, type OutlineJson } from "./schemas";
import { configuredModel, estimateCost, reasoningEffort } from "./pricing";
import type {
  DeckDraft,
  DeckRequest,
  LessonProvider,
  OutlineDraft,
  OutlineRequest,
  RegenRequest,
  SourceChunkInput,
  UsageSink,
} from "./types";
import { LIMITS } from "../limits";

let client: OpenAI | null = null;

export class OpenAILessonProvider implements LessonProvider {
  readonly mode = "openai" as const;
  readonly model: string;

  constructor(
    private readonly sink: UsageSink,
    model = configuredModel(),
  ) {
    this.model = model;
  }

  async generateOutline(input: OutlineRequest): Promise<OutlineDraft> {
    const parsed = await this.complete(
      "generateOutline",
      "lesson_outline",
      outlineSchema,
      outlineSystem(input.dayCount),
      outlineUser(input),
      6000,
    );
    return repairOutline(outlineFromJson(parsed, input.chunks), input.dayCount, input.chunks);
  }

  async generateDeck(input: DeckRequest): Promise<DeckDraft> {
    const parsed = await this.complete(
      "generateDeck",
      "lesson_deck",
      deckSchema,
      deckSystem(input),
      deckUser(input),
      12000,
    );
    return repairDeck(deckFromJson(parsed, input.chunks), input.chunks);
  }

  async regenerateSlides(input: RegenRequest): Promise<DeckDraft> {
    const parsed = await this.complete(
      "regenerateSlides",
      "lesson_deck",
      deckSchema,
      `Rewrite these slides in the teacher's style note. Keep every statement supported by a chunk id from the excerpts. Style note: ${input.styleNotes || "Clear classroom language."}`,
      deckUser({
        planTitle: input.dayTitle,
        dayIndex: 1,
        dayCount: 1,
        dayTitle: input.dayTitle,
        objectives: input.styleNotes,
        points: input.slides.flatMap((slide) => slide.bullets),
        otherDayTitles: [],
        chunks: input.chunks,
      }),
      12000,
    );
    return repairDeck(deckFromJson(parsed, input.chunks), input.chunks);
  }

  private async complete<T>(
    operation: "generateOutline" | "generateDeck" | "regenerateSlides",
    name: string,
    schema: ZodType<T>,
    system: string,
    user: string,
    maxOutputTokens: number,
  ): Promise<T> {
    const effort = reasoningEffort(this.model);
    let response;
    try {
      response = await getClient().responses.parse({
        model: this.model,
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
    const model = response.model || this.model;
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
  if (!key) throw new UserError("Add OPENAI_API_KEY in App Secrets to draft with OpenAI.");
  client ??= new OpenAI({ apiKey: key, maxRetries: 0, timeout: 120_000 });
  return client;
}

function friendlyAiError(error: unknown): UserError {
  if (error instanceof UserError) return error;
  if (error instanceof OpenAI.APIError) {
    if (error.status === 401) return new UserError("OpenAI rejected the API key. Check OPENAI_API_KEY in App Secrets.");
    if (error.status === 429) return new UserError("OpenAI is rate-limiting this key. Wait a minute and try again.");
    return new UserError("OpenAI had an error. Try again in a moment.");
  }
  return new UserError("The lesson draft didn't come back. Try again.");
}

function outlineSystem(dayCount: number): string {
  return [
    "You plan classroom lessons for a teacher.",
    `Split the learning across exactly ${dayCount} days that build on each other.`,
    "Use only the source excerpts in the user message. Leave out any fact that is not in those excerpts.",
    "Each day needs a short title, one or two objective sentences, and 4 key points a teacher could put on the board.",
    "Every key point must include one or more chunk ids from the excerpts, written like c1 or c2.",
    "Write plain classroom language. Short sentences.",
  ].join(" ");
}

function deckSystem(input: DeckRequest): string {
  return [
    "You write one day's slide deck for a teacher.",
    "Produce 10 slides, and stay between 8 and 12.",
    "Each slide has a title, 2 to 4 short bullets, and speaker notes of two or three sentences that tell the teacher what to say.",
    "Speaker notes only talk through the bullets. Do not add new facts and do not include URLs.",
    "Every bullet and the slide title needs a citation. target is \"title\" or \"bullet\". targetIndex is 0 for the title and the bullet index for a bullet. chunkId is an excerpt id like c3. claim repeats the statement you are supporting.",
    "Use only the excerpts. If the excerpts do not support a statement, do not write it.",
    `This is day ${input.dayIndex} of ${input.dayCount}: ${input.dayTitle}.`,
  ].join(" ");
}

function outlineUser(input: OutlineRequest): string {
  const hint = input.titleHint ? `Working title: ${input.titleHint}\n\n` : "";
  return `${hint}Day count: ${input.dayCount}\n\nExcerpts:\n\n${formatChunks(input.chunks)}`;
}

function deckUser(input: DeckRequest): string {
  const points = input.points.map((point, index) => `${index + 1}. ${point}`).join("\n");
  const others = input.otherDayTitles.filter(Boolean).join("; ");
  return [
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
