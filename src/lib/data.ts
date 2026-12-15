import "server-only";

import { randomUUID } from "node:crypto";
import { sql, withTransaction, type QueryFn } from "./db";
import { UserError } from "./errors";
import type { OutlineInput, SlideInput } from "./forms";
import { asNumber, asStrings } from "./labels";
import type { SourceChunkInput, SourceKind, UsageEvent } from "./ai/types";

export type PlanRecord = {
  id: string;
  title: string;
  dayCount: number;
  status: string;
  error: string | null;
  updatedAt: string;
};

export type PlanSummary = PlanRecord & {
  sourceCount: number;
  deckCount: number;
};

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

export type DeckLink = { planId: string; dayIndex: number; title: string };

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

type PlanSql = {
  id: string;
  title: string;
  day_count: number | string;
  status: string;
  error: string | null;
  updated_at: string | Date;
};

function planFrom(row: PlanSql): PlanRecord {
  return {
    id: row.id,
    title: row.title ?? "",
    dayCount: asNumber(row.day_count),
    status: row.status,
    error: row.error,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function countPlans(teacherId: string): Promise<number> {
  const rows = await sql<{ n: number | string }>("select count(*) as n from plans where teacher_id = $1", [teacherId]);
  return asNumber(rows[0]?.n);
}

export async function getPlan(teacherId: string, planId: string): Promise<PlanRecord | null> {
  const rows = await sql<PlanSql>(
    "select id, title, day_count, status, error, updated_at from plans where id = $1 and teacher_id = $2",
    [planId, teacherId],
  );
  return rows[0] ? planFrom(rows[0]) : null;
}

export async function listPlans(teacherId: string): Promise<PlanSummary[]> {
  const rows = await sql<PlanSql & { source_count: number | string; deck_count: number | string }>(
    `select p.id, p.title, p.day_count, p.status, p.error, p.updated_at,
            (select count(*) from sources s where s.plan_id = p.id and s.teacher_id = p.teacher_id) as source_count,
            (select count(*) from decks d where d.plan_id = p.id and d.teacher_id = p.teacher_id) as deck_count
     from plans p
     where p.teacher_id = $1
     order by p.updated_at desc
     limit 24`,
    [teacherId],
  );
  return rows.map((row) => ({
    ...planFrom(row),
    sourceCount: asNumber(row.source_count),
    deckCount: asNumber(row.deck_count),
  }));
}

export async function listDeckLinks(teacherId: string): Promise<DeckLink[]> {
  const rows = await sql<{ plan_id: string; day_index: number | string; title: string }>(
    "select plan_id, day_index, title from decks where teacher_id = $1 order by day_index",
    [teacherId],
  );
  return rows.map((row) => ({ planId: row.plan_id, dayIndex: asNumber(row.day_index), title: row.title }));
}

export async function listSources(teacherId: string, planId: string): Promise<SourceRecord[]> {
  const rows = await sql<{
    id: string;
    kind: string;
    title: string;
    url: string | null;
    filename: string | null;
    position: number | string;
  }>(
    "select id, kind, title, url, filename, position from sources where plan_id = $1 and teacher_id = $2 order by position",
    [planId, teacherId],
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind as SourceKind,
    title: row.title,
    url: row.url,
    filename: row.filename,
    position: asNumber(row.position),
  }));
}

export async function listChunks(teacherId: string, planId: string): Promise<SourceChunkInput[]> {
  const rows = await sql<{
    id: string;
    chunk_index: number | string;
    page_number: number | string | null;
    text: string;
    source_title: string;
    kind: string;
    url: string | null;
    filename: string | null;
  }>(
    `select sc.id, sc.chunk_index, sc.page_number, sc.text, s.title as source_title, s.kind, s.url, s.filename
     from source_chunks sc
     join sources s on s.id = sc.source_id and s.teacher_id = sc.teacher_id
     where sc.plan_id = $1 and sc.teacher_id = $2
     order by s.position, sc.chunk_index`,
    [planId, teacherId],
  );
  return rows.map((row) => ({
    id: row.id,
    text: row.text,
    pageNumber: row.page_number == null ? null : asNumber(row.page_number),
    chunkIndex: asNumber(row.chunk_index),
    sourceTitle: row.source_title,
    sourceKind: row.kind as SourceKind,
    url: row.url,
    filename: row.filename,
  }));
}

