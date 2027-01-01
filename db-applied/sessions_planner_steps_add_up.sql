-- 1 January 2027 (rule set section 25): when a function inserts a session whose steps do not add up to its minutes, the longest step
-- without a repeat takes the difference, so the watch and the page show the same length. If no step can take it, the minutes follow the steps.
create or replace function public.sessions_planner_distance() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare total numeric; i int; m numeric; d numeric;
begin
  if current_user <> 'service_role' then return new; end if;
  if coalesce(new.steps::text, '') not like '%"km"%' then new.distance_km := null; end if;
  if new.distance_km is not null and not exists (select 1 from jsonb_array_elements(new.steps) e where jsonb_typeof(e->'km') = 'number') then new.distance_km := null; end if;
  if new.minutes > 0 and jsonb_typeof(new.steps) = 'array' and jsonb_array_length(new.steps) > 0 then
    select sum((e->>'min')::numeric * greatest(coalesce((e->>'repeat')::int, 1), 1)) into total from jsonb_array_elements(new.steps) e;
    d := new.minutes - total;
    if total > 0 and d <> 0 then
      select o - 1, (e->>'min')::numeric into i, m from jsonb_array_elements(new.steps) with ordinality q(e, o)
        where coalesce((e->>'repeat')::int, 1) <= 1 order by (e->>'min')::numeric desc, o limit 1;
      if i is not null and m + d >= 3 and abs(d) <= m / 2 then new.steps := jsonb_set(new.steps, array[i::text, 'min'], to_jsonb(m + d));
      else new.minutes := round(total); end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.sessions_planner_distance() from public, anon, authenticated;
