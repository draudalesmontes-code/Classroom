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
  citations: CitationDraft[];
};

export type DeckDraft = {
  title: string;
  slides: SlideDraft[];
};

export type OutlineRequest = {
  dayCount: number;
  titleHint: string;
  chunks: SourceChunkInput[];
};

export type DeckRequest = {
  planTitle: string;
  dayIndex: number;
  dayCount: number;
  dayTitle: string;
  objectives: string;
  points: string[];
  otherDayTitles: string[];
  chunks: SourceChunkInput[];
};

export type RegenRequest = {
  styleNotes: string;
  dayTitle: string;
  slides: { title: string; bullets: string[]; notes: string }[];
  chunks: SourceChunkInput[];
};

export type UsageEvent = {
  operation: "generateOutline" | "generateDeck" | "regenerateSlides";
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  estimatedCostUsd: number;
};

export type UsageSink = (event: UsageEvent) => Promise<void>;

export interface LessonProvider {
  readonly mode: "openai" | "sample";
  readonly model: string;
  generateOutline(input: OutlineRequest): Promise<OutlineDraft>;
  generateDeck(input: DeckRequest): Promise<DeckDraft>;
  regenerateSlides(input: RegenRequest): Promise<DeckDraft>;
}
