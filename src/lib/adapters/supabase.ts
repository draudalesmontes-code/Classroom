import "server-only";

import { err, ok, type AppError, type Result } from "@/lib/domain/result";
import type { EditorDeck, EditorSlide, ImagePick, SlideElement } from "@/lib/editor/types";
import type { AnimationStep } from "@/lib/editor/animations";
import type { AssetStorage, StoredAsset, UploadAssetInput } from "@/lib/ports/asset-storage";
import type { DeckRepository, SaveDeckInput, SaveDeckOutcome, VersionedDeck } from "@/lib/ports/deck-repository";
import type { QuotaRepository, QuotaReservation, ReserveQuotaInput } from "@/lib/ports/quota-repository";
import type { CreateRevisionInput, DeckRevision, RevisionReason, RevisionRepository } from "@/lib/ports/revision-repository";
import type {
  StyleSampleType,
  TeacherPreferences,
  TeacherProfile,
  TeacherProfileRepository,
  UpsertTeacherProfileInput,
} from "@/lib/ports/teacher-profile-repository";
import { createClient } from "@/lib/supabase/server";

const ASSETS_BUCKET = "homeroom_assets";

type StoredElement = SlideElement & {
  design?: {
    theme?: EditorDeck["theme"];
    layout?: EditorSlide["layout"];
  };
};

function encodeSlidesForRpc(deck: EditorDeck) {
  return deck.slides.map((slide) => ({
    ...slide,
    elements: slide.elements.map((element, index) =>
      index
        ? element
        : {
            ...element,
            design: { theme: deck.theme, layout: slide.layout },
          },
    ),
  }));
}

async function getAuthedClient(expectedUserId: string) {
  const db = await createClient();
  if (!db) return null;
  const { data, error } = await db.auth.getUser();
  if (error || !data.user || data.user.id !== expectedUserId) {
    return null;
  }
  return db;
}

export class SupabaseDeckRepository implements DeckRepository {
  async loadDeck(userId: string, deckId: string): Promise<Result<VersionedDeck, AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to load this deck.");

    const { data: deckRow, error: deckErr } = await db
      .from("decks")
      .select("id, title, version, updated_at")
      .eq("id", deckId)
      .eq("user_id", userId)
      .maybeSingle();

    if (deckErr) return err("INTERNAL_ERROR", "Could not load deck metadata.");
    if (!deckRow) return err("NOT_FOUND", "Deck not found.");

    const { data: slideRows, error: slidesErr } = await db
      .from("slides")
      .select(
        `
        id, position, locked, marked, title, bullets, speaker_notes, elements,
        image:slide_images(url,alt,description,sourceKind:source_kind,sourceLine:source_line,license,creator,landingUrl:landing_url),
        animations:slide_animations(position,elementId:element_id,effect,start,direction,durationMs:duration_ms),
        citations:citations(id,chunkId:chunk_id,target,targetIndex:target_index,claim)
      `,
      )
      .eq("deck_id", deckId)
      .order("position", { ascending: true });

    if (slidesErr || !slideRows) return err("INTERNAL_ERROR", "Could not load deck slides.");

    type RawSlide = {
      id: string;
      position: number;
      locked: boolean;
      marked: boolean;
      title: string;
      bullets: unknown;
      speaker_notes: string;
      elements: StoredElement[] | null;
      image: ImagePick | ImagePick[] | null;
      animations: (AnimationStep & { position: number })[];
      citations: { id: string; chunkId: string; target: "title" | "bullet" | "notes"; targetIndex: number; claim: string }[];
    };

