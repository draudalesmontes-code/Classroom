import "server-only";

import { textElements, type DocumentImage, type EditorDeck, type ImagePick, type SlideElement, type DeckThemeId } from "./editor/types";
import { extractPdfImages } from "./sources/pdf-images";
import type { AnimationStep } from "./editor/animations";
import { imageAllowance } from "./editor/images";

import type { SupabaseClient } from "@supabase/supabase-js";
import { UserError } from "./errors";
import { readLessonContext, isLessonContextEmpty, lessonContextSchema, type LessonContext } from "./lesson-context";
import type { OutlineInput, SlideInput } from "./forms";
import { asNumber, asStrings } from "./labels";
import { createClient } from "./supabase/server";
import type { SourceChunkInput, SourceKind, UsageEvent } from "./ai/types";

export type PlanRecord = {
  id: string;
  title: string;
  dayCount: number;
  status: string;
  error: string | null;
  updatedAt: string;
  sectionId: string | null;
};

export type PlanSummary = PlanRecord & { sourceCount: number; deckCount: number };

export type SourceRecord = {
  id: string;
  kind: SourceKind;
  title: string;
  url: string | null;
  filename: string | null;
  position: number;
};

export type OutlinePointRecord = { id: string; text: string };
export type OutlineDayRecord = {
  id: string;
  dayIndex: number;
  title: string;
  objectives: string;
  points: OutlinePointRecord[];
};

export type DeckLink = { planId: string; dayIndex: number; title: string; slideCount?: number; theme?: DeckThemeId; coverTitle?: string; coverSubtitle?: string };

export type CitationRecord = {
  target: "title" | "bullet" | "notes";
  targetIndex: number;
  chunkId: string;
  claim: string;
  labelTitle: string;
  kind: string;
  url: string | null;
  filename: string | null;
  pageNumber: number | null;
  chunkIndex: number;
};

export type SlideRecord = {
  id: string;
  position: number;
  title: string;
  bullets: string[];
  notes: string;
  citations: CitationRecord[];
};

export type DeckRecord = {
  id: string;
  dayIndex: number;
  title: string;
  slides: SlideRecord[];
};

type PlanRow = {
  id: string;
  title: string | null;
  day_count: number | string;
  status: string;
  error: string | null;
  updated_at: string;
  section_id?: string | null;
};

const SAFE_RPC = [
  "That plan was not found.",
  "The outline was already saved. Refresh the page.",
  "This outline is already locked in.",
  "That slide was not found.",
  "That file path is not yours.",
  "Sign in to use Homeroom.",
  "Choose between 1 and 5 days.",
];

async function userClient(userId: string): Promise<SupabaseClient> {
  const supabase = await createClient();
  if (!supabase) throw new UserError("Homeroom is not connected to Supabase yet.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.id !== userId) throw new UserError("Sign in to use Homeroom.");
  return supabase;
}

function rpcError(message: string): UserError {
  const text = message.replace(/^.*ERROR:\s*/i, "").split("\n")[0]?.trim() ?? "";
  const known = SAFE_RPC.find((item) => text.includes(item));
  if (known) return new UserError(known);
  if (!/sk-|bearer |api[_-]?key/i.test(text)) console.error("homeroom rpc", text.slice(0, 180));
  return new UserError("That couldn't be saved. Try again.");
}

async function call<T>(supabase: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw rpcError(error.message);
  return data as T;
}

function planFrom(row: PlanRow): PlanRecord {
  return {
    id: row.id,
    title: row.title ?? "",
    dayCount: asNumber(row.day_count),
    status: row.status,
    error: row.error,
    updatedAt: new Date(row.updated_at).toISOString(),
    sectionId: row.section_id ?? null,
  };
}

function outlinePayload(input: { title: string; days: { title: string; objectives: string; points: string[] }[] }) {
  return {
    title: input.title,
    days: input.days.map((day) => ({ title: day.title, objectives: day.objectives, points: day.points })),
  };
}

export async function countPlans(userId: string): Promise<number> {
  const supabase = await userClient(userId);
  const { count, error } = await supabase.from("plans").select("id", { count: "exact", head: true });
  if (error) throw new UserError("Couldn't load your plans.");
  return count ?? 0;
}

export async function getPlan(userId: string, planId: string): Promise<PlanRecord | null> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase
    .from("plans")
    .select("id, title, day_count, status, error, updated_at, section_id")
    .eq("id", planId)
    .maybeSingle();
  if (error) throw new UserError("Couldn't load that plan.");
  return data ? planFrom(data as PlanRow) : null;
}

