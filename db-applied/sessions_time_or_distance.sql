-- Applied 1 January 2027, at Dr. Saqer's request: a session is sent to the watch by distance only while distance_km is set.
-- When something changes the minutes of a distance session without choosing a distance again (a coach's change, a heat change),
-- the session becomes a time session, so the watch never asks for the old, longer distance.
create or replace function public.sessions_time_or_distance() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.distance_km is not null and new.distance_km = old.distance_km and new.minutes is distinct from old.minutes
     and (new.steps is not distinct from old.steps or coalesce(new.steps::text, '') not like '%"km"%') then
    new.distance_km := null;
  end if;
  return new;
end $$;
revoke all on function public.sessions_time_or_distance() from public, anon, authenticated;
create or replace trigger sessions_time_or_distance before update of minutes on public.sessions
  for each row execute function public.sessions_time_or_distance();