    const typedRows = slideRows as unknown as RawSlide[];
    const theme = typedRows[0]?.elements?.[0]?.design?.theme;
    const slides: EditorSlide[] = typedRows.map((row) => ({
      id: row.id,
      position: row.position,
      locked: Boolean(row.locked),
      marked: Boolean(row.marked),
      notes: row.speaker_notes ?? "",
      layout: row.elements?.[0]?.design?.layout,
      elements: (row.elements ?? []).map(({ design: _design, ...el }) => el),
      image: Array.isArray(row.image) ? row.image[0] : (row.image ?? undefined),
      animations: (row.animations ?? []).sort((a, b) => a.position - b.position),
      citations: (row.citations ?? []).map((c) => ({
        chunkId: c.chunkId,
        target: c.target,
        targetIndex: c.targetIndex,
        claim: c.claim,
        labelTitle: "",
        kind: "text",
        url: null,
        filename: null,
        pageNumber: null,
        chunkIndex: 0,
      })),
    }));

    return ok({
      deck: { id: String(deckRow.id), title: String(deckRow.title), theme, slides },
      version: Number(deckRow.version ?? 1),
      updatedAt: String(deckRow.updated_at ?? new Date().toISOString()),
    });
  }

  async saveDeckV2(input: SaveDeckInput): Promise<Result<SaveDeckOutcome, AppError>> {
    const db = await getAuthedClient(input.userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to save this deck.");

    const { data, error } = await db.rpc("save_editor_deck_v2", {
      p_deck_id: input.deck.id,
      p_expected_version: input.expectedVersion,
      p_slides: encodeSlidesForRpc(input.deck),
      p_title: input.deck.title,
      p_mutation_id: input.mutationId ?? null,
    });

    if (error) {
      return err("INTERNAL_ERROR", "Could not save deck changes.", { dbError: error.message });
    }

    const payload = (data ?? {}) as {
      ok?: boolean;
      code?: string;
      version?: number;
      currentVersion?: number;
      updatedAt?: string;
      idempotent?: boolean;
    };

    if (!payload.ok) {
      if (payload.code === "VERSION_CONFLICT") {
        return err("VERSION_CONFLICT", "This deck was updated in another tab or session.", {
          currentVersion: payload.currentVersion,
          updatedAt: payload.updatedAt,
        });
      }
      if (payload.code === "NOT_FOUND") {
        return err("NOT_FOUND", "Deck not found.");
      }
      return err("INTERNAL_ERROR", "Could not save deck changes.");
    }

    return ok({
      version: Number(payload.version ?? input.expectedVersion + 1),
      updatedAt: String(payload.updatedAt ?? new Date().toISOString()),
      idempotent: Boolean(payload.idempotent),
    });
  }
}

export class SupabaseRevisionRepository implements RevisionRepository {
  async createRevision(input: CreateRevisionInput): Promise<Result<DeckRevision, AppError>> {
    const db = await getAuthedClient(input.userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to save a revision.");

    const { data, error } = await db
      .from("deck_revisions")
      .insert({
        deck_id: input.deckId,
        user_id: input.userId,
        version: input.version,
        reason: input.reason,
        title: input.title,
        slides: input.slides,
      })
      .select("id, deck_id, user_id, version, reason, title, slides, created_at")
      .single();

    if (error || !data) return err("INTERNAL_ERROR", "Could not save deck revision.");
    return ok(mapRevisionRow(data));
  }

  async listRevisions(userId: string, deckId: string, limit = 25): Promise<Result<DeckRevision[], AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to view revision history.");

    const { data, error } = await db
      .from("deck_revisions")
      .select("id, deck_id, user_id, version, reason, title, slides, created_at")
      .eq("deck_id", deckId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !data) return err("INTERNAL_ERROR", "Could not load revision history.");
    return ok(data.map(mapRevisionRow));
  }

  async getRevision(userId: string, revisionId: string): Promise<Result<DeckRevision, AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to restore a revision.");