export async function listPlans(userId: string): Promise<PlanSummary[]> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase
    .from("plans")
    .select("id, title, day_count, status, error, updated_at, section_id")
    .order("updated_at", { ascending: false })
    .limit(24);
  if (error) throw new UserError("Couldn't load your plans.");
  const plans = (data ?? []) as PlanRow[];
  const ids = plans.map((plan) => plan.id);
  const [sources, decks] = await Promise.all([
    ids.length === 0
      ? Promise.resolve([] as { plan_id: string }[])
      : supabase.from("sources").select("plan_id").in("plan_id", ids).then(unwrapList<{ plan_id: string }>),
    ids.length === 0
      ? Promise.resolve([] as { plan_id: string }[])
      : supabase.from("decks").select("plan_id").in("plan_id", ids).then(unwrapList<{ plan_id: string }>),
  ]);
  return plans.map((plan) => ({
    ...planFrom(plan),
    sourceCount: sources.filter((row) => row.plan_id === plan.id).length,
    deckCount: decks.filter((row) => row.plan_id === plan.id).length,
  }));
}

export async function listDeckLinks(userId: string): Promise<DeckLink[]> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase.from("decks").select("id, plan_id, day_index, title").order("day_index");
  if (error) throw new UserError("Couldn't load your decks.");
  const rows = (data ?? []) as { id: string; plan_id: string; day_index: number | string; title: string }[];
  const deckIds = rows.map((row) => row.id);
  type SlidePreviewRow = {
    deck_id: string;
    position: number | string;
    title: string;
    bullets: unknown;
    elements: StoredElement[] | null;
  };
  let slides: SlidePreviewRow[] = [];
  if (deckIds.length > 0) {
    try {
      slides = await supabase
        .from("slides")
        .select("deck_id, position, title, bullets, elements")
        .in("deck_id", deckIds)
        .order("position")
        .then(unwrapList<SlidePreviewRow>);
    } catch {
      slides = [];
    }
  }
  return rows.map((row) => {
    const deckSlides = slides.filter((s) => s.deck_id === row.id);
    const first = deckSlides[0];
    const theme = first?.elements?.[0]?.design?.theme;
    const titleEl = first?.elements?.find((el) => el.kind === "title");
    const bodyEl = first?.elements?.find((el) => el.kind !== "title" && el.kind !== "image" && el.text.trim().length > 0);
    const bullets = first ? asStrings(first.bullets) : [];
    return {
      planId: row.plan_id,
      dayIndex: asNumber(row.day_index),
      title: row.title,
      slideCount: deckSlides.length,
      theme,
      coverTitle: titleEl?.text?.trim() || first?.title?.trim() || row.title,
      coverSubtitle: bodyEl?.text?.trim() || bullets[0] || "",
    };
  });
}

export async function listSources(userId: string, planId: string): Promise<SourceRecord[]> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase
    .from("sources")
    .select("id, kind, title, url, filename, position")
    .eq("plan_id", planId)
    .order("position");
  if (error) throw new UserError("Couldn't load those sources.");
  return ((data ?? []) as { id: string; kind: string; title: string; url: string | null; filename: string | null; position: number | string }[]).map(
    (row) => ({
      id: row.id,
      kind: row.kind as SourceKind,
      title: row.title,
      url: row.url,
      filename: row.filename,
      position: asNumber(row.position),
    }),
  );
}

