import { err, ok, type AppError, type Result } from "@/lib/domain/result";
import type { EditorDeck } from "@/lib/editor/types";
import type { DeckRepository, VersionedDeck } from "@/lib/ports/deck-repository";
import type { DeckRevision, RevisionReason, RevisionRepository } from "@/lib/ports/revision-repository";

export const AUTO_CHECKPOINT_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_REVISIONS_PER_DECK = 25;

export interface AutosaveDeckInput {
  userId: string;
  deck: EditorDeck;
  expectedVersion: number;
  mutationId?: string;
  lastCheckpointAtMs?: number | null;
  nowMs?: number;
}

export interface AutosaveDeckOutcome {
  version: number;
  updatedAt: string;
  idempotent: boolean;
  checkpointCreated: boolean;
}

export class AutosaveService {
  constructor(
    private readonly decks: DeckRepository,
    private readonly revisions: RevisionRepository,
    private readonly maxRevisions = MAX_REVISIONS_PER_DECK,
    private readonly autoCheckpointIntervalMs = AUTO_CHECKPOINT_INTERVAL_MS,
  ) {}

  async loadDeck(userId: string, deckId: string): Promise<Result<VersionedDeck, AppError>> {
    return this.decks.loadDeck(userId, deckId);
  }

  async saveDeck(input: AutosaveDeckInput): Promise<Result<AutosaveDeckOutcome, AppError>> {
    if (!input.deck?.id || !Array.isArray(input.deck.slides) || input.deck.slides.length === 0) {
      return err("VALIDATION_ERROR", "Deck must contain at least one slide.");
    }
    if (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 1) {
      return err("VALIDATION_ERROR", "Expected deck version must be a positive integer.");
    }

    const saved = await this.decks.saveDeckV2({
      userId: input.userId,
      deck: input.deck,
      expectedVersion: input.expectedVersion,
      mutationId: input.mutationId,
    });
    if (!saved.ok) return saved;

    let checkpointCreated = false;
    const nowMs = input.nowMs ?? Date.now();
    const shouldCheckpoint =
      !saved.value.idempotent &&
      (input.lastCheckpointAtMs == null || nowMs - input.lastCheckpointAtMs >= this.autoCheckpointIntervalMs);

    if (shouldCheckpoint) {
      const cp = await this.createCheckpoint({
        userId: input.userId,
        deck: input.deck,
        version: saved.value.version,
        reason: "auto",
      });
      checkpointCreated = cp.ok;
    }

    return ok({
      version: saved.value.version,
      updatedAt: saved.value.updatedAt,
      idempotent: saved.value.idempotent,
      checkpointCreated,
    });
  }

  async createCheckpoint(input: {
    userId: string;
    deck: EditorDeck;
    version: number;
    reason: RevisionReason;
  }): Promise<Result<DeckRevision, AppError>> {
    const created = await this.revisions.createRevision({
      userId: input.userId,
      deckId: input.deck.id,
      version: Math.max(1, input.version),
      reason: input.reason,
      title: input.deck.title,
      slides: input.deck.slides,
    });
    if (!created.ok) return created;

    await this.revisions.pruneRevisions(input.userId, input.deck.id, this.maxRevisions);
    return created;
  }

  async listRevisions(userId: string, deckId: string, limit = this.maxRevisions): Promise<Result<DeckRevision[], AppError>> {
    return this.revisions.listRevisions(userId, deckId, Math.min(limit, this.maxRevisions));
  }

  async restoreRevision(input: {
    userId: string;
    deckId: string;
    revisionId: string;
    expectedVersion: number;
    currentTheme?: EditorDeck["theme"];
    mutationId?: string;
  }): Promise<Result<{ deck: EditorDeck; version: number; updatedAt: string }, AppError>> {
    const rev = await this.revisions.getRevision(input.userId, input.revisionId);
    if (!rev.ok) return rev;
    if (rev.value.deckId !== input.deckId) {
      return err("NOT_FOUND", "That revision does not belong to this deck.");
    }

    const restoredDeck: EditorDeck = {
      id: input.deckId,
      title: rev.value.title,
      theme: input.currentTheme,
      slides: rev.value.slides,
    };

    const saved = await this.decks.saveDeckV2({
      userId: input.userId,
      deck: restoredDeck,
      expectedVersion: input.expectedVersion,
      mutationId: input.mutationId ?? `restore:${input.revisionId}:${input.expectedVersion}`,
    });
    if (!saved.ok) return saved;

    await this.createCheckpoint({
      userId: input.userId,
      deck: restoredDeck,
      version: saved.value.version,
      reason: "manual",
    });

    return ok({
      deck: restoredDeck,
      version: saved.value.version,
      updatedAt: saved.value.updatedAt,
    });
  }

  async saveAsCopy(userId: string, deck: EditorDeck, newTitle: string): Promise<Result<VersionedDeck, AppError>> {
    if (!this.decks.saveAsCopy) {
      return err("INTERNAL_ERROR", "Save as copy is not supported by this repository.");
    }
    const cleanTitle = newTitle.trim() || `${deck.title} (Copy)`;
    return this.decks.saveAsCopy(userId, deck, cleanTitle);
  }
}