export async function listOutline(teacherId: string, planId: string): Promise<OutlineDayRecord[]> {
  const days = await sql<{ id: string; day_index: number | string; title: string; objectives: string }>(
    "select id, day_index, title, objectives from outline_days where plan_id = $1 and teacher_id = $2 order by position, day_index",
    [planId, teacherId],
  );
  const points = await sql<{ id: string; day_id: string; text: string }>(
    "select id, day_id, text from outline_points where plan_id = $1 and teacher_id = $2 order by position",
    [planId, teacherId],
  );
  return days.map((day) => ({
    id: day.id,
    dayIndex: asNumber(day.day_index),
    title: day.title,
    objectives: day.objectives,
    points: points.filter((point) => point.day_id === day.id).map((point) => ({ id: point.id, text: point.text })),
  }));
}

export async function listDecks(teacherId: string, planId: string): Promise<DeckLink[]> {
  const rows = await sql<{ plan_id: string; day_index: number | string; title: string }>(
    "select plan_id, day_index, title from decks where plan_id = $1 and teacher_id = $2 order by day_index",
    [planId, teacherId],
  );
  return rows.map((row) => ({ planId: row.plan_id, dayIndex: asNumber(row.day_index), title: row.title }));
}

export async function getDeck(teacherId: string, planId: string, dayIndex: number): Promise<DeckRecord | null> {
  const decks = await sql<{ id: string; day_index: number | string; title: string }>(
    "select id, day_index, title from decks where plan_id = $1 and teacher_id = $2 and day_index = $3",
    [planId, teacherId, dayIndex],
  );
  const deck = decks[0];
  if (!deck) return null;
  const slides = await sql<{ id: string; position: number | string; title: string; bullets: unknown; speaker_notes: string }>(
    "select id, position, title, bullets, speaker_notes from slides where deck_id = $1 and teacher_id = $2 order by position",
    [deck.id, teacherId],
  );
  const citations = await sql<{
    slide_id: string;
    chunk_id: string;
    target: string;
    target_index: number | string;
    claim: string;
    chunk_index: number | string;
    page_number: number | string | null;
    source_title: string;
    source_kind: string;
    url: string | null;
    filename: string | null;
  }>(
    `select c.slide_id, c.chunk_id, c.target, c.target_index, c.claim,
            sc.chunk_index, sc.page_number, s.title as source_title, s.kind as source_kind, s.url, s.filename
     from citations c
     join source_chunks sc on sc.id = c.chunk_id and sc.teacher_id = c.teacher_id
     join sources s on s.id = sc.source_id and s.teacher_id = c.teacher_id
     where c.plan_id = $1 and c.teacher_id = $2 and c.slide_id in (select id from slides where deck_id = $3 and teacher_id = $2)
     order by c.target, c.target_index`,
    [planId, teacherId, deck.id],
  );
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
        .map((citation) => ({
          target: citation.target as CitationRecord["target"],
          targetIndex: asNumber(citation.target_index),
          chunkId: citation.chunk_id,
          claim: citation.claim,
          labelTitle: citation.source_title,
          kind: citation.source_kind,
          url: citation.url,
          filename: citation.filename,
          pageNumber: citation.page_number == null ? null : asNumber(citation.page_number),
          chunkIndex: asNumber(citation.chunk_index),
        })),
    })),
  };
}

export async function claimOutline(
  teacherId: string,
  planId: string,
  retry: boolean,
): Promise<{ state: "claimed" | "pending" | "ready" | "missing" } | { state: "blocked"; error: string }> {
  const plan = await getPlan(teacherId, planId);
  if (!plan) return { state: "missing" };
  if (plan.status === "outline" || plan.status === "generating" || plan.status === "ready") return { state: "ready" };
  if (plan.status === "error" && !retry) {
    return { state: "blocked", error: plan.error || "The outline didn't draft. Try again." };
  }
  const rows = await sql<{ id: string }>(
    `update plans
     set status = 'outlining', error = null, updated_at = now()
     where id = $1 and teacher_id = $2
       and (
         status = 'draft'
         or (status = 'error' and $3::boolean)
         or (status = 'outlining' and updated_at < now() - interval '2 minutes')
       )
     returning id`,
    [planId, teacherId, retry],
  );
  if (rows.length > 0) return { state: "claimed" };
  const again = await getPlan(teacherId, planId);
  if (!again) return { state: "missing" };
  if (again.status === "outline" || again.status === "ready" || again.status === "generating") return { state: "ready" };
  if (again.status === "error") return { state: "blocked", error: again.error || "The outline didn't draft. Try again." };
  return { state: "pending" };
}