export async function listChunks(userId: string, planId: string): Promise<SourceChunkInput[]> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase
    .from("source_chunks")
    .select("id, chunk_index, page_number, text, source_id")
    .eq("plan_id", planId)
    .order("chunk_index");
  if (error) throw new UserError("Couldn't load the source text.");
  const chunks = (data ?? []) as {
    id: string;
    chunk_index: number | string;
    page_number: number | string | null;
    text: string;
    source_id: string;
  }[];
  const sourceIds = [...new Set(chunks.map((chunk) => chunk.source_id))];
  const sources =
    sourceIds.length === 0
      ? []
      : await supabase
          .from("sources")
          .select("id, title, kind, url, filename, position")
          .in("id", sourceIds)
          .then(unwrapList<{ id: string; title: string; kind: string; url: string | null; filename: string | null; position: number | string }>);
  const byId = new Map(sources.map((source) => [source.id, source]));
  return chunks
    .map((chunk) => {
      const source = byId.get(chunk.source_id);
      return {
        id: chunk.id,
        text: chunk.text,
        pageNumber: chunk.page_number == null ? null : asNumber(chunk.page_number),
        chunkIndex: asNumber(chunk.chunk_index),
        sourceTitle: source?.title ?? "Source",
        sourceKind: (source?.kind ?? "text") as SourceKind,
        url: source?.url ?? null,
        filename: source?.filename ?? null,
        position: source ? asNumber(source.position) : 0,
      };
    })
    .sort((a, b) => a.position - b.position || a.chunkIndex - b.chunkIndex)
    .map(({ position: _position, ...chunk }) => chunk);
}

export async function listOutline(userId: string, planId: string): Promise<OutlineDayRecord[]> {
  const supabase = await userClient(userId);
  const days = await supabase
    .from("outline_days")
    .select("id, day_index, title, objectives, position")
    .eq("plan_id", planId)
    .order("position")
    .then(unwrapList<{ id: string; day_index: number | string; title: string; objectives: string; position: number | string }>);
  const points = await supabase
    .from("outline_points")
    .select("id, day_id, text, position")
    .eq("plan_id", planId)
    .order("position")
    .then(unwrapList<{ id: string; day_id: string; text: string; position: number | string }>);
  return days.map((day) => ({
    id: day.id,
    dayIndex: asNumber(day.day_index),
    title: day.title,
    objectives: day.objectives,
    points: points.filter((point) => point.day_id === day.id).map((point) => ({ id: point.id, text: point.text })),
  }));
}

export async function listDecks(userId: string, planId: string): Promise<DeckLink[]> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase.from("decks").select("plan_id, day_index, title").eq("plan_id", planId).order("day_index");
  if (error) throw new UserError("Couldn't load the decks.");
  return ((data ?? []) as { plan_id: string; day_index: number | string; title: string }[]).map((row) => ({
    planId: row.plan_id,
    dayIndex: asNumber(row.day_index),
    title: row.title,
  }));
}

export async function getDeck(userId: string, planId: string, dayIndex: number): Promise<DeckRecord | null> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase
    .from("decks")
    .select("id, day_index, title")
    .eq("plan_id", planId)
    .eq("day_index", dayIndex)
    .maybeSingle();
  if (error) throw new UserError("Couldn't load that deck.");
  const deck = data as { id: string; day_index: number | string; title: string } | null;
  if (!deck) return null;
  const slides = await supabase
    .from("slides")
    .select("id, position, title, bullets, speaker_notes")
    .eq("deck_id", deck.id)
    .order("position")
    .then(unwrapList<{ id: string; position: number | string; title: string; bullets: unknown; speaker_notes: string }>);
  const slideIds = slides.map((slide) => slide.id);
  const citations =
    slideIds.length === 0
      ? []
      : await supabase
          .from("citations")
          .select("slide_id, chunk_id, target, target_index, claim")
          .in("slide_id", slideIds)
          .then(
            unwrapList<{ slide_id: string; chunk_id: string; target: string; target_index: number | string; claim: string }>,
          );
  const chunkIds = [...new Set(citations.map((citation) => citation.chunk_id))];
  const chunks =
    chunkIds.length === 0
      ? []
      : await supabase
          .from("source_chunks")
          .select("id, chunk_index, page_number, source_id")
          .in("id", chunkIds)
          .then(unwrapList<{ id: string; chunk_index: number | string; page_number: number | string | null; source_id: string }>);
  const sourceIds = [...new Set(chunks.map((chunk) => chunk.source_id))];
  const sources =
    sourceIds.length === 0
      ? []
      : await supabase
          .from("sources")
          .select("id, title, kind, url, filename")
          .in("id", sourceIds)
          .then(unwrapList<{ id: string; title: string; kind: string; url: string | null; filename: string | null }>);
  const chunkById = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  return {
    id: deck.id,
    dayIndex: asNumber(deck.day_index),
    title: deck.title,
    slides: slides.map((slide) => ({
      id: slide.id,
      position: asNumber(slide.position),
      title: slide.title,
      bullets: asStrings(slide.bullets),
      notes: slide.speaker_notes,
      citations: citations
        .filter((citation) => citation.slide_id === slide.id)
        .map((citation) => {
          const chunk = chunkById.get(citation.chunk_id);
          const source = chunk ? sourceById.get(chunk.source_id) : undefined;
          return {
            target: citation.target as CitationRecord["target"],
            targetIndex: asNumber(citation.target_index),
            chunkId: citation.chunk_id,
            claim: citation.claim,
            labelTitle: source?.title ?? "Source",
            kind: source?.kind ?? "text",
            url: source?.url ?? null,
            filename: source?.filename ?? null,
            pageNumber: chunk?.page_number == null ? null : asNumber(chunk.page_number),
            chunkIndex: chunk ? asNumber(chunk.chunk_index) : 0,
          };
        }),
    })),
  };
}

