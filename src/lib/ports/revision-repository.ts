import type { Result, AppError } from "@/lib/domain/result";
import type { EditorSlide } from "@/lib/editor/types";

export type RevisionReason = "auto" | "manual" | "pre_ai";

export interface DeckRevision {
  id: string;
  deckId: string;
  userId: string;
  version: number;
  reason: RevisionReason;
  title: string;
  slides: EditorSlide[];
  createdAt: string;
}

export interface CreateRevisionInput {
  userId: string;
  deckId: string;
  version: number;
  reason: RevisionReason;
  title: string;
  slides: EditorSlide[];
}

export interface RevisionRepository {
  createRevision(input: CreateRevisionInput): Promise<Result<DeckRevision, AppError>>;
  listRevisions(userId: string, deckId: string, limit?: number): Promise<Result<DeckRevision[], AppError>>;
  getRevision(userId: string, revisionId: string): Promise<Result<DeckRevision, AppError>>;
  pruneRevisions(userId: string, deckId: string, keepLatest: number): Promise<Result<number, AppError>>;
}
