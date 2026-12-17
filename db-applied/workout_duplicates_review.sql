-- Applied 17 December 2026 by the AI Coach project as the migration workout_duplicates_review, at Dr. Saqer AlKhalifa's request.
-- An athlete reviews workouts that were recorded twice and chooses which ones count.
alter table public.workouts add column if not exists duplicate_of bigint references public.workouts(id) on delete set null;
alter table public.workouts add column if not exists dup_reviewed_at timestamptz;
create index if not exists workouts_duplicate_of_idx on public.workouts (duplicate_of) where duplicate_of is not null;

create or replace function public.workouts_set_duplicates(p_drop jsonb, p_keep bigint[])
returns integer language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  update public.workouts w set duplicate_of = null, dup_reviewed_at = now()
   where w.user_id = uid and w.id = any(coalesce(p_keep, '{}'::bigint[]));
  for r in select (e->>'id')::bigint as id, (e->>'of')::bigint as of_id from jsonb_array_elements(coalesce(p_drop, '[]'::jsonb)) e loop
    update public.workouts w set duplicate_of = r.of_id, dup_reviewed_at = now()
     where w.id = r.id and w.user_id = uid and r.of_id is not null and r.of_id <> r.id
       and exists (select 1 from public.workouts k where k.id = r.of_id and k.user_id = uid and k.duplicate_of is null);
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.workouts_set_duplicates(jsonb, bigint[]) from public;
revoke all on function public.workouts_set_duplicates(jsonb, bigint[]) from anon;
grant execute on function public.workouts_set_duplicates(jsonb, bigint[]) to authenticated;