export type StoredSource = {
  id: string;
  kind: SourceKind;
  title: string;
  url: string | null;
  filename: string | null;
  storagePath: string | null;
  position: number;
  chunks: { id: string; text: string; pageNumber: number | null; chunkIndex: number; charStart: number | null; charEnd: number | null }[];
};

export async function insertSourcedPlan(
  userId: string,
  plan: { id: string; title: string; dayCount: number; sources: StoredSource[] },
): Promise<string> {
  const supabase = await userClient(userId);
  return call<string>(supabase, "create_plan", {
    p_plan: {
      id: plan.id,
      title: plan.title,
      dayCount: plan.dayCount,
      sources: plan.sources.map((source) => ({
        id: source.id,
        kind: source.kind,
        title: source.title,
        url: source.url,
        filename: source.filename,
        storagePath: source.storagePath,
        position: source.position,
        chunks: source.chunks.map((chunk) => ({
          id: chunk.id,
          chunkIndex: chunk.chunkIndex,
          pageNumber: chunk.pageNumber,
          text: chunk.text,
          charStart: chunk.charStart,
          charEnd: chunk.charEnd,
        })),
      })),
    },
  });
}

export async function claimOutline(
  userId: string,
  planId: string,
  retry: boolean,
): Promise<{ state: "claimed" | "pending" | "ready" | "missing" } | { state: "blocked"; error: string }> {
  const supabase = await userClient(userId);
  return call(supabase, "claim_outline", { p_plan_id: planId, p_retry: retry });
}

export async function storeGeneratedOutline(
  userId: string,
  planId: string,
  outline: { title: string; days: { title: string; objectives: string; points: { text: string }[] }[] },
): Promise<void> {
  const supabase = await userClient(userId);
  await call(supabase, "store_outline", {
    p_plan_id: planId,
    p_outline: outlinePayload({
      title: outline.title,
      days: outline.days.map((day) => ({
        title: day.title,
        objectives: day.objectives,
        points: day.points.map((point) => point.text),
      })),
    }),
  });
}

export async function saveOutline(userId: string, planId: string, input: OutlineInput, approve: boolean): Promise<void> {
  const supabase = await userClient(userId);
  await call(supabase, "save_outline", { p_plan_id: planId, p_outline: outlinePayload(input), p_approve: approve });
}

export async function setPlanError(userId: string, planId: string, message: string, fromStatus: string): Promise<void> {
  const supabase = await userClient(userId);
  await call(supabase, "set_plan_error", { p_plan_id: planId, p_message: message.slice(0, 280), p_from_status: fromStatus });
}