export async function storeGeneratedOutline(
  teacherId: string,
  planId: string,
  outline: { title: string; days: { title: string; objectives: string; points: { text: string }[] }[] },
): Promise<void> {
  await withTransaction(async (query) => {
    await writeOutlineRows(query, teacherId, planId, {
      title: outline.title,
      days: outline.days.map((day) => ({
        title: day.title,
        objectives: day.objectives,
        points: day.points.map((point) => point.text),
      })),
    });
    const updated = await query<{ id: string }>(
      `update plans
       set title = case when title = '' then $1 else title end,
           status = 'outline',
           error = null,
           updated_at = now()
       where id = $2 and teacher_id = $3 and status = 'outlining'
       returning id`,
      [outline.title, planId, teacherId],
    );
    if (updated.length === 0) throw new UserError("The outline was already saved. Refresh the page.");
  });
}

export async function saveOutline(teacherId: string, planId: string, input: OutlineInput, approve: boolean): Promise<void> {
  await withTransaction(async (query) => {
    const rows = await query<{ status: string }>(
      "select status from plans where id = $1 and teacher_id = $2 for update",
      [planId, teacherId],
    );
    const status = rows[0]?.status;
    if (!status) throw new UserError("That plan was not found.");
    if (status !== "outline") throw new UserError("This outline is already locked in.");
    await writeOutlineRows(query, teacherId, planId, input);
    await query(
      `update plans set title = $1, status = $2, error = null, updated_at = now() where id = $3 and teacher_id = $4`,
      [input.title, approve ? "generating" : "outline", planId, teacherId],
    );
  });
}