    const { data, error } = await db
      .from("deck_revisions")
      .select("id, deck_id, user_id, version, reason, title, slides, created_at")
      .eq("id", revisionId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) return err("INTERNAL_ERROR", "Could not load revision.");
    if (!data) return err("NOT_FOUND", "Revision not found.");
    return ok(mapRevisionRow(data));
  }

  async pruneRevisions(userId: string, deckId: string, keepLatest: number): Promise<Result<number, AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to manage revisions.");

    const { data, error } = await db
      .from("deck_revisions")
      .select("id")
      .eq("deck_id", deckId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error || !data) return err("INTERNAL_ERROR", "Could not prune revisions.");
    const staleIds = data.slice(keepLatest).map((r: { id: unknown }) => String(r.id));
    if (!staleIds.length) return ok(0);

    const { error: delErr } = await db
      .from("deck_revisions")
      .delete()
      .in("id", staleIds)
      .eq("user_id", userId);

    if (delErr) return err("INTERNAL_ERROR", "Could not prune old revisions.");
    return ok(staleIds.length);
  }
}

function mapRevisionRow(row: Record<string, unknown>): DeckRevision {
  return {
    id: String(row.id),
    deckId: String(row.deck_id),
    userId: String(row.user_id),
    version: Number(row.version),
    reason: row.reason as RevisionReason,
    title: String(row.title),
    slides: (Array.isArray(row.slides) ? row.slides : []) as EditorSlide[],
    createdAt: String(row.created_at),
  };
}

export class SupabaseTeacherProfileRepository implements TeacherProfileRepository {
  async getProfile(userId: string): Promise<Result<TeacherProfile | null, AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to load your profile.");

    const { data, error } = await db
      .from("teacher_profiles")
      .select("user_id, style_summary, style_sample_name, style_sample_type, preferences, updated_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) return err("INTERNAL_ERROR", "Could not load teacher profile.");
    if (!data) return ok(null);
    return ok(mapProfileRow(data));
  }

