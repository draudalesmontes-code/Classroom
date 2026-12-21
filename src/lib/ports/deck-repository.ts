import type { Result, AppError } from "@/lib/domain/result";
import type { EditorDeck } from "@/lib/editor/types";

export interface VersionedDeck {
  deck: EditorDeck;
  version: number;
  updatedAt: string;
}

export interface SaveDeckInput {
  userId: string;
  deck: EditorDeck;
  expectedVersion: number;
  mutationId?: string;
}

export interface SaveDeckOutcome {
  version: number;
  updatedAt: string;
  idempotent: boolean;
}

export interface DeckRepository {
  loadDeck(userId: string, deckId: string): Promise<Result<VersionedDeck, AppError>>;
  saveDeckV2(input: SaveDeckInput): Promise<Result<SaveDeckOutcome, AppError>>;
  saveAsCopy?(userId: string, deck: EditorDeck, newTitle: string): Promise<Result<VersionedDeck, AppError>>;
}
