-- A teacher can start a blank deck or a blank week without calling a model.

create or replace function public.create_blank_plan(p_title text, p_days int, p_kind text)
returns uuid
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_id uuid;
  v_deck uuid;
  v_title text;
  v_day int;
begin
  if auth.uid() is null then
    raise exception 'Sign in to use Homeroom.';
  end if;
  if p_kind is null or p_kind not in ('deck', 'week') then
    raise exception 'Choose between 1 and 5 days.';
  end if;
  if p_kind = 'deck' then
    p_days := 1;
  end if;
  if p_days is null or p_days < 1 or p_days > 5 then
    raise exception 'Choose between 1 and 5 days.';
  end if;
  v_title := left(btrim(coalesce(p_title, '')), 140);
  if p_kind = 'deck' and v_title = '' then
    v_title := 'Untitled deck';
  end if;
  insert into plans (id, user_id, title, day_count, status)
  values (gen_random_uuid(), auth.uid(), v_title, p_days, 'ready')
  returning id into v_id;
  if p_kind = 'deck' then
    insert into decks (plan_id, user_id, day_index, title)
    values (v_id, auth.uid(), 1, v_title)
    returning id into v_deck;
    insert into slides (deck_id, plan_id, user_id, position, title, bullets, speaker_notes)
    values (v_deck, v_id, auth.uid(), 0, v_title, '[]'::jsonb, '');
  else
    for v_day in 1..p_days loop
      insert into outline_days (plan_id, user_id, day_index, title, objectives, position)
      values (v_id, auth.uid(), v_day, 'Day ' || v_day::text, '', v_day);
    end loop;
  end if;
  return v_id;
end;
$fn$;

revoke all on function public.create_blank_plan(text, int, text) from public, anon;
grant execute on function public.create_blank_plan(text, int, text) to authenticated;
