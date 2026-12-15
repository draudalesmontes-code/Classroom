-- Homeroom on Supabase. Run with `supabase db push` or the SQL editor.
-- auth.users, auth.uid(), and storage.* already exist on a Supabase database.

create extension if not exists pgcrypto;

create table plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '',
  day_count int not null check (day_count between 1 and 5),
  status text not null default 'draft' check (status in ('draft', 'outlining', 'outline', 'generating', 'ready', 'error')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index plans_user_updated on plans (user_id, updated_at desc);

create table sources (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('url', 'pdf', 'text')),
  title text not null,
  url text,
  filename text,
  storage_path text,
  position int not null,
  created_at timestamptz not null default now()
);

create index sources_plan on sources (plan_id, position);

create table source_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references sources (id) on delete cascade,
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chunk_index int not null,
  page_number int,
  text text not null,
  char_start int,
  char_end int
);

create index source_chunks_plan on source_chunks (plan_id, chunk_index);
create index source_chunks_source on source_chunks (source_id, chunk_index);

create table outline_days (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day_index int not null check (day_index between 1 and 5),
  title text not null,
  objectives text not null default '',
  position int not null,
  unique (plan_id, day_index)
);

create table outline_points (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references outline_days (id) on delete cascade,
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text text not null,
  position int not null
);

create index outline_points_day on outline_points (day_id, position);

-- Reserved for later: openly licensed search, images from uploads,
-- AI illustrations, and teacher-imported images that need an acknowledgment.
create table media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid references plans (id) on delete cascade,
  source_id uuid references sources (id) on delete set null,
  kind text not null check (kind in ('openverse', 'wikimedia', 'extracted', 'ai_generated', 'teacher_import')),
  license text,
  attribution text,
  acknowledgment_required boolean not null default false,
  url text,
  created_at timestamptz not null default now()
);

create table decks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day_index int not null check (day_index between 1 and 5),
  title text not null,
  unique (plan_id, day_index)
);

create table slides (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references decks (id) on delete cascade,
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position int not null,
  title text not null,
  bullets jsonb not null default '[]'::jsonb,
  speaker_notes text not null default '',
  image_asset_id uuid references media_assets (id) on delete set null,
  image_acknowledgment boolean not null default false,
  style_note text,
  regenerated_from uuid
);

create index slides_deck on slides (deck_id, position);

create table citations (
  id uuid primary key default gen_random_uuid(),
  slide_id uuid not null references slides (id) on delete cascade,
  chunk_id uuid not null references source_chunks (id) on delete cascade,
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target text not null check (target in ('title', 'bullet', 'notes')),
  target_index int not null default 0,
  claim text not null default ''
);

create index citations_slide on citations (slide_id);

create table generation_jobs (
  plan_id uuid not null references plans (id) on delete cascade,
  day_index int not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null check (status in ('running', 'done', 'error')),
  error text,
  updated_at timestamptz not null default now(),
  primary key (plan_id, day_index)
);

create table ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid references plans (id) on delete set null,
  operation text not null,
  model text not null,
  input_tokens int not null,
  output_tokens int not null,
  estimated_cost_usd numeric(12, 6) not null,
  created_at timestamptz not null default now()
);

create index ai_usage_user on ai_usage (user_id, created_at desc);

-- Reserved for later: Google Slides export. PDF bytes are generated on demand.
create table exports (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('pdf', 'google_slides')),
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- Same-user foreign keys: a row cannot point at another teacher's plan, deck, or chunk.
alter table plans add constraint plans_id_user unique (id, user_id);
alter table sources add constraint sources_id_user unique (id, user_id);
alter table sources add constraint sources_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;
alter table source_chunks add constraint source_chunks_id_user unique (id, user_id);
alter table source_chunks add constraint source_chunks_source_user foreign key (source_id, user_id) references sources (id, user_id) on delete cascade;
alter table source_chunks add constraint source_chunks_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;
alter table outline_days add constraint outline_days_id_user unique (id, user_id);
alter table outline_days add constraint outline_days_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;
alter table outline_points add constraint outline_points_day_user foreign key (day_id, user_id) references outline_days (id, user_id) on delete cascade;
alter table outline_points add constraint outline_points_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;
alter table decks add constraint decks_id_user unique (id, user_id);
alter table decks add constraint decks_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;
alter table slides add constraint slides_id_user unique (id, user_id);
alter table slides add constraint slides_deck_user foreign key (deck_id, user_id) references decks (id, user_id) on delete cascade;
alter table slides add constraint slides_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;
alter table citations add constraint citations_slide_user foreign key (slide_id, user_id) references slides (id, user_id) on delete cascade;
alter table citations add constraint citations_chunk_user foreign key (chunk_id, user_id) references source_chunks (id, user_id) on delete cascade;
alter table citations add constraint citations_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;
alter table generation_jobs add constraint generation_jobs_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;
alter table exports add constraint exports_plan_user foreign key (plan_id, user_id) references plans (id, user_id) on delete cascade;

