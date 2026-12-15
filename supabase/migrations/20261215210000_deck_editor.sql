alter table public.slides
  add column locked boolean not null default false,
  add column marked boolean not null default false,
  add column elements jsonb check (jsonb_typeof(elements) = 'array');

create table public.slide_images (
  slide_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  foreign key (slide_id, user_id) references public.slides(id, user_id) on delete cascade,
  url text not null,
  alt text not null,
  description text not null,
  source_kind text not null check (source_kind in ('openverse','wikimedia','ai')),
  source_line text not null check (length(btrim(source_line)) > 0),
  license text,
  creator text,
  landing_url text,
  check (source_kind <> 'ai' or source_line = 'AI-generated illustration')
);

create table public.slide_animations (
  slide_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  foreign key (slide_id, user_id) references public.slides(id, user_id) on delete cascade,
  position int not null check (position >= 0),
  primary key (slide_id, position),
  element_id text not null,
  effect text not null check (effect in ('appear','fade','fly_in','zoom','wipe','spin')),
  "start" text not null check ("start" in ('on_click','with_previous','after_previous')),
  direction text,
  duration_ms int not null check (duration_ms >= 0)
);

alter table public.slide_images enable row level security;
alter table public.slide_images force row level security;
alter table public.slide_animations enable row level security;
alter table public.slide_animations force row level security;
create policy slide_images_own on public.slide_images for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy slide_animations_own on public.slide_animations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.slide_images, public.slide_animations to authenticated;
revoke all on public.slide_images, public.slide_animations from public, anon;

-- One usage event per successful illustration, counted by UTC month.
create index ai_usage_images on public.ai_usage(user_id, created_at)
  where operation = 'generateIllustration';

-- Persist a complete snapshot atomically. Keep legacy fields in sync for print and PDF.
create function public.save_editor_deck(p_deck_id uuid, p_slides jsonb, p_title text default null)
returns void language plpgsql security invoker set search_path = public as $$
declare
  plan uuid;
  item jsonb;
  sid uuid;
  pic jsonb;
  pos int := 0;
begin
  select plan_id into strict plan from decks where id = p_deck_id for update;
  if p_title is not null then update decks set title=p_title where id=p_deck_id; end if;
  if p_slides is null or jsonb_array_length(p_slides) = 0 or
     (select count(distinct value->>'id') from jsonb_array_elements(p_slides)) <> jsonb_array_length(p_slides)
  then raise exception 'Invalid slide list'; end if;

  for item in select value from jsonb_array_elements(p_slides) loop
    sid := (item->>'id')::uuid;
    if coalesce(jsonb_array_length(item->'elements'),0) = 0 or
       (select count(distinct nullif(e->>'id','')) from jsonb_array_elements(item->'elements') e
         where e->>'kind' in ('title','body','bullet','image') and jsonb_typeof(e->'text')='string')
         <> jsonb_array_length(item->'elements')
    then raise exception 'Invalid slide elements'; end if;
    if exists (
      select 1 from jsonb_array_elements(item->'animations') a
      where not exists (select 1 from jsonb_array_elements(item->'elements') e where e->>'id'=a->>'elementId')
    ) then raise exception 'Missing animation element'; end if;
    if exists (
      select 1 from jsonb_array_elements(item->'citations') c
      where not exists (select 1 from source_chunks sc where sc.id=(c->>'chunkId')::uuid and sc.plan_id=plan)
    ) then raise exception 'Invalid citation'; end if;

    insert into slides(id, deck_id, plan_id, position, locked, marked, elements, title, bullets, speaker_notes)
    values (sid, p_deck_id, plan, pos, (item->>'locked')::boolean, coalesce((item->>'marked')::boolean,false), item->'elements',
      coalesce((select e->>'text' from jsonb_array_elements(item->'elements') e where e->>'kind'='title' limit 1),''),
      (select coalesce(jsonb_agg(e->>'text' order by n),'[]') from jsonb_array_elements(item->'elements')
        with ordinality as el(e,n) where e->>'kind' in ('body','bullet')),
      coalesce(item->>'notes',''))
    on conflict (id) do update set position=excluded.position, locked=excluded.locked, marked=excluded.marked,
      elements=excluded.elements, title=excluded.title, bullets=excluded.bullets, speaker_notes=excluded.speaker_notes
      where slides.deck_id=p_deck_id;
    if not found then raise exception 'Invalid slide'; end if;
    delete from slide_images where slide_id=sid;
    pic := item->'image';
    if pic is not null and pic <> 'null'::jsonb then
      insert into slide_images(slide_id,url,alt,description,source_kind,source_line,license,creator,landing_url)
      values(sid,pic->>'url',pic->>'alt',pic->>'description',pic->>'sourceKind',pic->>'sourceLine',
        pic->>'license',pic->>'creator',pic->>'landingUrl');
    end if;
    delete from slide_animations where slide_id=sid;
    insert into slide_animations(slide_id,position,element_id,effect,"start",direction,duration_ms)
      select sid,n-1,a->>'elementId',a->>'effect',a->>'start',a->>'direction',(a->>'durationMs')::int
      from jsonb_array_elements(item->'animations') with ordinality as steps(a,n);
    delete from citations where slide_id=sid;
    insert into citations(slide_id,plan_id,chunk_id,target,target_index,claim)
      select sid,plan,(c->>'chunkId')::uuid,c->>'target',(c->>'targetIndex')::int,c->>'claim'
      from jsonb_array_elements(item->'citations') c;
    pos := pos + 1;
  end loop;
  delete from slides where deck_id=p_deck_id and id not in
    (select (value->>'id')::uuid from jsonb_array_elements(p_slides));
end;
$$;
revoke all on function public.save_editor_deck(uuid,jsonb,text) from public, anon;
grant execute on function public.save_editor_deck(uuid,jsonb,text) to authenticated;