export async function claimDay(
  userId: string,
  planId: string,
  dayIndex: number,
  retry: boolean,
): Promise<{ state: "claimed" | "pending" | "ready" } | { state: "blocked"; error: string }> {
  const supabase = await userClient(userId);
  const result = await call<{ state: string; error?: string }>(supabase, "claim_day", {
    p_plan_id: planId,
    p_day: dayIndex,
    p_retry: retry,
  });
  if (result.state === "missing") return { state: "blocked", error: "That plan was not found." };
  return result as { state: "claimed" | "pending" | "ready" } | { state: "blocked"; error: string };
}

export async function insertDeck(
  userId: string,
  planId: string,
  dayIndex: number,
  title: string,
  slides: { title: string; bullets: string[]; notes: string; citations: { target: "title" | "bullet"; targetIndex: number; chunkId: string; claim: string }[] }[],
): Promise<boolean> {
  const supabase = await userClient(userId);
  return call<boolean>(supabase, "insert_deck", { p_plan_id: planId, p_day: dayIndex, p_title: title, p_slides: slides });
}

export async function finishDay(userId: string, planId: string, dayIndex: number): Promise<void> {
  const supabase = await userClient(userId);
  await call(supabase, "finish_day", { p_plan_id: planId, p_day: dayIndex });
}

export async function failDay(userId: string, planId: string, dayIndex: number, message: string): Promise<void> {
  const supabase = await userClient(userId);
  await call(supabase, "fail_day", { p_plan_id: planId, p_day: dayIndex, p_message: message.slice(0, 280) });
}

export async function markReadyIfComplete(userId: string, planId: string): Promise<boolean> {
  const supabase = await userClient(userId);
  return call<boolean>(supabase, "mark_ready", { p_plan_id: planId });
}

export async function updateSlide(userId: string, planId: string, slideId: string, input: SlideInput): Promise<void> {
  const supabase = await userClient(userId);
  await call(supabase, "save_slide", {
    p_plan_id: planId,
    p_slide_id: slideId,
    p_title: input.title,
    p_bullets: input.bullets,
    p_notes: input.notes,
    p_citations: input.citations,
  });
}

export async function deletePlan(userId: string, planId: string): Promise<boolean> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase.from("plans").delete().eq("id", planId).select("id");
  if (error) throw new UserError("That plan couldn't be removed.");
  return Array.isArray(data) && data.length > 0;
}