async function writeOutlineRows(query: QueryFn, teacherId: string, planId: string, input: OutlineInput): Promise<void> {
  await query("delete from outline_points where plan_id = $1 and teacher_id = $2", [planId, teacherId]);
  await query("delete from outline_days where plan_id = $1 and teacher_id = $2", [planId, teacherId]);
  for (let dayIndex = 0; dayIndex < input.days.length; dayIndex += 1) {
    const day = input.days[dayIndex]!;
    const dayId = randomUUID();
    await query(
      `insert into outline_days (id, plan_id, teacher_id, day_index, title, objectives, position)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [dayId, planId, teacherId, dayIndex + 1, day.title, day.objectives, dayIndex],
    );
    for (let pointIndex = 0; pointIndex < day.points.length; pointIndex += 1) {
      await query(
        `insert into outline_points (id, day_id, plan_id, teacher_id, text, position)
         values ($1, $2, $3, $4, $5, $6)`,
        [randomUUID(), dayId, planId, teacherId, day.points[pointIndex], pointIndex],
      );
    }
  }
}

export async function setPlanError(teacherId: string, planId: string, message: string, fromStatus: string): Promise<void> {
  await sql(
    `update plans set status = 'error', error = $3, updated_at = now()
     where id = $1 and teacher_id = $2 and status = $4`,
    [planId, teacherId, message.slice(0, 280), fromStatus],
  );
}

export async function claimDay(
  teacherId: string,
  planId: string,
  dayIndex: number,
  retry: boolean,
): Promise<{ state: "claimed" | "pending" | "ready" } | { state: "blocked"; error: string }> {
  const existing = await getDeck(teacherId, planId, dayIndex);
  if (existing && existing.slides.length > 0) return { state: "ready" };
  const inserted = await sql<{ plan_id: string }>(
    `insert into generation_jobs (plan_id, day_index, teacher_id, status, updated_at)
     values ($1, $2, $3, 'running', now())
     on conflict (plan_id, day_index) do nothing
     returning plan_id`,
    [planId, dayIndex, teacherId],
  );
  if (inserted.length > 0) return { state: "claimed" };
  const jobs = await sql<{ status: string; error: string | null; updated_at: string | Date }>(
    "select status, error, updated_at from generation_jobs where plan_id = $1 and day_index = $2 and teacher_id = $3",
    [planId, dayIndex, teacherId],
  );
  const job = jobs[0];
  if (!job) return { state: "pending" };
  const age = Date.now() - new Date(job.updated_at).getTime();
  if (job.status === "running" && age < 3 * 60 * 1000) return { state: "pending" };
  if (job.status === "error" && !retry) return { state: "blocked", error: job.error || "That day didn't write. Try again." };
  const took = await sql<{ plan_id: string }>(
    `update generation_jobs
     set status = 'running', error = null, updated_at = now()
     where plan_id = $1 and day_index = $2 and teacher_id = $3
       and (
         (status = 'running' and updated_at < now() - interval '3 minutes')
         or (status = 'error' and $4::boolean)
         or status = 'done'
       )
     returning plan_id`,
    [planId, dayIndex, teacherId, retry || job.status === "done"],
  );
  if (took.length === 0) return { state: "pending" };
  await sql(
    `delete from decks
     where plan_id = $1 and day_index = $2 and teacher_id = $3
       and not exists (select 1 from slides where slides.deck_id = decks.id)`,
    [planId, dayIndex, teacherId],
  );
  const deck = await getDeck(teacherId, planId, dayIndex);
  if (deck && deck.slides.length > 0) return { state: "ready" };
  return { state: "claimed" };
}

export async function insertDeck(
  teacherId: string,
  planId: string,
  dayIndex: number,
  title: string,
  slides: { title: string; bullets: string[]; notes: string; citations: { target: "title" | "bullet"; targetIndex: number; chunkId: string; claim: string }[] }[],
): Promise<boolean> {
  return withTransaction(async (query) => {
    const deckId = randomUUID();
    const inserted = await query<{ id: string }>(
      `insert into decks (id, plan_id, teacher_id, day_index, title)
       values ($1, $2, $3, $4, $5)
       on conflict (plan_id, day_index) do nothing
       returning id`,
      [deckId, planId, teacherId, dayIndex, title],
    );
    if (inserted.length === 0) return false;
    for (let position = 0; position < slides.length; position += 1) {
      const slide = slides[position]!;
      const slideId = randomUUID();
      await query(
        `insert into slides (id, deck_id, plan_id, teacher_id, position, title, bullets, speaker_notes)
         values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
        [slideId, deckId, planId, teacherId, position, slide.title, JSON.stringify(slide.bullets), slide.notes],
      );
      for (const citation of slide.citations) {
        await query(
          `insert into citations (id, slide_id, chunk_id, plan_id, teacher_id, target, target_index, claim)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [randomUUID(), slideId, citation.chunkId, planId, teacherId, citation.target, citation.targetIndex, citation.claim],
        );
      }
    }
    return true;
  });
}

export async function finishDay(teacherId: string, planId: string, dayIndex: number): Promise<void> {
  await sql(
    `update generation_jobs set status = 'done', error = null, updated_at = now()
     where plan_id = $1 and day_index = $2 and teacher_id = $3`,
    [planId, dayIndex, teacherId],
  );
  await markReadyIfComplete(teacherId, planId);
}

export async function failDay(teacherId: string, planId: string, dayIndex: number, message: string): Promise<void> {
  const text = message.slice(0, 280);
  await sql(
    `update generation_jobs set status = 'error', error = $4, updated_at = now()
     where plan_id = $1 and day_index = $2 and teacher_id = $3`,
    [planId, dayIndex, teacherId, text],
  );
  await sql(
    `update plans set status = 'error', error = $3, updated_at = now()
     where id = $1 and teacher_id = $2 and status = 'generating'`,
    [planId, teacherId, text],
  );
}

export async function markReadyIfComplete(teacherId: string, planId: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `update plans
     set status = 'ready', error = null, updated_at = now()
     where id = $1 and teacher_id = $2
       and status in ('generating', 'error', 'ready')
       and (
         select count(*) from decks d
         where d.plan_id = plans.id and d.teacher_id = plans.teacher_id
           and exists (select 1 from slides s where s.deck_id = d.id)
       ) >= day_count
     returning id`,
    [planId, teacherId],
  );
  return rows.length > 0;
}

export async function updateSlide(teacherId: string, planId: string, slideId: string, input: SlideInput): Promise<void> {
  const known = new Set(
    (await sql<{ id: string }>("select id from source_chunks where plan_id = $1 and teacher_id = $2", [planId, teacherId])).map(
      (row) => row.id,
    ),
  );
  await withTransaction(async (query) => {
    const rows = await query<{ id: string }>(
      "select id from slides where id = $1 and plan_id = $2 and teacher_id = $3 for update",
      [slideId, planId, teacherId],
    );
    if (rows.length === 0) throw new UserError("That slide was not found.");
    await query(
      "update slides set title = $1, bullets = $2::jsonb, speaker_notes = $3 where id = $4 and teacher_id = $5",
      [input.title, JSON.stringify(input.bullets), input.notes, slideId, teacherId],
    );
    await query("delete from citations where slide_id = $1 and teacher_id = $2", [slideId, teacherId]);
    for (const citation of input.citations) {
      if (!known.has(citation.chunkId)) continue;
      await query(
        `insert into citations (id, slide_id, chunk_id, plan_id, teacher_id, target, target_index, claim)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [randomUUID(), slideId, citation.chunkId, planId, teacherId, citation.target, citation.targetIndex, citation.claim],
      );
    }
  });
}

