import type { SaveTransportInput, SaveTransportOutcome } from "@/lib/domain/autosave-controller";
import { err, ok, type AppError, type Result } from "@/lib/domain/result";
import type { EditorDeck } from "@/lib/editor/types";
import { persist } from "./editor-actions";

export interface EditorStore {
  load(): EditorDeck;
  save(deck: EditorDeck): Promise<boolean>;
  saveV2?(input: SaveTransportInput): Promise<Result<SaveTransportOutcome, AppError>>;
}

export class LocalStore implements EditorStore {
  private version = 1;

  constructor(
    private seed: EditorDeck,
    private seeded: boolean,
  ) {}

  load() {
    if (!this.seeded)
      try {
        const deck = JSON.parse(localStorage.getItem("homeroom:demo") || "null");
        if (deck?.slides?.length) return deck as EditorDeck;
      } catch {}
    return this.seed;
  }

  async save(deck: EditorDeck) {
    localStorage.setItem("homeroom:demo", JSON.stringify(deck));
    return true;
  }

  async saveV2(input: SaveTransportInput): Promise<Result<SaveTransportOutcome, AppError>> {
    try {
      localStorage.setItem("homeroom:demo", JSON.stringify(input.deck));
      this.version = Math.max(this.version, input.expectedVersion) + 1;
      return ok({ version: this.version, updatedAt: new Date().toISOString(), idempotent: false });
    } catch {
      return err("STORAGE_ERROR", "Could not save locally.");
    }
  }
}

export class SupabaseStore implements EditorStore {
  constructor(private initial: EditorDeck) {}

  load() {
    return this.initial;
  }

  async save(deck: EditorDeck) {
    const res = await persist(deck);
    return res.ok;
  }

  async saveV2(input: SaveTransportInput): Promise<Result<SaveTransportOutcome, AppError>> {
    try {
      const response = await fetch(`/api/decks/${encodeURIComponent(input.deck.id)}/autosave`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: Boolean(input.keepalive),
        body: JSON.stringify({
          deck: input.deck,
          expectedVersion: input.expectedVersion,
          mutationId: input.mutationId,
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        const apiErr = json?.error as AppError | undefined;
        return err(
          apiErr?.code ?? (response.status === 409 ? "VERSION_CONFLICT" : "INTERNAL_ERROR"),
          apiErr?.message ?? "Could not save deck changes.",
          apiErr?.details,
        );
      }
      return ok({
        version: Number(json?.version ?? input.expectedVersion + 1),
        updatedAt: String(json?.updatedAt ?? new Date().toISOString()),
        idempotent: Boolean(json?.idempotent),
      });
    } catch (error) {
      return err("INTERNAL_ERROR", error instanceof Error ? error.message : "Network error while saving.");
    }
  }
}