alter table plans enable row level security;
alter table plans force row level security;
alter table sources enable row level security;
alter table sources force row level security;
alter table source_chunks enable row level security;
alter table source_chunks force row level security;
alter table outline_days enable row level security;
alter table outline_days force row level security;
alter table outline_points enable row level security;
alter table outline_points force row level security;
alter table media_assets enable row level security;
alter table media_assets force row level security;
alter table decks enable row level security;
alter table decks force row level security;
alter table slides enable row level security;
alter table slides force row level security;
alter table citations enable row level security;
alter table citations force row level security;
alter table generation_jobs enable row level security;
alter table generation_jobs force row level security;
alter table ai_usage enable row level security;
alter table ai_usage force row level security;
alter table exports enable row level security;
alter table exports force row level security;

create policy plans_own on plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy sources_own on sources for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy source_chunks_own on source_chunks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy outline_days_own on outline_days for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy outline_points_own on outline_points for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy media_assets_own on media_assets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy decks_own on decks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy slides_own on slides for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy citations_own on citations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy generation_jobs_own on generation_jobs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ai_usage_read on ai_usage for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_usage_insert on ai_usage for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy exports_own on exports for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public)
values ('sources', 'sources', false)
on conflict (id) do nothing;

alter table storage.objects enable row level security;

