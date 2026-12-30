-- Applied 30 December 2026 as migration calendar_big_races. The rows are added in the database, not here.
-- The big Gulf races that the calendar must never miss. Private: no public access. The weekly cloud task looks up every
-- race in calendar_big_races_missing (no coming date in calendar_items) on its official page and writes what it found in note.
create table if not exists public.calendar_big_races (
  id bigint generated always as identity primary key,
  name text not null unique,
  match text not null,          -- case-insensitive pattern tested against calendar_items.name
  country text not null,
  usual_month text not null,
  official_url text,
  note text,
  last_looked timestamptz
);
alter table public.calendar_big_races enable row level security;
revoke all on public.calendar_big_races from anon, authenticated;
create or replace view public.calendar_big_races_missing with (security_invoker = true) as
  select b.name, b.country, b.usual_month, b.official_url, b.note, b.last_looked
  from public.calendar_big_races b
  where not exists (select 1 from public.calendar_items c where c.kind='event' and c.active and c.country=b.country and c.name ~* b.match and coalesce(c.end_day,c.day) >= current_date);
revoke all on public.calendar_big_races_missing from anon, authenticated;
