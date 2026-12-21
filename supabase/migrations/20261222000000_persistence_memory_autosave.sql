-- Persistent memory, autosave optimistic concurrency, revisions, atomic quotas, and asset storage.

-- 1. Optimistic concurrency & timestamp columns on decks
alter table public.decks
  add column if not exists version integer not null default 1 check (version >= 1),
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists last_mutation_id text;

-- 2. Persistent teacher style memory & preferences
create table public.teacher_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  style_summary text,
  style_sample_name text,
  style_sample_type text check (style_sample_type is null or style_sample_type in ('pptx', 'pdf')),
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.teacher_profiles enable row level security;
alter table public.teacher_profiles force row level security;

create policy teacher_profiles_own on public.teacher_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.teacher_profiles to authenticated;
revoke all on public.teacher_profiles from public, anon;

-- 3. Deck revision history (auto, manual, and pre-AI checkpoints)
create table public.deck_revisions (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  foreign key (deck_id, user_id) references public.decks(id, user_id) on delete cascade,
  version integer not null check (version >= 1),
  reason text not null check (reason in ('auto', 'manual', 'pre_ai')),
  title text not null,
  slides jsonb not null check (jsonb_typeof(slides) = 'array'),
  created_at timestamptz not null default now()
);

create index deck_revisions_deck_created on public.deck_revisions (deck_id, created_at desc);

alter table public.deck_revisions enable row level security;
alter table public.deck_revisions force row level security;

create policy deck_revisions_own on public.deck_revisions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.deck_revisions to authenticated;
revoke all on public.deck_revisions from public, anon;

-- 4. Atomic AI quota reservations (eliminates TOCTOU races)
create table public.ai_quota_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('usd', 'image')),
  amount numeric(12, 6) not null check (amount > 0),
  status text not null default 'reserved' check (status in ('reserved', 'committed', 'released')),
  idempotency_key text not null check (length(btrim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (user_id, idempotency_key)
);

create index ai_quota_reservations_window on public.ai_quota_reservations (user_id, kind, created_at desc)
  where status in ('reserved', 'committed');

alter table public.ai_quota_reservations enable row level security;
alter table public.ai_quota_reservations force row level security;

create policy ai_quota_reservations_own on public.ai_quota_reservations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.ai_quota_reservations to authenticated;
revoke all on public.ai_quota_reservations from public, anon;

-- 5. Private Storage bucket homeroom_assets (5 MB, PNG/JPEG/WebP) with per-user policies
insert into storage.buckets (id, name, public)
values ('homeroom_assets', 'homeroom_assets', false)
on conflict (id) do nothing;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit'
  ) then
    execute $q$
      update storage.buckets
      set file_size_limit = 5242880,
          allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
      where id = 'homeroom_assets'
    $q$;
  end if;
end $$;