create policy homeroom_sources_read on storage.objects for select to authenticated
  using (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy homeroom_sources_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy homeroom_sources_update on storage.objects for update to authenticated
  using (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy homeroom_sources_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.write_outline(p_plan_id uuid, p_outline jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_day jsonb;
  v_point jsonb;
  v_day_id uuid;
  v_index int := 0;
  v_point_index int;
begin
  if auth.uid() is null then
    raise exception 'Sign in to use Homeroom.';
  end if;
  delete from outline_points where plan_id = p_plan_id;
  delete from outline_days where plan_id = p_plan_id;
  for v_day in select * from jsonb_array_elements(coalesce(p_outline->'days', '[]'::jsonb))
  loop
    v_index := v_index + 1;
    v_day_id := gen_random_uuid();
    insert into outline_days (id, plan_id, user_id, day_index, title, objectives, position)
    values (
      v_day_id,
      p_plan_id,
      auth.uid(),
      v_index,
      left(coalesce(v_day->>'title', ''), 140),
      left(coalesce(v_day->>'objectives', ''), 800),
      v_index - 1
    );
    v_point_index := 0;
    for v_point in select * from jsonb_array_elements(coalesce(v_day->'points', '[]'::jsonb))
    loop
      insert into outline_points (id, day_id, plan_id, user_id, text, position)
      values (gen_random_uuid(), v_day_id, p_plan_id, auth.uid(), left(coalesce(v_point #>> '{}', ''), 400), v_point_index);
      v_point_index := v_point_index + 1;
    end loop;
  end loop;
end;
$fn$;

create or replace function public.create_plan(p_plan jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_id uuid;
  v_source jsonb;
  v_chunk jsonb;
  v_source_id uuid;
  v_path text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to use Homeroom.';
  end if;
  v_id := coalesce(nullif(p_plan->>'id', '')::uuid, gen_random_uuid());
  insert into plans (id, user_id, title, day_count, status)
  values (v_id, auth.uid(), left(coalesce(p_plan->>'title', ''), 140), (p_plan->>'dayCount')::int, 'draft');
  for v_source in select * from jsonb_array_elements(coalesce(p_plan->'sources', '[]'::jsonb))
  loop
    v_source_id := coalesce(nullif(v_source->>'id', '')::uuid, gen_random_uuid());
    v_path := nullif(v_source->>'storagePath', '');
    if v_path is not null and v_path not like auth.uid()::text || '/%' then
      raise exception 'That file path is not yours.';
    end if;
    insert into sources (id, plan_id, user_id, kind, title, url, filename, storage_path, position)
    values (
      v_source_id,
      v_id,
      auth.uid(),
      v_source->>'kind',
      left(coalesce(v_source->>'title', 'Source'), 180),
      nullif(v_source->>'url', ''),
      nullif(v_source->>'filename', ''),
      v_path,
      coalesce((v_source->>'position')::int, 0)
    );
    for v_chunk in select * from jsonb_array_elements(coalesce(v_source->'chunks', '[]'::jsonb))
    loop
      insert into source_chunks (id, source_id, plan_id, user_id, chunk_index, page_number, text, char_start, char_end)
      values (
        coalesce(nullif(v_chunk->>'id', '')::uuid, gen_random_uuid()),
        v_source_id,
        v_id,
        auth.uid(),
        coalesce((v_chunk->>'chunkIndex')::int, 0),
        nullif(v_chunk->>'pageNumber', '')::int,
        left(coalesce(v_chunk->>'text', ''), 8000),
        nullif(v_chunk->>'charStart', '')::int,
        nullif(v_chunk->>'charEnd', '')::int
      );
    end loop;
  end loop;
  return v_id;
end;
$fn$;

create or replace function public.claim_outline(p_plan_id uuid, p_retry boolean)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_status text;
  v_error text;
  v_updated uuid;
begin
  if auth.uid() is null then
    return jsonb_build_object('state', 'missing');
  end if;
  select status, error into v_status, v_error from plans where id = p_plan_id;
  if v_status is null then
    return jsonb_build_object('state', 'missing');
  end if;
  if v_status in ('outline', 'generating', 'ready') then
    return jsonb_build_object('state', 'ready');
  end if;
  if v_status = 'error' and not coalesce(p_retry, false) then
    return jsonb_build_object('state', 'blocked', 'error', coalesce(v_error, 'The outline did not draft. Try again.'));
  end if;
  update plans
    set status = 'outlining', error = null, updated_at = now()
    where id = p_plan_id
      and (
        status = 'draft'
        or (status = 'error' and coalesce(p_retry, false))
        or (status = 'outlining' and updated_at < now() - interval '2 minutes')
      )
    returning id into v_updated;
  if v_updated is not null then
    return jsonb_build_object('state', 'claimed');
  end if;
  select status, error into v_status, v_error from plans where id = p_plan_id;
  if v_status is null then
    return jsonb_build_object('state', 'missing');
  end if;
  if v_status in ('outline', 'ready', 'generating') then
    return jsonb_build_object('state', 'ready');
  end if;
  if v_status = 'error' then
    return jsonb_build_object('state', 'blocked', 'error', coalesce(v_error, 'The outline did not draft. Try again.'));
  end if;
  return jsonb_build_object('state', 'pending');
end;
$fn$;

create or replace function public.store_outline(p_plan_id uuid, p_outline jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_status text;
begin
  select status into v_status from plans where id = p_plan_id for update;
  if v_status is null then
    raise exception 'That plan was not found.';
  end if;
  if v_status <> 'outlining' then
    raise exception 'The outline was already saved. Refresh the page.';
  end if;
  perform public.write_outline(p_plan_id, p_outline);
  update plans
    set title = case when title = '' then left(coalesce(p_outline->>'title', ''), 140) else title end,
        status = 'outline',
        error = null,
        updated_at = now()
    where id = p_plan_id and status = 'outlining';
end;
$fn$;

create or replace function public.save_outline(p_plan_id uuid, p_outline jsonb, p_approve boolean)
returns void
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_status text;
begin
  select status into v_status from plans where id = p_plan_id for update;
  if v_status is null then
    raise exception 'That plan was not found.';
  end if;
  if v_status <> 'outline' then
    raise exception 'This outline is already locked in.';
  end if;
  perform public.write_outline(p_plan_id, p_outline);
  update plans
    set title = left(coalesce(p_outline->>'title', ''), 140),
        status = case when p_approve then 'generating' else 'outline' end,
        error = null,
        updated_at = now()
    where id = p_plan_id;
end;
$fn$;

create or replace function public.set_plan_error(p_plan_id uuid, p_message text, p_from_status text)
returns void
language plpgsql
security invoker
set search_path = public
as $fn$
begin
  update plans
    set status = 'error', error = left(p_message, 280), updated_at = now()
    where id = p_plan_id and status = p_from_status;
end;
$fn$;

create or replace function public.claim_day(p_plan_id uuid, p_day int, p_retry boolean)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_status text;
  v_error text;
  v_updated timestamptz;
  v_age interval;
  v_slides int;
  v_job uuid;
begin
  if auth.uid() is null then
    return jsonb_build_object('state', 'blocked', 'error', 'Sign in to use Homeroom.');
  end if;
  if not exists (select 1 from plans where id = p_plan_id) then
    return jsonb_build_object('state', 'missing');
  end if;
  select count(*) into v_slides
    from slides s
    join decks d on d.id = s.deck_id
    where d.plan_id = p_plan_id and d.day_index = p_day;
  if v_slides > 0 then
    return jsonb_build_object('state', 'ready');
  end if;
  insert into generation_jobs (plan_id, day_index, user_id, status, updated_at)
  values (p_plan_id, p_day, auth.uid(), 'running', now())
  on conflict (plan_id, day_index) do nothing
  returning plan_id into v_job;
  if v_job is not null then
    return jsonb_build_object('state', 'claimed');
  end if;
  select status, error, now() - updated_at into v_status, v_error, v_age
    from generation_jobs where plan_id = p_plan_id and day_index = p_day;
  if v_status is null then
    return jsonb_build_object('state', 'pending');
  end if;
  if v_status = 'running' and v_age < interval '3 minutes' then
    return jsonb_build_object('state', 'pending');
  end if;
  if v_status = 'error' and not coalesce(p_retry, false) then
    return jsonb_build_object('state', 'blocked', 'error', coalesce(v_error, 'That day did not write. Try again.'));
  end if;
  update generation_jobs
    set status = 'running', error = null, updated_at = now()
    where plan_id = p_plan_id and day_index = p_day
      and (
        (status = 'running' and updated_at < now() - interval '3 minutes')
        or (status = 'error' and coalesce(p_retry, false))
        or status = 'done'
      )
    returning updated_at into v_updated;
  if v_updated is null then
    return jsonb_build_object('state', 'pending');
  end if;
  delete from decks d
    where d.plan_id = p_plan_id and d.day_index = p_day
      and not exists (select 1 from slides s where s.deck_id = d.id);
  select count(*) into v_slides
    from slides s
    join decks d on d.id = s.deck_id
    where d.plan_id = p_plan_id and d.day_index = p_day;
  if v_slides > 0 then
    return jsonb_build_object('state', 'ready');
  end if;
  return jsonb_build_object('state', 'claimed');
end;
$fn$;

create or replace function public.insert_deck(p_plan_id uuid, p_day int, p_title text, p_slides jsonb)
returns boolean
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_deck uuid;
  v_slide jsonb;
  v_cite jsonb;
  v_slide_id uuid;
  v_chunk uuid;
  v_position int := 0;
begin
  if auth.uid() is null then
    raise exception 'Sign in to use Homeroom.';
  end if;
  insert into decks (id, plan_id, user_id, day_index, title)
  values (gen_random_uuid(), p_plan_id, auth.uid(), p_day, left(coalesce(p_title, ''), 140))
  on conflict (plan_id, day_index) do nothing
  returning id into v_deck;
  if v_deck is null then
    return false;
  end if;
  for v_slide in select * from jsonb_array_elements(coalesce(p_slides, '[]'::jsonb))
  loop
    v_slide_id := gen_random_uuid();
    insert into slides (id, deck_id, plan_id, user_id, position, title, bullets, speaker_notes)
    values (
      v_slide_id,
      v_deck,
      p_plan_id,
      auth.uid(),
      v_position,
      left(coalesce(v_slide->>'title', ''), 140),
      coalesce(v_slide->'bullets', '[]'::jsonb),
      left(coalesce(v_slide->>'notes', ''), 8000)
    );
    for v_cite in select * from jsonb_array_elements(coalesce(v_slide->'citations', '[]'::jsonb))
    loop
      begin
        v_chunk := (v_cite->>'chunkId')::uuid;
      exception when invalid_text_representation then
        continue;
      end;
      if not exists (
        select 1 from source_chunks sc
        where sc.id = v_chunk and sc.plan_id = p_plan_id and sc.user_id = auth.uid()
      ) then
        continue;
      end if;
      if coalesce(v_cite->>'target', '') not in ('title', 'bullet') then
        continue;
      end if;
      insert into citations (id, slide_id, chunk_id, plan_id, user_id, target, target_index, claim)
      values (
        gen_random_uuid(),
        v_slide_id,
        v_chunk,
        p_plan_id,
        auth.uid(),
        v_cite->>'target',
        coalesce((v_cite->>'targetIndex')::int, 0),
        left(coalesce(v_cite->>'claim', ''), 400)
      );
    end loop;
    v_position := v_position + 1;
  end loop;
  return true;
end;
$fn$;

create or replace function public.mark_ready(p_plan_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_id uuid;
begin
  update plans
    set status = 'ready', error = null, updated_at = now()
    where id = p_plan_id
      and status in ('generating', 'error', 'ready')
      and (
        select count(*) from decks d
        where d.plan_id = plans.id
          and exists (select 1 from slides s where s.deck_id = d.id)
      ) >= day_count
    returning id into v_id;
  return v_id is not null;
end;
$fn$;

create or replace function public.finish_day(p_plan_id uuid, p_day int)
returns boolean
language plpgsql
security invoker
set search_path = public
as $fn$
begin
  update generation_jobs
    set status = 'done', error = null, updated_at = now()
    where plan_id = p_plan_id and day_index = p_day;
  return public.mark_ready(p_plan_id);
end;
$fn$;

create or replace function public.fail_day(p_plan_id uuid, p_day int, p_message text)
returns void
language plpgsql
security invoker
set search_path = public
as $fn$
begin
  update generation_jobs
    set status = 'error', error = left(p_message, 280), updated_at = now()
    where plan_id = p_plan_id and day_index = p_day;
  update plans
    set status = 'error', error = left(p_message, 280), updated_at = now()
    where id = p_plan_id and status = 'generating';
end;
$fn$;

create or replace function public.save_slide(
  p_plan_id uuid,
  p_slide_id uuid,
  p_title text,
  p_bullets jsonb,
  p_notes text,
  p_citations jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_cite jsonb;
  v_chunk uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to use Homeroom.';
  end if;
  update slides
    set title = left(p_title, 140),
        bullets = coalesce(p_bullets, '[]'::jsonb),
        speaker_notes = left(coalesce(p_notes, ''), 8000)
    where id = p_slide_id and plan_id = p_plan_id;
  if not found then
    raise exception 'That slide was not found.';
  end if;
  delete from citations where slide_id = p_slide_id;
  for v_cite in select * from jsonb_array_elements(coalesce(p_citations, '[]'::jsonb))
  loop
    begin
      v_chunk := (v_cite->>'chunkId')::uuid;
    exception when invalid_text_representation then
      continue;
    end;
    if not exists (
      select 1 from source_chunks sc
      where sc.id = v_chunk and sc.plan_id = p_plan_id and sc.user_id = auth.uid()
    ) then
      continue;
    end if;
    if coalesce(v_cite->>'target', '') not in ('title', 'bullet') then
      continue;
    end if;
    insert into citations (id, slide_id, chunk_id, plan_id, user_id, target, target_index, claim)
    values (
      gen_random_uuid(),
      p_slide_id,
      v_chunk,
      p_plan_id,
      auth.uid(),
      v_cite->>'target',
      coalesce((v_cite->>'targetIndex')::int, 0),
      left(coalesce(v_cite->>'claim', ''), 400)
    );
  end loop;
end;
$fn$;

grant select, insert, update, delete on
  plans, sources, source_chunks, outline_days, outline_points, media_assets,
  decks, slides, citations, generation_jobs, exports
  to authenticated;
grant select, insert on ai_usage to authenticated;
grant select on
  plans, sources, source_chunks, outline_days, outline_points, media_assets,
  decks, slides, citations, generation_jobs, ai_usage, exports
  to anon;

grant usage on schema storage to authenticated;
grant select on storage.buckets to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;

revoke all on function public.write_outline(uuid, jsonb) from public, anon;
revoke all on function public.create_plan(jsonb) from public, anon;
revoke all on function public.claim_outline(uuid, boolean) from public, anon;
revoke all on function public.store_outline(uuid, jsonb) from public, anon;
revoke all on function public.save_outline(uuid, jsonb, boolean) from public, anon;
revoke all on function public.set_plan_error(uuid, text, text) from public, anon;
revoke all on function public.claim_day(uuid, int, boolean) from public, anon;
revoke all on function public.insert_deck(uuid, int, text, jsonb) from public, anon;
revoke all on function public.mark_ready(uuid) from public, anon;
revoke all on function public.finish_day(uuid, int) from public, anon;
revoke all on function public.fail_day(uuid, int, text) from public, anon;
revoke all on function public.save_slide(uuid, uuid, text, jsonb, text, jsonb) from public, anon;

grant execute on function public.write_outline(uuid, jsonb) to authenticated;
grant execute on function public.create_plan(jsonb) to authenticated;
grant execute on function public.claim_outline(uuid, boolean) to authenticated;
grant execute on function public.store_outline(uuid, jsonb) to authenticated;
grant execute on function public.save_outline(uuid, jsonb, boolean) to authenticated;
grant execute on function public.set_plan_error(uuid, text, text) to authenticated;
grant execute on function public.claim_day(uuid, int, boolean) to authenticated;
grant execute on function public.insert_deck(uuid, int, text, jsonb) to authenticated;
grant execute on function public.mark_ready(uuid) to authenticated;
grant execute on function public.finish_day(uuid, int) to authenticated;
grant execute on function public.fail_day(uuid, int, text) to authenticated;
grant execute on function public.save_slide(uuid, uuid, text, jsonb, text, jsonb) to authenticated;