export async function usageTotals(userId: string): Promise<{ calls: number; inputTokens: number; outputTokens: number; cost: number }> {
  const supabase = await userClient(userId);
  const rows = await supabase
    .from("ai_usage")
    .select("input_tokens, output_tokens, estimated_cost_usd")
    .then(unwrapList<{ input_tokens: number | string; output_tokens: number | string; estimated_cost_usd: number | string }>);
  return rows.reduce(
    (total, row) => ({
      calls: total.calls + 1,
      inputTokens: total.inputTokens + asNumber(row.input_tokens),
      outputTokens: total.outputTokens + asNumber(row.output_tokens),
      cost: total.cost + asNumber(row.estimated_cost_usd),
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0, cost: 0 },
  );
}

export async function usageRecent(userId: string): Promise<
  { operation: string; model: string; inputTokens: number; outputTokens: number; cost: number; createdAt: string }[]
> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase
    .from("ai_usage")
    .select("operation, model, input_tokens, output_tokens, estimated_cost_usd, created_at")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new UserError("Couldn't load usage.");
  return (
    (data ?? []) as {
      operation: string;
      model: string;
      input_tokens: number | string;
      output_tokens: number | string;
      estimated_cost_usd: number | string;
      created_at: string;
    }[]
  ).map((row) => ({
    operation: row.operation,
    model: row.model,
    inputTokens: asNumber(row.input_tokens),
    outputTokens: asNumber(row.output_tokens),
    cost: asNumber(row.estimated_cost_usd),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function usageSince(userId: string, sinceIso: string): Promise<{ calls: number; cost: number }> {
  const supabase = await userClient(userId);
  const rows = await supabase
    .from("ai_usage")
    .select("estimated_cost_usd")
    .gt("created_at", sinceIso)
    .then(unwrapList<{ estimated_cost_usd: number | string }>);
  return { calls: rows.length, cost: rows.reduce((sum, row) => sum + asNumber(row.estimated_cost_usd), 0) };
}

export type SectionRecord = { id: string; name: string; position: number };

export type JobRecord = {
  planId: string;
  dayIndex: number;
  stage: "sources" | "outline" | "slides";
  status: "running" | "done" | "error";
};

export async function listSections(userId: string): Promise<SectionRecord[]> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase.from("sections").select("id, name, position").order("position");
  if (error) throw new UserError("Couldn't load your sections.");
  return ((data ?? []) as { id: string; name: string; position: number | string }[]).map((row) => ({
    id: row.id,
    name: row.name,
    position: asNumber(row.position),
  }));
}

export async function createSection(userId: string, name: string): Promise<SectionRecord> {
  const cleaned = name.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!cleaned) throw new UserError("Name the section first.");
  const supabase = await userClient(userId);
  const existing = await listSections(userId);
  if (existing.length >= 30) throw new UserError("30 sections is the limit. Rename one you already have.");
  const { data, error } = await supabase
    .from("sections")
    .insert({ user_id: userId, name: cleaned, position: existing.length })
    .select("id, name, position")
    .single();
  if (error || !data) throw new UserError("Couldn't add that section.");
  const row = data as { id: string; name: string; position: number | string };
  return { id: row.id, name: row.name, position: asNumber(row.position) };
}

export async function setPlanSection(userId: string, planId: string, sectionId: string | null): Promise<void> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase.from("plans").update({ section_id: sectionId }).eq("id", planId).select("id");
  if (error) {
    if (/foreign key|23503|section/i.test(error.message)) throw new UserError("That section was not found.");
    throw new UserError("Couldn't file that plan.");
  }
  if (!Array.isArray(data) || data.length === 0) throw new UserError("That plan was not found.");
}

export async function listJobs(userId: string): Promise<JobRecord[]> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase.from("generation_jobs").select("plan_id, day_index, stage, status");
  if (error) throw new UserError("Couldn't load generation progress.");
  return ((data ?? []) as { plan_id: string; day_index: number | string; stage: string; status: string }[]).flatMap((row) => {
    if (row.stage !== "sources" && row.stage !== "outline" && row.stage !== "slides") return [];
    if (row.status !== "running" && row.status !== "done" && row.status !== "error") return [];
    return [{ planId: row.plan_id, dayIndex: asNumber(row.day_index), stage: row.stage, status: row.status }];
  });
}

export async function noteStage(
  userId: string,
  planId: string,
  stage: "sources" | "outline",
  status: "running" | "done" | "error",
): Promise<void> {
  try {
    const supabase = await userClient(userId);
    const { error } = await supabase.rpc("note_stage", { p_plan_id: planId, p_stage: stage, p_status: status });
    if (error) console.error("stage", error.message.slice(0, 160));
  } catch (error) {
    console.error("stage", error instanceof Error ? error.message.slice(0, 160) : "error");
  }
}

export async function createBlankPlan(userId: string, title: string, dayCount: number, kind: "deck" | "week"): Promise<string> {
  const supabase = await userClient(userId);
  return call<string>(supabase, "create_blank_plan", { p_title: title, p_days: dayCount, p_kind: kind });
}

export async function saveLessonContext(userId: string, planId: string, context: LessonContext): Promise<void> {
  const parsed = lessonContextSchema.safeParse(context);
  if (!parsed.success || isLessonContextEmpty(parsed.data)) throw new UserError("Check the lesson context and try again.");
  const supabase = await userClient(userId);
  const { data, error } = await supabase.from("plans").update({ lesson_context: parsed.data }).eq("id", planId).select("id");
  if (error || !Array.isArray(data) || data.length === 0) throw new UserError("Couldn't save the lesson context.");
}

export async function storeContextFiles(
  userId: string,
  planId: string,
  files: File[],
): Promise<{ name: string; storagePath: string }[]> {
  if (files.length === 0) return [];
  const supabase = await userClient(userId);
  const stored: { name: string; storagePath: string }[] = [];
  try {
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index]!;
      const base = file.name.split(/[/\\]/).pop() || "upload";
      const name = base.replace(/[^\w.\- ()]+/g, "").slice(0, 80) || "upload";
      const storagePath = `${userId}/${planId}/context-${index}-${name}`;
      const { error } = await supabase.storage.from("sources").upload(storagePath, new Uint8Array(await file.arrayBuffer()), {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });
      if (error) {
        if (/bucket not found|not found/i.test(error.message)) {
          throw new UserError("The private sources bucket is missing. Create it in Supabase Storage before uploading files.");
        }
        throw new UserError("That file couldn't be stored. Try again.");
      }
      stored.push({ name, storagePath });
    }
    return stored;
  } catch (error) {
    if (stored.length > 0) await supabase.storage.from("sources").remove(stored.map((item) => item.storagePath));
    throw error;
  }
}

