import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const root = new URL("..", import.meta.url);

async function database() {
  const migrationDir = new URL("../supabase/migrations/", import.meta.url);
  const migrationNames = (await readdir(migrationDir)).filter((name) => name.endsWith(".sql")).sort();
  const migrations = await Promise.all(
    migrationNames.map(async (name) => ({ name, sql: await readFile(new URL(name, migrationDir), "utf8") })),
  );
  for (const migration of migrations) {
    assert.equal(
      /plan_shares|student|class_code|class-code|upvote|quiz/i.test(migration.sql),
      false,
      migration.name,
    );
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

  return db;
}

test("editor snapshots are atomic, owner-only and limited to supported effects", async (t) => {
  const db = await database();
  t.after(() => db.close());
  await asUser(db, A, "select create_blank_plan('Leaf',1,'deck')");
  const { id, deck_id, plan_id } = (await asUser(db, A, "select * from slides")).rows[0]!;
  const slide = {
    id,
    locked: true,
    marked: true,
    elements: [{ id: "title", kind: "title", text: "Light", position: 0 }],
    image: {
      url: "https://example.com/leaf",
      alt: "Leaf",
      description: "Green leaf",
      sourceKind: "ai",
      sourceLine: "AI-generated illustration",
    },
    animations: [{ elementId: "title", effect: "fade", start: "on_click", durationMs: 650 }],
    citations: [],
  };
  const save = (user: string) =>
    asUser(db, user, "select save_editor_deck($1,$2,$3)", [deck_id, JSON.stringify([slide]), "Sunlight"]);
  await assert.rejects(
    asUser(
      db,
      B,
      "insert into slide_images(slide_id,url,alt,description,source_kind,source_line) values($1,'x','x','x','ai','AI-generated illustration')",
      [id],
    ),
    /foreign key/,
  );
  await save(A);
  assert.equal((await asUser(db, A, "select title from decks")).rows[0]!.title, "Sunlight");
  for (const table of ["slide_images", "slide_animations"]) {
    assert.equal(
      (await db.query("select has_table_privilege('anon',$1,'SELECT,INSERT,UPDATE,DELETE') as allowed", [table]))
        .rows[0]!.allowed,
      false,
    );
  }
  await assert.rejects(save(B));
  for (const [table, change] of [
    ["slides", "locked=false, marked=false"],
    ["slide_images", "alt='X'"],
    ["slide_animations", "effect='spin'"],
  ]) {
    assert.equal((await asUser(db, A, "select * from " + table)).rows.length, 1);
    assert.deepEqual((await asUser(db, B, "select * from " + table)).rows, []);
    assert.deepEqual((await asUser(db, B, "update " + table + " set " + change + " returning *")).rows, []);
  }
  await assert.rejects(
    asUser(db, B, "insert into slides(deck_id,plan_id,position,title,locked) values($1,$2,2,'X',true)", [
      deck_id,
      plan_id,
    ]),
    /foreign key/,
  );
  await assert.rejects(
    asUser(
      db,
      B,
      `insert into slide_animations(slide_id,position,element_id,effect,"start",duration_ms) values($1,2,'title','fade','on_click',100)`,
      [id],
    ),
    /foreign key/,
  );
  slide.locked = false;
  slide.marked = false;
  slide.animations[0]!.effect = "bounce";
  await assert.rejects(save(A), /slide_animations_effect_check/);
  assert.deepEqual((await asUser(db, A, "select locked,marked,title from slides")).rows, [
    { locked: true, marked: true, title: "Light" },
  ]);
});

test("two teachers cannot see each other's plans or files", async () => {
  const db = await database();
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
    JSON.stringify({
      title: "Water",
      days: [{ title: "Rain", objectives: "See rain.", points: ["Rain falls."] }],
    }),
  ]);
  const save = (length: number, approve = false) => asUser(db, A, "select public.save_outline($1, $2, $3)", [
    planId, JSON.stringify({ title: "Water", days: Array(length).fill({ title: "Rain", points: ["Rain falls."] }) }), approve,
  ]);
  const counts = async () => (await asUser(db, A,
    "select day_count, status, (select count(*)::int from outline_days where plan_id = $1) as days from plans where id = $1",
    [planId])).rows[0];
  await asUser(db, A, "update plans set lesson_context = $2 where id = $1", [
    planId, JSON.stringify({ classMinutes: 45, dayCount: 1 }),
  ]);
  await save(5);
  const updated = await asUser(db, A, "select lesson_context from plans where id = $1", [planId]);
  assert.deepEqual(updated.rows[0]?.lesson_context, { classMinutes: 45, dayCount: 5 });
  await assert.rejects(save(0));
  await assert.rejects(save(6));
  assert.deepEqual(await counts(), { day_count: 5, status: "outline", days: 5 });
  await save(1, true);
  assert.deepEqual(await counts(), { day_count: 1, status: "generating", days: 1 });
  const daysForB = await asUser(db, B, "select id from outline_days");
  assert.equal(daysForB.rows.length, 0);

  await assert.rejects(
    asUser(db, A, "insert into plans (user_id, title, day_count) values ($1::uuid, 'Nope', 1)", [B]),
  );
  await assert.rejects(
    asUser(
      db,
      B,
      "insert into decks (plan_id, user_id, day_index, title) values ($1::uuid, auth.uid(), 1, 'Steal')",
      [planId],
    ),
  );

  await asUser(db, A, "insert into storage.objects (bucket_id, name) values ('sources', $1)", [
    `${A}/plan/notes.txt`,
  ]);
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

test("the demo deck can be seeded with real slide ids and inline source links", async (t) => {
  const db = await database();
  t.after(() => db.close());
  const { sampleSeed } = await import("../src/lib/editor/sample-deck");
  const ids = (n: number) => Array.from({ length: n }, () => crypto.randomUUID());
  const { plan, deck } = sampleSeed(crypto.randomUUID(), ids(8), ids(3));
  const created = await asUser(db, A, "select create_plan($1) as id", [JSON.stringify(plan)]);
  await asUser(db, A, "insert into decks(id,plan_id,day_index,title) values($1,$2,1,$3)", [
    deck.id,
    created.rows[0]!.id,
    deck.title,
  ]);
  await asUser(db, A, "select save_editor_deck($1,$2)", [deck.id, JSON.stringify(deck.slides)]);
  assert.equal((await asUser(db, A, "select * from slides")).rows.length, 8);
  assert.equal((await asUser(db, A, "select distinct chunk_id from citations")).rows.length, 3);
  assert.equal(
    (await asUser(db, A, "select source_line from slide_images")).rows[0]!.source_line,
    deck.slides[3]!.image!.sourceLine,
  );
});


test("new persistence tables and homeroom_assets bucket enforce cross-tenant RLS and revoke anon", async (t) => {
  const db = await database();
  t.after(() => db.close());

  for (const table of ["teacher_profiles", "deck_revisions", "ai_quota_reservations"]) {
    assert.equal(
      (await db.query("select has_table_privilege('anon',$1,'SELECT,INSERT,UPDATE,DELETE') as p", [table])).rows[0]!.p,
      false,
      `anon must not have privileges on ${table}`,
    );
  }

  // Teacher A creates a plan/deck, profile, revision, quota reservation, and homeroom_assets object
  await asUser(db, A, "select create_blank_plan('Atoms',1,'deck')");
  const deckId = String((await asUser(db, A, "select id from decks")).rows[0]!.id);

  await asUser(
    db,
    A,
    "insert into teacher_profiles(user_id, style_summary, style_sample_name, style_sample_type, preferences) values($1::uuid, 'Concise bullets', 'chem.pptx', 'pptx', $2::jsonb)",
    [A, JSON.stringify({ defaultTheme: "science-lab" })],
  );
  await asUser(
    db,
    A,
    "insert into deck_revisions(deck_id, user_id, version, reason, title, slides) values($1::uuid, $2::uuid, 1, 'manual', 'Atoms', '[]'::jsonb)",
    [deckId, A],
  );
  await asUser(
    db,
    A,
    "insert into storage.objects(bucket_id, name) values('homeroom_assets', $1)",
    [`${A}/${deckId}/diagram.png`],
  );

  // Teacher B cannot see any of Teacher A's rows or storage objects
  assert.equal((await asUser(db, B, "select * from teacher_profiles")).rows.length, 0);
  assert.equal((await asUser(db, B, "select * from deck_revisions")).rows.length, 0);
  assert.equal((await asUser(db, B, "select * from storage.objects where bucket_id = 'homeroom_assets'")).rows.length, 0);

  // Teacher B cannot insert into Teacher A's profile, revisions, or homeroom_assets folder
  await assert.rejects(
    asUser(db, B, "insert into teacher_profiles(user_id, style_summary) values($1::uuid, 'Steal')", [A]),
  );
  await assert.rejects(
    asUser(
      db,
      B,
      "insert into deck_revisions(deck_id, user_id, version, reason, title, slides) values($1::uuid, $2::uuid, 1, 'manual', 'Steal', '[]'::jsonb)",
      [deckId, B],
    ),
  );
  await assert.rejects(
    asUser(
      db,
      B,
      "insert into storage.objects(bucket_id, name) values('homeroom_assets', $1)",
      [`${A}/${deckId}/evil.png`],
    ),
  );
});

test("save_editor_deck_v2 enforces optimistic concurrency (VERSION_CONFLICT) and mutation idempotency", async (t) => {
  const db = await database();
  t.after(() => db.close());

  await asUser(db, A, "select create_blank_plan('Gravity',1,'deck')");
  const slideRow = (await asUser(db, A, "select id, deck_id from slides")).rows[0]!;
  const slideId = String(slideRow.id);
  const deckId = String(slideRow.deck_id);

  const slidesJson = JSON.stringify([
    {
      id: slideId,
      locked: false,
      marked: false,
      elements: [{ id: "title", kind: "title", text: "Gravity v2", position: 0 }],
      animations: [],
      citations: [],
    },
  ]);

  // First v2 save: expected_version = 1 -> succeeds, bumps to version 2
  const r1 = (
    await asUser(db, A, "select save_editor_deck_v2($1::uuid, 1, $2::jsonb, 'Gravity v2', 'mut-1') as res", [
      deckId,
      slidesJson,
    ])
  ).rows[0]!.res as { ok: boolean; version: number; idempotent: boolean };
  assert.equal(r1.ok, true);
  assert.equal(r1.version, 2);
  assert.equal(r1.idempotent, false);

  // Repeat exact same mutation_id -> idempotent success, still version 2
  const r1Repeat = (
    await asUser(db, A, "select save_editor_deck_v2($1::uuid, 1, $2::jsonb, 'Gravity v2', 'mut-1') as res", [
      deckId,
      slidesJson,
    ])
  ).rows[0]!.res as { ok: boolean; version: number; idempotent: boolean };
  assert.equal(r1Repeat.ok, true);
  assert.equal(r1Repeat.version, 2);
  assert.equal(r1Repeat.idempotent, true);

  // New mutation with stale expected_version = 1 -> VERSION_CONFLICT reporting currentVersion = 2
  const conflict = (
    await asUser(db, A, "select save_editor_deck_v2($1::uuid, 1, $2::jsonb, 'Stale', 'mut-stale') as res", [
      deckId,
      slidesJson,
    ])
  ).rows[0]!.res as { ok: boolean; code: string; currentVersion: number };
  assert.equal(conflict.ok, false);
  assert.equal(conflict.code, "VERSION_CONFLICT");
  assert.equal(conflict.currentVersion, 2);

  // Teacher B cannot save Teacher A's deck -> NOT_FOUND under RLS
  const cross = (
    await asUser(db, B, "select save_editor_deck_v2($1::uuid, 2, $2::jsonb, 'Hijack', 'mut-b') as res", [
      deckId,
      slidesJson,
    ])
  ).rows[0]!.res as { ok: boolean; code: string };
  assert.equal(cross.ok, false);
  assert.equal(cross.code, "NOT_FOUND");
});

test("reserve_ai_quota enforces caps atomically, supports idempotency, commit, release, and blocks spoofing", async (t) => {
  const db = await database();
  t.after(() => db.close());

  const windowStart = new Date(Date.now() - 3600_000).toISOString();

  // Reserve $1.50 against $2.00 cap -> succeeds
  const res1 = (
    await asUser(
      db,
      A,
      "select reserve_ai_quota($1::uuid, 'usd', 1.5, 2.0, $2::timestamptz, 'key-1') as res",
      [A, windowStart],
    )
  ).rows[0]!.res as { ok: boolean; reservationId: string; idempotent: boolean };
  assert.equal(res1.ok, true);
  assert.equal(res1.idempotent, false);

  // Idempotent repeat returns same reservationId without double-counting
  const res1Again = (
    await asUser(
      db,
      A,
      "select reserve_ai_quota($1::uuid, 'usd', 1.5, 2.0, $2::timestamptz, 'key-1') as res",
      [A, windowStart],
    )
  ).rows[0]!.res as { ok: boolean; reservationId: string; idempotent: boolean };
  assert.equal(res1Again.ok, true);
  assert.equal(res1Again.reservationId, res1.reservationId);
  assert.equal(res1Again.idempotent, true);

  // Second reservation for $0.75 exceeds $2.00 cap -> QUOTA_EXCEEDED
  const exceeded = (
    await asUser(
      db,
      A,
      "select reserve_ai_quota($1::uuid, 'usd', 0.75, 2.0, $2::timestamptz, 'key-2') as res",
      [A, windowStart],
    )
  ).rows[0]!.res as { ok: boolean; code: string };
  assert.equal(exceeded.ok, false);
  assert.equal(exceeded.code, "QUOTA_EXCEEDED");

  // Releasing res1 frees the $1.50 so key-2 now succeeds
  const rel = (
    await asUser(db, A, "select release_ai_quota($1::uuid) as res", [res1.reservationId])
  ).rows[0]!.res as { ok: boolean; status: string };
  assert.equal(rel.ok, true);
  assert.equal(rel.status, "released");

  const res2 = (
    await asUser(
      db,
      A,
      "select reserve_ai_quota($1::uuid, 'usd', 0.75, 2.0, $2::timestamptz, 'key-2') as res",
      [A, windowStart],
    )
  ).rows[0]!.res as { ok: boolean; reservationId: string };
  assert.equal(res2.ok, true);

  const committed = (
    await asUser(db, A, "select commit_ai_quota($1::uuid, 0.50) as res", [res2.reservationId])
  ).rows[0]!.res as { ok: boolean; status: string };
  assert.equal(committed.ok, true);
  assert.equal(committed.status, "committed");

  // Teacher B cannot spoof Teacher A's user_id or read Teacher A's reservations
  const spoof = (
    await asUser(
      db,
      B,
      "select reserve_ai_quota($1::uuid, 'usd', 0.1, 2.0, $2::timestamptz, 'spoof-1') as res",
      [A, windowStart],
    )
  ).rows[0]!.res as { ok: boolean; code: string };
  assert.equal(spoof.ok, false);
  assert.equal(spoof.code, "UNAUTHORIZED");
  assert.equal((await asUser(db, B, "select * from ai_quota_reservations")).rows.length, 0);
});
