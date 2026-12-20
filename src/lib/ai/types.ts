import type { LessonContext } from "../lesson-context";
import type { EditorRequest } from "./editor-request";
import type { Proposal } from "../editor/chat";
import type { AnimationStep } from "../editor/animations";
import type { EditorSlide, ImagePick } from "../editor/types";
import type { Target } from "../editor/targets";

export type SourceKind = "url" | "pdf" | "text";

export type SourceChunkInput = {
  id: string;
  text: string;
  pageNumber: number | null;
  chunkIndex: number;
  sourceTitle: string;
  sourceKind: SourceKind;
  url: string | null;
  filename: string | null;
};

export type OutlinePointDraft = {
  text: string;
  chunkIds: string[];
};

export type OutlineDayDraft = {
  title: string;
  objectives: string;
  points: OutlinePointDraft[];
};

export type OutlineDraft = {
  title: string;
  days: OutlineDayDraft[];
};

export type CitationDraft = {
  target: "title" | "bullet";
  targetIndex: number;
  chunkId: string;
  claim: string;
};

export type SlideDraft = {
  title: string;
  bullets: string[];
  notes: string;
  layout?: import("../editor/themes").SlideLayoutId;
  citations: CitationDraft[];
};

export type DeckDraft = {
  title: string;
  slides: SlideDraft[];
};

export type OutlineRequest = {
  dayCount: number;
  titleHint: string;
  lessonContext?: LessonContext | null;
  chunks: SourceChunkInput[];
};

export type DeckRequest = {
  teacherPrompt?: string;
  planTitle: string;
  dayIndex: number;
  dayCount: number;
  dayTitle: string;
  objectives: string;
  points: string[];
  otherDayTitles: string[];
  lessonContext?: LessonContext | null;
  /** Teacher-chosen number of slides for this day (4..30). Falls back to the class-length estimate. */
  slideCount?: number;
  chunks: SourceChunkInput[];
};

export type ImageRequest = EditorRequest & { description: string; remaining: number };
export type AnimationSuggestion = { slideId: string; steps: AnimationStep[] };
export interface EditorProvider {
  regenerateSlides(input: EditorRequest): Promise<Target[]>;
  regenerateElements(input: EditorRequest): Promise<Target[]>;
  regenerateText(input: EditorRequest): Promise<Target[]>;
  suggestAnimations(input: EditorRequest): Promise<AnimationSuggestion[]>;
  chatEdit(input: EditorRequest): Promise<Proposal>;
  generateSlide(input: EditorRequest): Promise<EditorSlide>;
  findImages(input: ImageRequest): Promise<ImagePick[]>;
  generateIllustration(input: ImageRequest): Promise<ImagePick>;
}

export type UsageEvent = {
  operation: "generateOutline" | "generateDeck" | keyof EditorProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  estimatedCostUsd: number;
};

export type UsageSink = (event: UsageEvent) => Promise<void>;

export interface LessonProvider extends EditorProvider {
  readonly mode: "openai" | "codex-local" | "sample";
  readonly model: string;
  generateOutline(input: OutlineRequest): Promise<OutlineDraft>;
  generateDeck(input: DeckRequest): Promise<DeckDraft>;
}

export function isPrompt(chunk: SourceChunkInput) {
  return chunk.sourceKind === "text" && !chunk.filename && chunk.sourceTitle === "Teacher prompt";
}
