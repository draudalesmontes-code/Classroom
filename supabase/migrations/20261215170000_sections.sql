-- Folders for a teacher's plans, and named generation stages.

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  position int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.sections add constraint sections_id_user unique (id, user_id);
create index sections_user_position on public.sections (user_id, position);

alter table public.plans add column section_id uuid;
alter table public.plans add constraint plans_section_user
  foreign key (section_id, user_id) references public.sections (id, user_id) on delete set null (section_id);

alter table public.sections enable row level security;
alter table public.sections force row level security;

create policy sections_own on public.sections for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.sections to authenticated;
grant select on public.sections to anon;

alter table public.generation_jobs add column stage text not null default 'slides'
  check (stage in ('sources', 'outline', 'slides'));

alter table public.generation_jobs drop constraint generation_jobs_pkey;
alter table public.generation_jobs add primary key (plan_id, stage, day_index);

create or replace function public.note_stage(p_plan_id uuid, p_stage text, p_status text)
returns void
language plpgsql
security invoker
set search_path = public
as $fn$
begin
  if auth.uid() is null then
    raise exception 'Sign in to use Homeroom.';
  end if;
  if p_stage not in ('sources', 'outline') or p_status not in ('running', 'done', 'error') then
    raise exception 'That plan was not found.';
  end if;
  if not exists (select 1 from plans where id = p_plan_id) then
    raise exception 'That plan was not found.';
  end if;
  insert into generation_jobs (plan_id, day_index, user_id, status, stage, updated_at)
  values (p_plan_id, 0, auth.uid(), p_status, p_stage, now())
  on conflict (plan_id, stage, day_index) do update
    set status = excluded.status, error = null, updated_at = now();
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
  insert into generation_jobs (plan_id, day_index, user_id, status, stage, updated_at)
  values (p_plan_id, p_day, auth.uid(), 'running', 'slides', now())
  on conflict (plan_id, stage, day_index) do nothing
  returning plan_id into v_job;
  if v_job is not null then
    return jsonb_build_object('state', 'claimed');
  end if;
  select status, error, now() - updated_at into v_status, v_error, v_age
    from generation_jobs
    where plan_id = p_plan_id and day_index = p_day and stage = 'slides';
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
    where plan_id = p_plan_id and day_index = p_day and stage = 'slides'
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

create or replace function public.finish_day(p_plan_id uuid, p_day int)
returns boolean
language plpgsql
security invoker
set search_path = public
as $fn$
begin
  update generation_jobs
    set status = 'done', error = null, updated_at = now()
    where plan_id = p_plan_id and day_index = p_day and stage = 'slides';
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
    where plan_id = p_plan_id and day_index = p_day and stage = 'slides';
  update plans
    set status = 'error', error = left(p_message, 280), updated_at = now()
    where id = p_plan_id and status = 'generating';
end;
$fn$;

revoke all on function public.note_stage(uuid, text, text) from public, anon;
grant execute on function public.note_stage(uuid, text, text) to authenticated;
