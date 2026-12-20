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
  if coalesce(jsonb_array_length(p_outline->'days'), 0) not between 1 and 5 then
    raise exception 'Choose between 1 and 5 days.';
  end if;
  perform public.write_outline(p_plan_id, p_outline);
  update plans
    set title = left(coalesce(p_outline->>'title', ''), 140),
        day_count = jsonb_array_length(p_outline->'days'),
        lesson_context = jsonb_set(lesson_context, '{dayCount}', to_jsonb(jsonb_array_length(p_outline->'days'))),
        status = case when p_approve then 'generating' else 'outline' end,
        error = null,
        updated_at = now()
    where id = p_plan_id;
end;
$fn$;
