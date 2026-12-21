import { err, ok, type AppError, type Result } from "@/lib/domain/result";
import type { EditorDeck } from "@/lib/editor/types";
import type { KeyValueStorage } from "@/lib/domain/autosave-controller";
import type { AssetStorage, StoredAsset, UploadAssetInput } from "@/lib/ports/asset-storage";
import type { DeckRepository, SaveDeckInput, SaveDeckOutcome, VersionedDeck } from "@/lib/ports/deck-repository";
import type { QuotaKind, QuotaRepository, QuotaReservation, QuotaStatus, ReserveQuotaInput } from "@/lib/ports/quota-repository";
import type { CreateRevisionInput, DeckRevision, RevisionRepository } from "@/lib/ports/revision-repository";
import type {
  TeacherProfile,
  TeacherProfileRepository,
  UpsertTeacherProfileInput,
} from "@/lib/ports/teacher-profile-repository";

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class InMemoryKeyValueStorage implements KeyValueStorage {
  private readonly store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

interface StoredDeckRecord {
  userId: string;
  deck: EditorDeck;
  version: number;
  updatedAt: string;
  lastMutationId: string | null;
}

export class InMemoryDeckRepository implements DeckRepository {
  private readonly decks = new Map<string, StoredDeckRecord>();

  seed(userId: string, deck: EditorDeck, version = 1): VersionedDeck {
    const updatedAt = new Date().toISOString();
    this.decks.set(deck.id, { userId, deck: clone(deck), version, updatedAt, lastMutationId: null });
    return { deck: clone(deck), version, updatedAt };
  }

  async loadDeck(userId: string, deckId: string): Promise<Result<VersionedDeck, AppError>> {
    const row = this.decks.get(deckId);
    if (!row || row.userId !== userId) {
      return err("NOT_FOUND", "Deck not found.");
    }
    return ok({ deck: clone(row.deck), version: row.version, updatedAt: row.updatedAt });
  }

  async saveDeckV2(input: SaveDeckInput): Promise<Result<SaveDeckOutcome, AppError>> {
    const row = this.decks.get(input.deck.id);
    if (!row || row.userId !== input.userId) {
      return err("NOT_FOUND", "Deck not found.");
    }

    const cleanMutation = input.mutationId?.trim() || null;
    if (cleanMutation && row.lastMutationId === cleanMutation) {
      return ok({ version: row.version, updatedAt: row.updatedAt, idempotent: true });
    }

    if (row.version !== input.expectedVersion) {
      return err("VERSION_CONFLICT", "This deck was updated elsewhere. Reload the latest version or save a copy.", {
        currentVersion: row.version,
        expectedVersion: input.expectedVersion,
        updatedAt: row.updatedAt,
      });
    }

    row.deck = clone(input.deck);
    row.version += 1;
    row.updatedAt = new Date().toISOString();
    if (cleanMutation) row.lastMutationId = cleanMutation;

    return ok({ version: row.version, updatedAt: row.updatedAt, idempotent: false });
  }

  async saveAsCopy(userId: string, deck: EditorDeck, newTitle: string): Promise<Result<VersionedDeck, AppError>> {
    const copyId = crypto.randomUUID();
    const copyDeck: EditorDeck = { ...clone(deck), id: copyId, title: newTitle };
    const seeded = this.seed(userId, copyDeck, 1);
    return ok(seeded);
  }
}

export class InMemoryRevisionRepository implements RevisionRepository {
  private readonly items: DeckRevision[] = [];

  async createRevision(input: CreateRevisionInput): Promise<Result<DeckRevision, AppError>> {
    const rev: DeckRevision = {
      id: crypto.randomUUID(),
      deckId: input.deckId,
      userId: input.userId,
      version: input.version,
      reason: input.reason,
      title: input.title,
      slides: clone(input.slides),
      createdAt: new Date().toISOString(),
    };
    this.items.unshift(rev);
    return ok(clone(rev));
  }

  async listRevisions(userId: string, deckId: string, limit = 25): Promise<Result<DeckRevision[], AppError>> {
    const matches = this.items
      .filter((r) => r.userId === userId && r.deckId === deckId)
      .slice(0, limit)
      .map(clone);
    return ok(matches);
  }

  async getRevision(userId: string, revisionId: string): Promise<Result<DeckRevision, AppError>> {
    const match = this.items.find((r) => r.userId === userId && r.id === revisionId);
    if (!match) return err("NOT_FOUND", "Revision not found.");
    return ok(clone(match));
  }

  async pruneRevisions(userId: string, deckId: string, keepLatest: number): Promise<Result<number, AppError>> {
    let seen = 0;
    let removed = 0;
    for (let i = 0; i < this.items.length; ) {
      const item = this.items[i]!;
      if (item.userId === userId && item.deckId === deckId) {
        seen += 1;
        if (seen > keepLatest) {
          this.items.splice(i, 1);
          removed += 1;
          continue;
        }
      }
      i += 1;
    }
    return ok(removed);
  }
}

export class InMemoryTeacherProfileRepository implements TeacherProfileRepository {
  private readonly profiles = new Map<string, TeacherProfile>();

  async getProfile(userId: string): Promise<Result<TeacherProfile | null, AppError>> {
    const found = this.profiles.get(userId);
    return ok(found ? clone(found) : null);
  }

  async upsertProfile(input: UpsertTeacherProfileInput): Promise<Result<TeacherProfile, AppError>> {
    const existing = this.profiles.get(input.userId);
    const next: TeacherProfile = {
      userId: input.userId,
      styleSummary: input.styleSummary !== undefined ? input.styleSummary : (existing?.styleSummary ?? null),
      styleSampleName: input.styleSampleName !== undefined ? input.styleSampleName : (existing?.styleSampleName ?? null),
      styleSampleType: input.styleSampleType !== undefined ? input.styleSampleType : (existing?.styleSampleType ?? null),
      preferences: input.preferences
        ? { ...(existing?.preferences ?? {}), ...input.preferences }
        : { ...(existing?.preferences ?? {}) },
      updatedAt: new Date().toISOString(),
    };
    this.profiles.set(input.userId, next);
    return ok(clone(next));
  }
}

interface StoredReservation {
  id: string;
  userId: string;
  kind: QuotaKind;
  amount: number;
  status: QuotaStatus;
  idempotencyKey: string;
  createdAtMs: number;
  settledAtMs: number | null;
}

export class InMemoryQuotaRepository implements QuotaRepository {
  private readonly rows: StoredReservation[] = [];

  constructor(private readonly nowMs: () => number = () => Date.now()) {}

  async reserve(input: ReserveQuotaInput): Promise<Result<QuotaReservation, AppError>> {
    const existing = this.rows.find(
      (r) => r.userId === input.userId && r.idempotencyKey === input.idempotencyKey,
    );
    if (existing) {
      return ok({ reservationId: existing.id, status: existing.status, idempotent: true });
    }

    const windowStartMs = Date.parse(input.windowStartIso);
    const used = this.rows
      .filter(
        (r) =>
          r.userId === input.userId &&
          r.kind === input.kind &&
          (r.status === "reserved" || r.status === "committed") &&
          r.createdAtMs >= windowStartMs,
      )
      .reduce((sum, r) => sum + r.amount, 0);

    if (used + input.amount > input.cap) {
      return err("QUOTA_EXCEEDED", "Daily or monthly AI quota exceeded.", {
        kind: input.kind,
        used,
        cap: input.cap,
      });
    }

    const row: StoredReservation = {
      id: crypto.randomUUID(),
      userId: input.userId,
      kind: input.kind,
      amount: input.amount,
      status: "reserved",
      idempotencyKey: input.idempotencyKey,
      createdAtMs: this.nowMs(),
      settledAtMs: null,
    };
    this.rows.push(row);

    return ok({
      reservationId: row.id,
      status: "reserved",
      used: used + input.amount,
      cap: input.cap,
      idempotent: false,
    });
  }

  async commit(userId: string, reservationId: string, actualAmount?: number): Promise<Result<void, AppError>> {
    const row = this.rows.find((r) => r.id === reservationId && r.userId === userId);
    if (!row) return err("NOT_FOUND", "Quota reservation not found.");
    if (row.status === "committed") return ok(undefined);
    if (row.status === "released") return err("VALIDATION_ERROR", "Cannot commit a released reservation.");
    row.status = "committed";
    if (typeof actualAmount === "number" && actualAmount > 0) row.amount = actualAmount;
    row.settledAtMs = this.nowMs();
    return ok(undefined);
  }

  async release(userId: string, reservationId: string): Promise<Result<void, AppError>> {
    const row = this.rows.find((r) => r.id === reservationId && r.userId === userId);
    if (!row) return err("NOT_FOUND", "Quota reservation not found.");
    if (row.status === "released") return ok(undefined);
    if (row.status === "committed") return err("VALIDATION_ERROR", "Cannot release a committed reservation.");
    row.status = "released";
    row.settledAtMs = this.nowMs();
    return ok(undefined);
  }

  getActiveTotal(userId: string, kind: QuotaKind): number {
    return this.rows
      .filter((r) => r.userId === userId && r.kind === kind && (r.status === "reserved" || r.status === "committed"))
      .reduce((sum, r) => sum + r.amount, 0);
  }
}

export class InMemoryAssetStorage implements AssetStorage {
  private readonly files = new Map<string, { userId: string; mimeType: string; bytes: Uint8Array }>();

  async upload(input: UploadAssetInput): Promise<Result<StoredAsset, AppError>> {
    const ext = input.mimeType === "image/png" ? "png" : input.mimeType === "image/webp" ? "webp" : "jpg";
    const folder = input.deckId ? `${input.userId}/${input.deckId}` : input.userId;
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    this.files.set(path, { userId: input.userId, mimeType: input.mimeType, bytes: new Uint8Array(input.bytes) });
    return ok({
      path,
      url: `https://assets.local.test/signed/${encodeURIComponent(path)}`,
      mimeType: input.mimeType,
      bytes: input.bytes.byteLength,
    });
  }

  async createSignedUrl(userId: string, path: string): Promise<Result<string, AppError>> {
    const entry = this.files.get(path);
    if (!entry || entry.userId !== userId) {
      return err("NOT_FOUND", "Asset not found.");
    }
    return ok(`https://assets.local.test/signed/${encodeURIComponent(path)}`);
  }

  async remove(userId: string, paths: string[]): Promise<Result<void, AppError>> {
    for (const p of paths) {
      const entry = this.files.get(p);
      if (entry && entry.userId === userId) this.files.delete(p);
    }
    return ok(undefined);
  }

  has(path: string): boolean {
    return this.files.has(path);
  }
}
