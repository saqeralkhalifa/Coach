-- 28 December 2026: a workout can be removed on My week. When the removed workout was the only one behind a Done mark that came
-- from the watch, the mark goes with it. A mark the athlete tapped stays. Nothing else in the function changed.
create or replace function public.workout_remove(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.workouts%rowtype; d date;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into r from public.workouts w where w.id = p_id and w.user_id = uid;
  if not found then return false; end if;
  if r.external_id is not null then
    insert into public.workouts_removed (user_id, source, external_id, started_at)
    values (uid, r.source, r.external_id, r.started_at)
    on conflict (user_id, source, external_id) do nothing;
  end if;
  delete from public.workouts w where w.id = p_id and w.user_id = uid;
  d := (r.started_at at time zone 'Asia/Bahrain')::date;
  delete from public.session_done x using public.sessions s
   where x.user_id = uid and x.source = 'device' and x.session_id = s.id and s.user_id = uid and s.day = d
     and (s.sport = r.sport or (s.sport = 'brick' and r.sport in ('bike', 'run')))
     and not exists (select 1 from public.workouts w
                      where w.user_id = uid and (w.started_at at time zone 'Asia/Bahrain')::date = d
                        and (w.sport = s.sport or (s.sport = 'brick' and w.sport in ('bike', 'run'))));
  return true;
end $$;
revoke all on function public.workout_remove(bigint) from public;
revoke all on function public.workout_remove(bigint) from anon;
grant execute on function public.workout_remove(bigint) to authenticated;
