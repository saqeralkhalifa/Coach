-- 1 January 2027 (rule set 26.4): no hard session in the last days before a main race, for every athlete and every way a session is written.
-- Threshold work ends 7 days before a marathon, 70.3, Ironman or ultramarathon, 5 before a half marathon, Olympic or 15 km, 4 before shorter races;
-- interval work (zone 4 and 5) ends 9 days before the long races. Strides stay, and so does a rehearsal of at most 15 minutes in zone 3.
create or replace function public.enforce_race_close() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; t date := (now() at time zone 'Asia/Bahrain')::date; z3 numeric; z4 numeric; n_left int; th int; iv int;
begin
  if new.sport not in ('run','bike','swim','brick') or new.day < t or new.minutes <= 0 or jsonb_typeof(new.steps) is distinct from 'array' then return new; end if;
  if tg_op = 'UPDATE' and new.day = old.day and new.steps is not distinct from old.steps and new.intensity = old.intensity then return new; end if;
  select coalesce(sum(m) filter (where z = 3), 0), coalesce(sum(m) filter (where z > 3), 0) into z3, z4 from (
    select coalesce((e->>'zone')::int, 2) z, (e->>'min')::numeric * greatest(coalesce((e->>'repeat')::int, 1), 1) m
    from jsonb_array_elements(new.steps) e where coalesce(e->>'label_en', '') !~* 'stride') q;
  if z4 = 0 and z3 <= 15 and new.intensity <> 'hard' then return new; end if;
  for r in select p.race_date d, p.race_distance k from public.profiles p where p.user_id = new.user_id and p.race_date is not null and coalesce(p.race_role, 'A') = 'A'
    union all select (o->>'day')::date, o->>'distance' from public.profiles p, jsonb_array_elements(case when jsonb_typeof(p.other_races::jsonb) = 'array' then p.other_races::jsonb else '[]' end) o
      where p.user_id = new.user_id and o->>'role' = 'A' and o->>'day' ~ '^\d{4}-\d{2}-\d{2}$'
  loop
    n_left := r.d - new.day;
    th := case when r.k in ('marathon','70.3','ironman','ultra') then 7 when r.k in ('half_marathon','olympic','15k') then 5 else 4 end;
    iv := case when th = 7 then 9 else th end;
    if n_left > 0 and (n_left < th or (z4 > 0 and n_left < iv)) then
      new.intensity := 'easy'; new.kind := case when new.sport = 'brick' then new.kind else 'easy' end; new.distance_km := null;
      new.title_en := case new.sport when 'run' then 'Easy run' when 'bike' then 'Easy ride' when 'swim' then 'Easy swim' else 'Easy bike and run' end;
      new.title_ar := case new.sport when 'run' then 'جري سهل' when 'bike' then 'دراجة بإيقاع سهل' when 'swim' then 'سباحة سهلة' else 'دراجة وجري بإيقاع سهل' end;
      if new.sport = 'brick' then
        new.steps := jsonb_build_array(jsonb_build_object('min', new.minutes - round(new.minutes * 0.25), 'zone', 2, 'label_en', 'Bike easy, conversational effort', 'label_ar', 'دراجة بجهد سهل يسمح بالكلام'),
          jsonb_build_object('min', round(new.minutes * 0.25), 'zone', 2, 'label_en', 'Run easy, conversational effort', 'label_ar', 'جري بجهد سهل يسمح بالكلام'));
      else
        new.steps := jsonb_build_array(jsonb_build_object('min', new.minutes, 'zone', 2, 'label_en', 'Easy, conversational effort', 'label_ar', 'جهد سهل يسمح بالكلام'));
      end if;
      new.purpose_en := 'Easy session, so that you start your race rested.'; new.purpose_ar := 'حصة سهلة لتبدأ سباقك وأنت مرتاح.';
      new.downgraded_reason := 'race_close';
      return new;
    end if;
  end loop;
  return new;
end $$;
revoke all on function public.enforce_race_close() from public, anon, authenticated;
drop trigger if exists sessions_race_close on public.sessions;
create trigger sessions_race_close before insert or update on public.sessions for each row execute function public.enforce_race_close();