export async function deletePlan(teacherId: string, planId: string): Promise<boolean> {
  const rows = await sql<{ id: string }>("delete from plans where id = $1 and teacher_id = $2 returning id", [planId, teacherId]);
  return rows.length > 0;
}

export async function usageTotals(teacherId: string): Promise<{ calls: number; inputTokens: number; outputTokens: number; cost: number }> {
  const rows = await sql<{ calls: number | string; input_tokens: number | string; output_tokens: number | string; cost: number | string }>(
    `select count(*) as calls,
            coalesce(sum(input_tokens), 0) as input_tokens,
            coalesce(sum(output_tokens), 0) as output_tokens,
            coalesce(sum(estimated_cost_usd), 0) as cost
     from ai_usage where teacher_id = $1`,
    [teacherId],
  );
  const row = rows[0];
  return {
    calls: asNumber(row?.calls),
    inputTokens: asNumber(row?.input_tokens),
    outputTokens: asNumber(row?.output_tokens),
    cost: asNumber(row?.cost),
  };
}

export async function usageRecent(teacherId: string): Promise<
  { operation: string; model: string; inputTokens: number; outputTokens: number; cost: number; createdAt: string }[]
> {
  const rows = await sql<{
    operation: string;
    model: string;
    input_tokens: number | string;
    output_tokens: number | string;
    estimated_cost_usd: number | string;
    created_at: string | Date;
  }>(
    `select operation, model, input_tokens, output_tokens, estimated_cost_usd, created_at
     from ai_usage where teacher_id = $1
     order by created_at desc
     limit 20`,
    [teacherId],
  );
  return rows.map((row) => ({
    operation: row.operation,
    model: row.model,
    inputTokens: asNumber(row.input_tokens),
    outputTokens: asNumber(row.output_tokens),
    cost: asNumber(row.estimated_cost_usd),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function usageSince(teacherId: string, sinceIso: string): Promise<{ calls: number; cost: number }> {
  const rows = await sql<{ calls: number | string; cost: number | string }>(
    `select count(*) as calls, coalesce(sum(estimated_cost_usd), 0) as cost
     from ai_usage where teacher_id = $1 and created_at > $2`,
    [teacherId, sinceIso],
  );
  return { calls: asNumber(rows[0]?.calls), cost: asNumber(rows[0]?.cost) };
}

export async function logUsage(teacherId: string, planId: string, event: UsageEvent): Promise<void> {
  try {
    await sql(
      `insert into ai_usage (id, teacher_id, plan_id, operation, model, input_tokens, output_tokens, estimated_cost_usd)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        randomUUID(),
        teacherId,
        planId,
        event.operation,
        event.model,
        event.inputTokens,
        event.outputTokens,
        event.estimatedCostUsd.toFixed(6),
      ],
    );
  } catch (error) {
    console.error("usage log failed", error instanceof Error ? error.message.slice(0, 160) : "error");
  }
}
