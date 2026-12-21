import { err, ok, type AppError, type Result } from "@/lib/domain/result";
import type { KeyValueStorage } from "@/lib/domain/autosave-controller";
import type { AssetStorage, StoredAsset, UploadAssetInput } from "@/lib/ports/asset-storage";
import type { CreateRevisionInput, DeckRevision, RevisionRepository } from "@/lib/ports/revision-repository";
import type {
  TeacherProfile,
  TeacherProfileRepository,
  UpsertTeacherProfileInput,
} from "@/lib/ports/teacher-profile-repository";

const PROFILE_KEY = "homeroom:demo:teacher-profile:v1";
const REVISIONS_PREFIX = "homeroom:demo:revisions:v1:";

function defaultStorage(): KeyValueStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export class LocalTeacherProfileRepository implements TeacherProfileRepository {
  constructor(private readonly storage: KeyValueStorage | null = defaultStorage()) {}

  async getProfile(userId: string): Promise<Result<TeacherProfile | null, AppError>> {
    if (!this.storage) return ok(null);
    try {
      const raw = this.storage.getItem(PROFILE_KEY);
      if (!raw) return ok(null);
      const parsed = JSON.parse(raw) as TeacherProfile;
      if (!parsed || typeof parsed !== "object") return ok(null);
      return ok({ ...parsed, userId });
    } catch {
      return ok(null);
    }
  }

  async upsertProfile(input: UpsertTeacherProfileInput): Promise<Result<TeacherProfile, AppError>> {
    const cur = await this.getProfile(input.userId);
    const existing = cur.ok ? cur.value : null;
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
    try {
      this.storage?.setItem(PROFILE_KEY, JSON.stringify(next));
    } catch {
      return err("STORAGE_ERROR", "Could not save profile to local browser storage.");
    }
    return ok(next);
  }
}

export class LocalRevisionRepository implements RevisionRepository {
  constructor(private readonly storage: KeyValueStorage | null = defaultStorage()) {}

  private readList(deckId: string): DeckRevision[] {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(REVISIONS_PREFIX + deckId);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as DeckRevision[]) : [];
    } catch {
      return [];
    }
  }

  private writeList(deckId: string, list: DeckRevision[]): void {
    try {
      this.storage?.setItem(REVISIONS_PREFIX + deckId, JSON.stringify(list));
    } catch {
      // Best-effort local storage
    }
  }

  async createRevision(input: CreateRevisionInput): Promise<Result<DeckRevision, AppError>> {
    const list = this.readList(input.deckId);
    const rev: DeckRevision = {
      id: crypto.randomUUID(),
      deckId: input.deckId,
      userId: input.userId,
      version: input.version,
      reason: input.reason,
      title: input.title,
      slides: structuredClone(input.slides),
      createdAt: new Date().toISOString(),
    };
    list.unshift(rev);
    this.writeList(input.deckId, list);
    return ok(rev);
  }

  async listRevisions(_userId: string, deckId: string, limit = 25): Promise<Result<DeckRevision[], AppError>> {
    return ok(this.readList(deckId).slice(0, limit));
  }

  async getRevision(_userId: string, revisionId: string): Promise<Result<DeckRevision, AppError>> {
    if (!this.storage) return err("NOT_FOUND", "Revision not found.");
    // Local demo revisions are keyed per deck; scan if needed via window.localStorage.
    if (typeof window !== "undefined") {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key?.startsWith(REVISIONS_PREFIX)) continue;
        const deckId = key.slice(REVISIONS_PREFIX.length);
        const found = this.readList(deckId).find((r) => r.id === revisionId);
        if (found) return ok(found);
      }
    }
    return err("NOT_FOUND", "Revision not found.");
  }

  async pruneRevisions(_userId: string, deckId: string, keepLatest: number): Promise<Result<number, AppError>> {
    const list = this.readList(deckId);
    if (list.length <= keepLatest) return ok(0);
    const removed = list.length - keepLatest;
    this.writeList(deckId, list.slice(0, keepLatest));
    return ok(removed);
  }
}

export class LocalAssetStorage implements AssetStorage {
  async upload(input: UploadAssetInput): Promise<Result<StoredAsset, AppError>> {
    const base64 = Buffer.from(input.bytes).toString("base64");
    const url = `data:${input.mimeType};base64,${base64}`;
    return ok({
      path: `local:${crypto.randomUUID()}`,
      url,
      mimeType: input.mimeType,
      bytes: input.bytes.byteLength,
    });
  }

  async createSignedUrl(_userId: string, path: string): Promise<Result<string, AppError>> {
    return ok(path);
  }

  async remove(): Promise<Result<void, AppError>> {
    return ok(undefined);
  }
}
