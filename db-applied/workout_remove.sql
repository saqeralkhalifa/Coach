-- Applied 18 December 2026 by the AI Coach project as the migration workout_remove, at Dr. Saqer AlKhalifa's request.
-- An athlete removes a workout that should not count (a recording started by mistake, say). The row is deleted, and its
-- source id is remembered so that the next sync from Intervals.icu does not bring it back.
create table if not exists public.workouts_removed (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  external_id text not null,
  started_at timestamptz,
  removed_at timestamptz not null default now(),
  primary key (user_id, source, external_id)
);
alter table public.workouts_removed enable row level security;
drop policy if exists workouts_removed_own on public.workouts_removed;
create policy workouts_removed_own on public.workouts_removed for select using (user_id = auth.uid());

create or replace function public.workout_remove(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.workouts%rowtype;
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
  return true;
end $$;
revoke all on function public.workout_remove(bigint) from public;
revoke all on function public.workout_remove(bigint) from anon;
grant execute on function public.workout_remove(bigint) to authenticated;

create or replace function public.workouts_skip_removed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.external_id is not null and exists (
    select 1 from public.workouts_removed x
     where x.user_id = new.user_id and x.source = new.source and x.external_id = new.external_id) then
    return null; -- the athlete removed this workout; a sync does not bring it back
  end if;
  return new;
end $$;
revoke all on function public.workouts_skip_removed() from public;
revoke all on function public.workouts_skip_removed() from anon;
revoke all on function public.workouts_skip_removed() from authenticated;
drop trigger if exists workouts_skip_removed on public.workouts;
create trigger workouts_skip_removed before insert on public.workouts
  for each row execute function public.workouts_skip_removed();
