import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const root = new URL("..", import.meta.url);

test("two teachers cannot see each other's plans or files", async () => {
  const migrationDir = new URL("../supabase/migrations/", import.meta.url);
  const migrationNames = (await readdir(migrationDir)).filter((name) => name.endsWith(".sql")).sort();
  const migrations = await Promise.all(
    migrationNames.map(async (name) => ({ name, sql: await readFile(new URL(name, migrationDir), "utf8") })),
  );
  for (const migration of migrations) {
    assert.equal(/plan_shares|student|class_code|class-code|upvote|quiz/i.test(migration.sql), false, migration.name);
  }
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create extension if not exists pgcrypto;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema if not exists auth;
    create table auth.users (
      id uuid primary key,
      email text
    );
    create or replace function auth.uid() returns uuid
    language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema if not exists storage;
    create table storage.buckets (
      id text primary key,
      name text,
      public boolean
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text,
      name text
    );
    create or replace function storage.foldername(name text) returns text[]
    language sql immutable
    as $$ select string_to_array(name, '/') $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema storage to anon, authenticated;
    grant execute on function storage.foldername(text) to anon, authenticated;
  `);
  for (const migration of migrations) await db.exec(migration.sql);
  await db.exec(`
    insert into auth.users (id, email) values
      ('${A}', 'a@example.com'),
      ('${B}', 'b@example.com');
  `);

  const planA = await asUser(db, A, "select public.create_plan($1::jsonb) as id", [
    JSON.stringify({
      title: "Water",
      dayCount: 1,
      sources: [
        {
          kind: "url",
          title: "Water cycle",
          url: "https://example.com/water",
          position: 0,
          chunks: [{ text: "Rain falls on the land.", chunkIndex: 0 }],
        },
      ],
    }),
  ]);
  const planId = String(planA.rows[0]?.id);
  assert.ok(planId);

  const visibleToA = await asUser(db, A, "select id from plans");
  assert.equal(visibleToA.rows.length, 1);
  const visibleToB = await asUser(db, B, "select id from plans");
  assert.equal(visibleToB.rows.length, 0);
  const chunksForB = await asUser(db, B, "select id from source_chunks");
  assert.equal(chunksForB.rows.length, 0);

  const stolen = await asUser(db, B, "select public.claim_outline($1::uuid, false) as result", [planId]);
  assert.equal((stolen.rows[0]?.result as { state: string }).state, "missing");
  const claimed = await asUser(db, A, "select public.claim_outline($1::uuid, false) as result", [planId]);
  assert.equal((claimed.rows[0]?.result as { state: string }).state, "claimed");
  await asUser(db, A, "select public.store_outline($1::uuid, $2::jsonb)", [
    planId,
    JSON.stringify({ title: "Water", days: [{ title: "Rain", objectives: "See rain.", points: ["Rain falls."] }] }),
  ]);
  const daysForB = await asUser(db, B, "select id from outline_days");
  assert.equal(daysForB.rows.length, 0);

  await assert.rejects(
    asUser(db, A, "insert into plans (user_id, title, day_count) values ($1::uuid, 'Nope', 1)", [B]),
  );
  await assert.rejects(
    asUser(db, B, "insert into decks (plan_id, user_id, day_index, title) values ($1::uuid, auth.uid(), 1, 'Steal')", [planId]),
  );

  await asUser(db, A, "insert into storage.objects (bucket_id, name) values ('sources', $1)", [`${A}/plan/notes.txt`]);
  const filesForB = await asUser(db, B, "select name from storage.objects");
  assert.equal(filesForB.rows.length, 0);
  await assert.rejects(
    asUser(db, B, "insert into storage.objects (bucket_id, name) values ('sources', $1)", [`${A}/plan/other.txt`]),
  );

  await db.exec("begin");
  await db.exec("set local role anon");
  const anonPlans = await db.query<{ id: string }>("select id from plans");
  await db.exec("rollback");
  assert.equal(anonPlans.rows.length, 0);

  const shares = await db.query<{ name: string | null }>("select to_regclass('public.plan_shares')::text as name");
  assert.equal(shares.rows[0]?.name, null);

  const section = await asUser(db, A, "insert into sections (name, position) values ('Rivers', 0) returning id");
  const sectionId = String(section.rows[0]?.id);
  assert.ok(sectionId);
  const hiddenSections = await asUser(db, B, "select id from sections");
  assert.equal(hiddenSections.rows.length, 0);
  await assert.rejects(asUser(db, A, "insert into sections (user_id, name) values ($1::uuid, 'Nope')", [B]));
  await asUser(db, A, "update plans set section_id = $1::uuid where id = $2::uuid", [sectionId, planId]);
  const filed = await asUser(db, A, "select section_id from plans where id = $1::uuid", [planId]);
  assert.equal(String(filed.rows[0]?.section_id), sectionId);
  const stranger = await asUser(db, B, "select section_id from plans");
  assert.equal(stranger.rows.length, 0);
  await asUser(db, A, "select public.note_stage($1::uuid, 'outline', 'running')", [planId]);
  const jobsForB = await asUser(db, B, "select plan_id from generation_jobs");
  assert.equal(jobsForB.rows.length, 0);
  await db.close();
});

test("the app source does not carry the service role key", async () => {
  const files = await walk(path.join(fileUrl(root), "src"));
  const banned = /SUPABASE_SERVICE_ROLE_KEY|sb_secret_/;
  for (const file of files) {
    const text = await readFile(file, "utf8");
    assert.equal(banned.test(text), false, file);
  }
});

async function asUser(
  db: PGlite,
  userId: string,
  sql: string,
  params: unknown[] = [],
): Promise<{ rows: Record<string, unknown>[] }> {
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

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : Promise.resolve([full]);
    }),
  );
  return files.flat();
}

function fileUrl(url: URL): string {
  return url.pathname;
}
