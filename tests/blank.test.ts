import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { blankDayTitles, blankDestination, blankPlanTitle } from "../src/lib/blank";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

test("Build it myself makes no AI calls and creates the right number of days", async () => {
  assert.equal(blankPlanTitle("deck", ""), "Untitled deck");
  assert.equal(blankPlanTitle("deck", "Rivers https://example.com/water"), "Rivers");
  assert.equal(blankPlanTitle("week", "Rivers"), "Rivers");
  assert.deepEqual(blankDayTitles(1), ["Day 1"]);
  assert.deepEqual(blankDayTitles(4), ["Day 1", "Day 2", "Day 3", "Day 4"]);
  assert.equal(blankDestination("plan", "deck"), "/plans/plan/days/1");
  assert.equal(blankDestination("plan", "week"), "/plans/plan");

  const actions = await readFile(new URL("../src/app/actions.ts", import.meta.url), "utf8");
  const blankAction = actions.slice(actions.indexOf("export async function buildBlank"), actions.indexOf("function isNextRedirect"));
  assert.equal(/ingestPlan|noteStage|startOutline|writeDay|generateOutline|getLessonProvider|logUsage|generateDay/.test(blankAction), false);
  const data = await readFile(new URL("../src/lib/data.ts", import.meta.url), "utf8");
  const blankData = data.slice(data.indexOf("export async function createBlankPlan"), data.indexOf("export async function logUsage"));
  assert.match(blankData, /create_blank_plan/);
  assert.equal(/generate|openai|ai_usage/i.test(blankData), false);

  const db = await openDb();
  const deck = await asUser(db, A, "select public.create_blank_plan('Rivers', 1, 'deck') as id");
  const deckId = String(deck.rows[0]?.id);
  const deckRow = await asUser(db, A, "select title, status, day_count from plans where id = $1::uuid", [deckId]);
  assert.equal(deckRow.rows[0]?.title, "Rivers");
  assert.equal(deckRow.rows[0]?.status, "ready");
  assert.equal(Number(deckRow.rows[0]?.day_count), 1);
  assert.equal(await count(db, A, "slides", deckId), 1);
  assert.equal(await count(db, A, "decks", deckId), 1);
  assert.equal(await count(db, A, "outline_days", deckId), 0);
  assert.equal(await count(db, A, "sources", deckId), 0);
  const slide = await asUser(db, A, "select title, bullets, speaker_notes from slides where plan_id = $1::uuid", [deckId]);
  assert.equal(slide.rows[0]?.title, "Rivers");
  assert.equal(slide.rows[0]?.speaker_notes, "");
  assert.deepEqual(slide.rows[0]?.bullets, []);

  const untitled = await asUser(db, A, "select public.create_blank_plan('  ', 1, 'deck') as id");
  const untitledSlide = await asUser(db, A, "select title from slides where plan_id = $1::uuid", [String(untitled.rows[0]?.id)]);
  assert.equal(untitledSlide.rows[0]?.title, "Untitled deck");

  const oneDay = await asUser(db, A, "select public.create_blank_plan('', 1, 'week') as id");
  const oneDayId = String(oneDay.rows[0]?.id);
  assert.equal(await count(db, A, "outline_days", oneDayId), 1);
  assert.equal(await count(db, A, "decks", oneDayId), 0);
  const oneDayTitle = await asUser(db, A, "select title from outline_days where plan_id = $1::uuid", [oneDayId]);
  assert.equal(oneDayTitle.rows[0]?.title, "Day 1");

  const week = await asUser(db, A, "select public.create_blank_plan('Water', 4, 'week') as id");
  const weekId = String(week.rows[0]?.id);
  assert.equal(await count(db, A, "outline_days", weekId), 4);
  assert.equal(await count(db, A, "decks", weekId), 0);
  assert.equal(await count(db, A, "slides", weekId), 0);
  const days = await asUser(db, A, "select title from outline_days where plan_id = $1::uuid order by day_index", [weekId]);
  assert.deepEqual(
    days.rows.map((row) => row.title),
    ["Day 1", "Day 2", "Day 3", "Day 4"],
  );
  const startDay = () => asUser(db, A, "select public.insert_deck($1, 2, 'Day 2', $2) as created", [
    weekId, JSON.stringify([{ title: "Day 2", bullets: [], notes: "", citations: [] }]),
  ]);
  assert.equal((await startDay()).rows[0]?.created, true);
  assert.equal((await startDay()).rows[0]?.created, false);
  assert.equal(await count(db, A, "slides", weekId), 1);
  assert.equal(await count(db, A, "decks", weekId), 1);
  const section = await asUser(db, A, "insert into sections (name) values ('Science') returning id");
  await asUser(db, A, "update plans set section_id = $1::uuid where id = $2::uuid", [String(section.rows[0]?.id), weekId]);

  assert.equal((await asUser(db, B, "select id from plans where id = $1::uuid", [deckId])).rows.length, 0);
  assert.equal(await count(db, B, "slides", deckId), 0);
  assert.equal(await count(db, B, "outline_days", weekId), 0);
  assert.equal((await asUser(db, B, "select id from sections")).rows.length, 0);
  const usage = await db.query<{ n: number }>("select count(*)::int as n from ai_usage");
  const jobs = await db.query<{ n: number }>("select count(*)::int as n from generation_jobs");
  assert.equal(Number(usage.rows[0]?.n), 0);
  assert.equal(Number(jobs.rows[0]?.n), 0);
  await assert.rejects(asUser(db, A, "select public.create_blank_plan('Too many', 6, 'week')"));
  await db.close();
});

async function count(db: PGlite, userId: string, table: string, planId: string): Promise<number> {
  const result = await asUser(db, userId, `select count(*)::int as n from ${table} where plan_id = $1::uuid`, [planId]);
  return Number(result.rows[0]?.n);
}

async function openDb(): Promise<PGlite> {
  const migrationDir = new URL("../supabase/migrations/", import.meta.url);
  const names = (await readdir(migrationDir)).filter((name) => name.endsWith(".sql")).sort();
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create extension if not exists pgcrypto;
    create role anon nologin;
    create role authenticated nologin;
    create schema if not exists auth;
    create table auth.users (id uuid primary key, email text);
    create or replace function auth.uid() returns uuid
    language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema if not exists storage;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create or replace function storage.foldername(name text) returns text[]
    language sql immutable
    as $$ select string_to_array(name, '/') $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema storage to anon, authenticated;
    grant execute on function storage.foldername(text) to anon, authenticated;
  `);
  for (const name of names) await db.exec(await readFile(new URL(name, migrationDir), "utf8"));
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@example.com'), ('${B}', 'b@example.com')`);
  return db;
}

async function asUser(db: PGlite, userId: string, sql: string, params: unknown[] = []) {
  await db.exec("begin");
  try {
    await db.exec("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    const result = await db.query<Record<string, unknown>>(sql, params);
    await db.exec("commit");
    return result;
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
}