export async function removeStoredFiles(userId: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const supabase = await userClient(userId);
  await supabase.storage.from("sources").remove(paths);
}

export async function logUsage(userId: string, planId: string, event: UsageEvent): Promise<void> {
  try {
    const supabase = await userClient(userId);
    const { error } = await supabase.from("ai_usage").insert({
      user_id: userId,
      plan_id: planId,
      operation: event.operation,
      model: event.model,
      input_tokens: event.inputTokens,
      output_tokens: event.outputTokens,
      estimated_cost_usd: event.estimatedCostUsd.toFixed(6),
    });
    if (error) console.error("usage log failed", error.message.slice(0, 160));
  } catch (error) {
    console.error("usage log failed", error instanceof Error ? error.message.slice(0, 160) : "error");
  }
}

async function unwrapList<T>(result: { data: T[] | null; error: { message: string } | null }): Promise<T[]> {
  if (result.error) throw new UserError("Couldn't load that.");
  return result.data ?? [];
}

// The editor RPC stores the elements array verbatim. Keep design metadata on
// its first element so legacy decks and the existing schema remain valid.
type StoredElement = SlideElement & { design?: {
  theme?: EditorDeck["theme"];
  layout?: EditorDeck["slides"][number]["layout"];
} };

export async function loadEditorDeck(userId: string, planId: string, day: number): Promise<EditorDeck | null> {
  const deck = await getDeck(userId, planId, day);
  if (!deck) return null;
  const db = await userClient(userId);
  const rows = await db
    .from("slides")
    .select(
      `
    id, locked, marked, elements,
    image:slide_images(url,alt,description,sourceKind:source_kind,sourceLine:source_line,license,creator,landingUrl:landing_url),
    animations:slide_animations(position,elementId:element_id,effect,start,direction,durationMs:duration_ms)
  `,
    )
    .eq("deck_id", deck.id)
    .overrideTypes<
      {
        id: string;
        locked: boolean;
        marked: boolean;
        elements: StoredElement[] | null;
        image: ImagePick | ImagePick[] | null;
        animations: (AnimationStep & { position: number })[];
      }[],
      { merge: false }
    >()
    .then(unwrapList);
  return {
    id: deck.id,
    title: deck.title,
    theme: rows[0]?.elements?.[0]?.design?.theme,
    slides: deck.slides.map((slide) => {
      const row = rows.find((r) => r.id === slide.id);
      if (!row) throw new UserError("The deck changed. Refresh and try again.");
      const blank =
        deck.slides.length === 1 &&
        !slide.bullets.length &&
        slide.title === deck.title &&
        !slide.notes &&
        !slide.citations.length;
      return {
        id: slide.id,
        position: slide.position,
        locked: row.locked,
        marked: row.marked,
        notes: slide.notes,
        citations: slide.citations,
        layout: row.elements?.[0]?.design?.layout,
        elements: row.elements?.map(({ design, ...element }) => element) ?? textElements(blank ? "" : slide.title, slide.bullets),
        image: Array.isArray(row.image) ? row.image[0] : (row.image ?? undefined),
        animations: row.animations.sort((a, b) => a.position - b.position),
      };
    }),
  };
}

export async function saveEditorDeck(userId: string, deck: EditorDeck) {
  const slides = deck.slides.map(slide => ({
    ...slide,
    elements: slide.elements.map((element, index) => index ? element : {
      ...element, design: { theme: deck.theme, layout: slide.layout },
    }),
  }));
  await call(await userClient(userId), "save_editor_deck", { p_deck_id: deck.id, p_title: deck.title, p_slides: slides });
}

