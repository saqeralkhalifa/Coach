-- Suggestions for the Gulf sports calendar (30 December 2026). Anyone can send one from the form on /calendar/.
-- The public can only add a row. Nobody outside the service role and admins can read the list.
-- No contact field on purpose, so the form collects no personal data. Each suggestion is checked on the organizer's
-- or the group's own page before anything is added to calendar_items.
create table if not exists public.calendar_suggestions (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('event','group','fix')),
  name text not null check (char_length(name) between 2 and 120),
  country text check (country in ('Bahrain','Saudi Arabia','United Arab Emirates','Qatar','Kuwait','Oman')),
  city text check (char_length(city) <= 60),
  when_text text check (char_length(when_text) <= 160),
  place text check (char_length(place) <= 160),
  link text check (char_length(link) <= 300 and link ~ '^https://'),
  note text check (char_length(note) <= 400),
  lang text not null default 'en' check (lang in ('en','ar')),
  status text not null default 'new' check (status in ('new','added','rejected')),
  handled_at timestamptz,
  handled_note text
);
alter table public.calendar_suggestions enable row level security;
revoke all on public.calendar_suggestions from anon, authenticated;
grant insert (kind, name, country, city, when_text, place, link, note, lang) on public.calendar_suggestions to anon, authenticated;
drop policy if exists calendar_suggestions_add on public.calendar_suggestions;
create policy calendar_suggestions_add on public.calendar_suggestions for insert to anon, authenticated with check (status = 'new' and handled_at is null and handled_note is null);
drop policy if exists calendar_suggestions_admin on public.calendar_suggestions;
create policy calendar_suggestions_admin on public.calendar_suggestions for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, update, delete on public.calendar_suggestions to authenticated; -- rows are still limited to admins by the policy above

-- A ceiling on how fast the list can grow: 20 rows an hour and 300 waiting rows in all.
create or replace function public.calendar_suggestions_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.calendar_suggestions where created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.calendar_suggestions where status = 'new') >= 300 then
    raise exception 'Too many suggestions right now. Please try again later.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.calendar_suggestions_limit() from public, anon, authenticated;
drop trigger if exists calendar_suggestions_limit on public.calendar_suggestions;
create trigger calendar_suggestions_limit before insert on public.calendar_suggestions for each row execute function public.calendar_suggestions_limit();
