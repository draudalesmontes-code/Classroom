import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import {
  emptyLessonContext,
  estimatedSlides,
  lessonContextFromForm,
  lessonContextToPrompt,
  type LessonContext,
} from "../src/lib/lesson-context";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

test("unset lesson context is omitted rather than defaulted", () => {
  assert.equal(lessonContextToPrompt(null), "");
  assert.equal(lessonContextToPrompt(emptyLessonContext()), "");
  assert.equal(estimatedSlides(45), 12);
  assert.equal(estimatedSlides(15), 4);
  assert.equal(estimatedSlides(90), 24);

  const topicOnly: LessonContext = { ...emptyLessonContext(), topic: "Rivers" };
  const topicPrompt = lessonContextToPrompt(topicOnly);
  assert.equal(topicPrompt, "Topic: Rivers");
  assert.equal(topicPrompt.includes("Use only my sources"), false);
  assert.equal(topicPrompt.includes("May add general knowledge"), false);
  assert.equal(topicPrompt.includes("45"), false);
  assert.equal(topicPrompt.includes("English"), false);
  assert.equal(topicPrompt.includes("Balanced"), false);
  assert.equal(topicPrompt.includes("grade"), false);

  const set: LessonContext = {
    ...emptyLessonContext(),
    level: "6th grade (1º ESO)",
    slideLanguage: "English",
    textDensity: "light",
    learningGoals: "Explain evaporation",
    classMinutes: 45,
    dayCount: 4,
    sourceLinks: ["https://example.com/water"],
    sourceFiles: [{ name: "notes.pdf", storagePath: "teacher/plan/notes.pdf" }],
    priorKnowledge: "They know rain",
    keyVocabulary: "condensation",
    curriculum: "NGSS",
    sourcePolicy: "sources-only",
  };
  const prompt = lessonContextToPrompt(set);
  assert.match(prompt, /Student age \/ level: 6th grade/);
  assert.match(prompt, /Slide language: English/);
  assert.match(prompt, /Text density: Light/);
  assert.match(prompt, /Learning goals: Explain evaporation/);
  assert.match(prompt, /Class length: 45 minutes \(about 12 slides\)/);
  assert.match(prompt, /Days: 4/);
  assert.match(prompt, /- https:\/\/example.com\/water/);
  assert.match(prompt, /- notes.pdf/);
  assert.equal(prompt.includes("teacher/plan/notes.pdf"), false);
  assert.match(prompt, /Extra instructions: They know rain/);
  assert.match(prompt, /Key vocabulary: condensation/);
  assert.match(prompt, /Curriculum or standard: NGSS/);
  assert.match(prompt, /Use only my sources/);
  assert.equal(prompt.includes("May add general knowledge"), false);

  const general = lessonContextToPrompt({ ...emptyLessonContext(), sourcePolicy: "general-knowledge" });
  assert.equal(general, "May add general knowledge");
  assert.equal(general.includes("Use only my sources"), false);

  const blank = new FormData();
  const empty = lessonContextFromForm(blank);
  assert.equal(empty.ok, true);
  if (empty.ok) assert.equal(empty.value, null);

  const spaces = new FormData();
  spaces.set("topic", "   ");
  spaces.set("level", "");
  spaces.set("learningGoals", "  ");
  const spaced = lessonContextFromForm(spaces);
  assert.equal(spaced.ok, true);
  if (spaced.ok) assert.equal(spaced.value, null);

  const levelOnly = new FormData();
  levelOnly.set("level", "High school");
  const level = lessonContextFromForm(levelOnly);
  assert.equal(level.ok, true);
  if (level.ok && level.value) {
    assert.equal(level.value.level, "High school");
    assert.equal(level.value.classMinutes, null);
    assert.equal(level.value.sourcePolicy, null);
    assert.equal(level.value.textDensity, null);
    const levelPrompt = lessonContextToPrompt(level.value);
    assert.match(levelPrompt, /Student age \/ level: High school/);
    assert.equal(levelPrompt.includes("Use only my sources"), false);
    assert.equal(levelPrompt.includes("slides"), false);
  } else {
    assert.fail("level should be kept");
  }

  const week = lessonContextFromForm(new FormData(), { dayCount: 5 });
  assert.equal(week.ok, true);
  if (week.ok && week.value) {
    assert.equal(week.value.dayCount, 5);
    assert.equal(week.value.topic, null);
    assert.equal(lessonContextToPrompt(week.value), "Days: 5");
  } else {
    assert.fail("carried day count should be kept");
  }

  const more = new FormData();
  more.set("moreLevel", "5th grade");
  const prefixed = lessonContextFromForm(more, { prefix: "more" });
  assert.equal(prefixed.ok, true);
  if (prefixed.ok && prefixed.value) assert.equal(prefixed.value.level, "5th grade");
  else assert.fail("prefixed field should be read");

  const untouched = lessonContextFromForm(new FormData(), { prefix: "more" });
  assert.equal(untouched.ok, true);
  if (untouched.ok) assert.equal(untouched.value, null);

  const badMinutes = new FormData();
  badMinutes.set("classMinutes", "16");
  const minutes = lessonContextFromForm(badMinutes);
  assert.equal(minutes.ok, false);

  const badDensity = new FormData();
  badDensity.set("textDensity", "Regular");
  assert.equal(lessonContextFromForm(badDensity).ok, false);

  const http = new FormData();
  http.set("sourceLinks", "http://example.com/a");
  assert.equal(lessonContextFromForm(http).ok, false);

  const tooMany = new FormData();
  tooMany.set("sourceLinks", "https://a.example https://b.example https://c.example https://d.example");
  assert.equal(lessonContextFromForm(tooMany).ok, false);
});

test("lesson context stays on the teacher's own plan", async () => {
  const db = await openDb();
  const created = await asUser(db, A, "select public.create_blank_plan('Rivers', 1, 'deck') as id");
  const planId = String(created.rows[0]?.id);
  await asUser(db, A, "update plans set lesson_context = $2::jsonb where id = $1::uuid", [
    planId,
    JSON.stringify({ ...emptyLessonContext(), topic: "Rivers" }),
  ]);
  const own = await asUser(db, A, "select lesson_context from plans where id = $1::uuid", [planId]);
  assert.equal((own.rows[0]?.lesson_context as { topic: string }).topic, "Rivers");
  const other = await asUser(db, B, "select lesson_context from plans where id = $1::uuid", [planId]);
  assert.equal(other.rows.length, 0);
  await assert.rejects(asUser(db, A, "update plans set lesson_context = '[]'::jsonb where id = $1::uuid", [planId]));
  await db.close();
});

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
