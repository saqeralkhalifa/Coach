-- 1 January 2027, audit of what reaches the watch. Replaces the function of the trigger sessions_time_or_distance.
-- When only the minutes of a session change (a human coach in the coach area, for example), its steps now change with them, because
-- the watch follows the steps. A distance session becomes a time session, and its title and steps no longer name kilometers.
create or replace function public.sessions_time_or_distance() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare same boolean := new.steps is not distinct from old.steps; was numeric; f numeric; out jsonb := '[]'; x jsonb; m int; total int := 0; r int; longest int := -1; lm int := 0; i int := 0;
begin
  if new.minutes is not distinct from old.minutes then return new; end if;
  if new.distance_km is not null and new.distance_km = old.distance_km and (same or coalesce(new.steps::text, '') not like '%"km"%') then
    new.distance_km := null;
    if new.title_en = old.title_en then
      new.title_en := coalesce(nullif(btrim(regexp_replace(new.title_en, '[,:]?\s*\d+(\.\d+)?\s*(km|kilomet(er|re)s?)\M', '', 'gi')), ''), new.title_en);
      new.title_ar := coalesce(nullif(btrim(regexp_replace(new.title_ar, '[،,:]?\s*[\d٠-٩]+([.٫][\d٠-٩]+)?\s*(كم|كيلومترا?)', '', 'g')), ''), new.title_ar);
    end if;
    if same and jsonb_typeof(new.steps) = 'array' then
      select coalesce(jsonb_agg(case when e->>'label_en' ~* '\d\s*(km|kilomet)' then (e - 'km') || case when coalesce((e->>'zone')::int, 2) <= 2
          then '{"label_en":"Easy, conversational effort","label_ar":"جهد سهل يسمح بالحديث"}'::jsonb
          else '{"label_en":"Steady, controlled effort","label_ar":"جهد ثابت ومضبوط"}'::jsonb end else e - 'km' end order by o), '[]')
        into new.steps from jsonb_array_elements(new.steps) with ordinality q(e, o);
    end if;
  end if;
  if same and new.minutes > 0 and jsonb_typeof(new.steps) = 'array' and jsonb_array_length(new.steps) > 0 then
    select sum((e->>'min')::numeric * greatest(coalesce((e->>'repeat')::int, 1), 1)) into was from jsonb_array_elements(new.steps) e;
    if was > 0 and abs(was - new.minutes) > 1 then
      f := new.minutes / was;
      for x in select e from jsonb_array_elements(new.steps) with ordinality q(e, o) order by o loop
        r := greatest(coalesce((x->>'repeat')::int, 1), 1); m := greatest(1, round((x->>'min')::numeric * f)::int);
        total := total + m * r; if r = 1 and m > lm then lm := m; longest := i; end if;
        out := out || jsonb_build_array(x || jsonb_build_object('min', m)); i := i + 1;
      end loop;
      if longest >= 0 and lm + new.minutes - total >= 1 then out := jsonb_set(out, array[longest::text, 'min'], to_jsonb(lm + new.minutes - total)); end if;
      new.steps := out;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.sessions_time_or_distance() from public, anon, authenticated;