export async function monthlyImageAllowance(userId: string, now = new Date()) {
  const db = await userClient(userId);
  const month = (offset: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString();
  const { count, error } = await db
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("operation", "generateIllustration")
    .gte("created_at", month(0))
    .lt("created_at", month(1));
  if (error || count == null) throw new UserError("Couldn't check the image allowance.");
  return imageAllowance(count);
}

export async function loadLessonContext(userId: string, planId: string) {
  const db = await userClient(userId);
  const { data, error } = await db.from("plans").select("lesson_context").eq("id", planId).single();
  if (error) throw new UserError("Couldn't load the lesson context.");
  return readLessonContext(data.lesson_context);
}

export async function loadPlanDocumentImages(userId: string, planId: string): Promise<DocumentImage[]> {
  const db = await userClient(userId);
  const { data, error } = await db
    .from("sources")
    .select("filename, storage_path, kind")
    .eq("plan_id", planId)
    .eq("kind", "pdf")
    .order("position", { ascending: true });
  if (error || !data?.length) return [];
  const images: DocumentImage[] = [];
  for (const row of data) {
    if (!row.storage_path || !row.filename) continue;
    try {
      const { data: blob, error: dlErr } = await db.storage.from("sources").download(row.storage_path);
      if (dlErr || !blob) continue;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const extracted = await extractPdfImages(bytes, row.filename);
      images.push(...extracted);
    } catch {
      // Skip unreadable PDFs rather than failing the whole picker.
    }
  }
  return images;
}

/** Adds one file or link to an existing plan (Context & files). */
export async function addPlanSource(
  userId: string,
  planId: string,
  source: {
    kind: SourceKind;
    title: string;
    url: string | null;
    filename: string | null;
    storagePath: string | null;
    chunks: { text: string; pageNumber: number | null; charStart: number | null; charEnd: number | null }[];
  },
): Promise<SourceRecord> {
  const supabase = await userClient(userId);
  const existing = await listSources(userId, planId);
  const position = existing.reduce((max, item) => Math.max(max, item.position + 1), 0);
  const { data, error } = await supabase
    .from("sources")
    .insert({
      plan_id: planId,
      kind: source.kind,
      title: source.title.slice(0, 300),
      url: source.url,
      filename: source.filename,
      storage_path: source.storagePath,
      position,
    })
    .select("id")
    .single();
  if (error || !data) throw new UserError("Couldn't attach that source.");
  const sourceId = (data as { id: string }).id;
  const rows = source.chunks.map((chunk, index) => ({
    source_id: sourceId,
    plan_id: planId,
    chunk_index: index,
    page_number: chunk.pageNumber,
    text: chunk.text,
    char_start: chunk.charStart,
    char_end: chunk.charEnd,
  }));
  if (rows.length) {
    const { error: chunkError } = await supabase.from("source_chunks").insert(rows);
    if (chunkError) {
      await supabase.from("sources").delete().eq("id", sourceId);
      throw new UserError("Couldn't save that source's text.");
    }
  }
  return { id: sourceId, kind: source.kind, title: source.title, url: source.url, filename: source.filename, position };
}

/** Removes one source (its text chunks cascade) and returns its stored file path, if any. */
export async function deletePlanSource(userId: string, planId: string, sourceId: string): Promise<string | null> {
  const supabase = await userClient(userId);
  const { data, error } = await supabase
    .from("sources")
    .delete()
    .eq("plan_id", planId)
    .eq("id", sourceId)
    .select("storage_path");
  if (error || !Array.isArray(data) || data.length === 0) throw new UserError("Couldn't remove that source.");
  return (data[0] as { storage_path: string | null }).storage_path;
}

export async function storeSourceFile(userId: string, planId: string, filename: string, bytes: Uint8Array, contentType: string): Promise<string> {
  const supabase = await userClient(userId);
  const storagePath = `${userId}/${planId}/added-${Date.now()}-${filename.replace(/[^\w.\- ()]+/g, "").slice(0, 80) || "upload"}`;
  const { error } = await supabase.storage.from("sources").upload(storagePath, bytes, { contentType, upsert: false });
  if (error) throw new UserError("That file couldn't be stored. Try again.");
  return storagePath;
}