  async upsertProfile(input: UpsertTeacherProfileInput): Promise<Result<TeacherProfile, AppError>> {
    const db = await getAuthedClient(input.userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to save your profile.");

    const existing = await this.getProfile(input.userId);
    const cur = existing.ok ? existing.value : null;

    const payload = {
      user_id: input.userId,
      style_summary: input.styleSummary !== undefined ? input.styleSummary : (cur?.styleSummary ?? null),
      style_sample_name: input.styleSampleName !== undefined ? input.styleSampleName : (cur?.styleSampleName ?? null),
      style_sample_type: input.styleSampleType !== undefined ? input.styleSampleType : (cur?.styleSampleType ?? null),
      preferences: input.preferences ? { ...(cur?.preferences ?? {}), ...input.preferences } : (cur?.preferences ?? {}),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await db
      .from("teacher_profiles")
      .upsert(payload, { onConflict: "user_id" })
      .select("user_id, style_summary, style_sample_name, style_sample_type, preferences, updated_at")
      .single();

    if (error || !data) return err("INTERNAL_ERROR", "Could not save teacher profile.");
    return ok(mapProfileRow(data));
  }
}

function mapProfileRow(row: Record<string, unknown>): TeacherProfile {
  return {
    userId: String(row.user_id),
    styleSummary: row.style_summary ? String(row.style_summary) : null,
    styleSampleName: row.style_sample_name ? String(row.style_sample_name) : null,
    styleSampleType: (row.style_sample_type as StyleSampleType | null) ?? null,
    preferences: ((row.preferences ?? {}) as TeacherPreferences),
    updatedAt: String(row.updated_at),
  };
}

export class SupabaseQuotaRepository implements QuotaRepository {
  async reserve(input: ReserveQuotaInput): Promise<Result<QuotaReservation, AppError>> {
    const db = await getAuthedClient(input.userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to run AI actions.");

    const { data, error } = await db.rpc("reserve_ai_quota", {
      p_user_id: input.userId,
      p_kind: input.kind,
      p_amount: input.amount,
      p_cap: input.cap,
      p_window_start: input.windowStartIso,
      p_idempotency_key: input.idempotencyKey,
    });

    if (error) return err("INTERNAL_ERROR", "Could not reserve AI quota.");
    const payload = (data ?? {}) as {
      ok?: boolean;
      code?: string;
      reservationId?: string;
      status?: "reserved" | "committed" | "released";
      used?: number;
      cap?: number;
      idempotent?: boolean;
    };

    if (!payload.ok) {
      if (payload.code === "QUOTA_EXCEEDED") {
        return err(
          "QUOTA_EXCEEDED",
          input.kind === "image"
            ? "You reached your monthly AI image limit."
            : "Today's AI spending limit has been reached. Try again tomorrow.",
          { used: payload.used, cap: payload.cap, kind: input.kind },
        );
      }
      if (payload.code === "UNAUTHORIZED") return err("UNAUTHORIZED", "Sign in to run AI actions.");
      return err("VALIDATION_ERROR", "Invalid quota reservation request.");
    }

    return ok({
      reservationId: String(payload.reservationId),
      status: payload.status ?? "reserved",
      used: payload.used,
      cap: payload.cap,
      idempotent: Boolean(payload.idempotent),
    });
  }

  async commit(userId: string, reservationId: string, actualAmount?: number): Promise<Result<void, AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to settle AI quota.");

    const { data, error } = await db.rpc("commit_ai_quota", {
      p_reservation_id: reservationId,
      p_actual_amount: actualAmount ?? null,
    });
    if (error || !(data as { ok?: boolean } | null)?.ok) {
      return err("INTERNAL_ERROR", "Could not commit AI quota reservation.");
    }
    return ok(undefined);
  }

  async release(userId: string, reservationId: string): Promise<Result<void, AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to release AI quota.");

    const { data, error } = await db.rpc("release_ai_quota", {
      p_reservation_id: reservationId,
    });
    if (error || !(data as { ok?: boolean } | null)?.ok) {
      return err("INTERNAL_ERROR", "Could not release AI quota reservation.");
    }
    return ok(undefined);
  }
}

export class SupabaseAssetStorage implements AssetStorage {
  async upload(input: UploadAssetInput): Promise<Result<StoredAsset, AppError>> {
    const db = await getAuthedClient(input.userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to upload assets.");

    const ext = input.mimeType === "image/png" ? "png" : input.mimeType === "image/webp" ? "webp" : "jpg";
    const safeDeck = input.deckId ? input.deckId.replace(/[^a-zA-Z0-9_-]/g, "") : "general";
    const path = `${input.userId}/${safeDeck}/${crypto.randomUUID()}.${ext}`;

    const { error } = await db.storage
      .from(ASSETS_BUCKET)
      .upload(path, input.bytes, { contentType: input.mimeType, upsert: false });

    if (error) {
      return err("STORAGE_ERROR", "Could not upload image asset.", { storageError: error.message });
    }

    const signed = await this.createSignedUrl(input.userId, path, 60 * 60 * 24);
    if (!signed.ok) return signed;

    return ok({
      path,
      url: signed.value,
      mimeType: input.mimeType,
      bytes: input.bytes.byteLength,
    });
  }

  async createSignedUrl(userId: string, path: string, expiresInSeconds = 3600): Promise<Result<string, AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to view assets.");

    if (!path.startsWith(`${userId}/`)) {
      return err("UNAUTHORIZED", "You do not have access to this asset.");
    }

    const { data, error } = await db.storage.from(ASSETS_BUCKET).createSignedUrl(path, expiresInSeconds);
    if (error || !data?.signedUrl) {
      return err("STORAGE_ERROR", "Could not create signed URL for asset.");
    }
    return ok(data.signedUrl);
  }

  async remove(userId: string, paths: string[]): Promise<Result<void, AppError>> {
    const db = await getAuthedClient(userId);
    if (!db) return err("UNAUTHORIZED", "Sign in to delete assets.");

    const owned = paths.filter((p) => p.startsWith(`${userId}/`));
    if (!owned.length) return ok(undefined);

    const { error } = await db.storage.from(ASSETS_BUCKET).remove(owned);
    if (error) return err("STORAGE_ERROR", "Could not delete stored assets.");
    return ok(undefined);
  }
}