create policy homeroom_assets_read on storage.objects for select to authenticated
  using (
    bucket_id = 'homeroom_assets'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy homeroom_assets_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'homeroom_assets'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy homeroom_assets_update on storage.objects for update to authenticated
  using (
    bucket_id = 'homeroom_assets'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'homeroom_assets'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy homeroom_assets_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'homeroom_assets'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 6. Optimistic-concurrency, idempotent deck save RPC
create or replace function public.save_editor_deck_v2(
  p_deck_id uuid,
  p_expected_version int,
  p_slides jsonb,
  p_title text default null,
  p_mutation_id text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  cur_version int;
  cur_updated_at timestamptz;
  cur_mutation_id text;
  clean_mutation_id text := nullif(btrim(coalesce(p_mutation_id, '')), '');
  new_version int;
  new_updated_at timestamptz;
begin
  select version, updated_at, last_mutation_id
    into cur_version, cur_updated_at, cur_mutation_id
  from public.decks
  where id = p_deck_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;

  -- Idempotent retry of the exact same client mutation
  if clean_mutation_id is not null and cur_mutation_id = clean_mutation_id then
    return jsonb_build_object(
      'ok', true,
      'version', cur_version,
      'updatedAt', cur_updated_at,
      'idempotent', true
    );
  end if;

  if p_expected_version is null or cur_version <> p_expected_version then
    return jsonb_build_object(
      'ok', false,
      'code', 'VERSION_CONFLICT',
      'currentVersion', cur_version,
      'updatedAt', cur_updated_at
    );
  end if;

  perform public.save_editor_deck(p_deck_id, p_slides, p_title);

  update public.decks
  set version = version + 1,
      updated_at = now(),
      last_mutation_id = coalesce(clean_mutation_id, last_mutation_id)
  where id = p_deck_id
  returning version, updated_at into new_version, new_updated_at;

  return jsonb_build_object(
    'ok', true,
    'version', new_version,
    'updatedAt', new_updated_at,
    'idempotent', false
  );
end;
$$;

revoke all on function public.save_editor_deck_v2(uuid, int, jsonb, text, text) from public, anon;
grant execute on function public.save_editor_deck_v2(uuid, int, jsonb, text, text) to authenticated;

-- 7. Atomic AI quota reservation / commit / release RPCs
create or replace function public.reserve_ai_quota(
  p_user_id uuid,
  p_kind text,
  p_amount numeric,
  p_cap numeric,
  p_window_start timestamptz,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  existing_id uuid;
  existing_status text;
  used_total numeric(12, 6);
  new_id uuid;
begin
  if caller is null or p_user_id is null or p_user_id <> caller then
    return jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED');
  end if;

  if p_kind not in ('usd', 'image') or p_amount is null or p_amount <= 0 or p_cap is null or p_cap < 0 then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR');
  end if;

  if p_idempotency_key is null or length(btrim(p_idempotency_key)) = 0 then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR');
  end if;

  -- Serialize quota checks per (user, kind) to eliminate TOCTOU race conditions
  perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':' || p_kind));

  select id, status into existing_id, existing_status
  from public.ai_quota_reservations
  where user_id = p_user_id and idempotency_key = p_idempotency_key;

  if found then
    return jsonb_build_object(
      'ok', true,
      'reservationId', existing_id,
      'status', existing_status,
      'idempotent', true
    );
  end if;

  select coalesce(sum(amount), 0) into used_total
  from public.ai_quota_reservations
  where user_id = p_user_id
    and kind = p_kind
    and status in ('reserved', 'committed')
    and created_at >= p_window_start;

  if used_total + p_amount > p_cap then
    return jsonb_build_object(
      'ok', false,
      'code', 'QUOTA_EXCEEDED',
      'used', used_total,
      'cap', p_cap
    );
  end if;

  insert into public.ai_quota_reservations (user_id, kind, amount, status, idempotency_key)
  values (p_user_id, p_kind, p_amount, 'reserved', p_idempotency_key)
  returning id into new_id;

  return jsonb_build_object(
    'ok', true,
    'reservationId', new_id,
    'status', 'reserved',
    'used', used_total + p_amount,
    'cap', p_cap,
    'idempotent', false
  );
end;
$$;

revoke all on function public.reserve_ai_quota(uuid, text, numeric, numeric, timestamptz, text) from public, anon;
grant execute on function public.reserve_ai_quota(uuid, text, numeric, numeric, timestamptz, text) to authenticated;

create or replace function public.commit_ai_quota(
  p_reservation_id uuid,
  p_actual_amount numeric default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  cur_status text;
begin
  select status into cur_status
  from public.ai_quota_reservations
  where id = p_reservation_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;

  if cur_status = 'committed' then
    return jsonb_build_object('ok', true, 'status', 'committed', 'idempotent', true);
  end if;

  if cur_status = 'released' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR');
  end if;

  update public.ai_quota_reservations
  set status = 'committed',
      amount = case when p_actual_amount is not null and p_actual_amount > 0 then p_actual_amount else amount end,
      settled_at = now()
  where id = p_reservation_id;

  return jsonb_build_object('ok', true, 'status', 'committed', 'idempotent', false);
end;
$$;

revoke all on function public.commit_ai_quota(uuid, numeric) from public, anon;
grant execute on function public.commit_ai_quota(uuid, numeric) to authenticated;

create or replace function public.release_ai_quota(
  p_reservation_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  cur_status text;
begin
  select status into cur_status
  from public.ai_quota_reservations
  where id = p_reservation_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;

  if cur_status = 'released' then
    return jsonb_build_object('ok', true, 'status', 'released', 'idempotent', true);
  end if;

  if cur_status = 'committed' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR');
  end if;

  update public.ai_quota_reservations
  set status = 'released',
      settled_at = now()
  where id = p_reservation_id;

  return jsonb_build_object('ok', true, 'status', 'released', 'idempotent', false);
end;
$$;

revoke all on function public.release_ai_quota(uuid) from public, anon;
grant execute on function public.release_ai_quota(uuid) to authenticated;
