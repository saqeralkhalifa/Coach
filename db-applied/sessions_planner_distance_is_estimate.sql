-- Applied 1 January 2027, at Dr. Saqer's yes: the planner's distance is only an estimate beside the minutes, so it is left out
-- when a function writes a new session. A distance someone chose is kept: kilometers in the steps, a distance set later, or a row added by hand.
create or replace function public.sessions_planner_distance() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user = 'service_role' and coalesce(new.steps::text, '') not like '%"km"%' then new.distance_km := null; end if;
  return new;
end $$;
revoke all on function public.sessions_planner_distance() from public, anon, authenticated;
create or replace trigger sessions_planner_distance before insert on public.sessions
  for each row execute function public.sessions_planner_distance();
