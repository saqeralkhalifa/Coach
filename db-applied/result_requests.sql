-- "Is your result missing?" (31 December 2026, migration result_requests). Anyone can send the race, its day and its place
-- from the form on /results/. The public can only add a row; only admins and the service role can read the list. No contact
-- field and no person's name on purpose, so the form collects no personal data. The cloud task "Gulf race results update
-- (cloud)" looks for the official results of each request and adds the race to result_events when it finds them.
create table if not exists public.result_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event text not null check (char_length(event) between 2 and 120),
  day date not null check (day >= date '2015-01-01'),
  country text not null check (country in ('Bahrain','Saudi Arabia','United Arab Emirates','Qatar','Kuwait','Oman')),
  place text check (char_length(place) <= 80),
  link text check (char_length(link) <= 300 and link ~ '^https://'),
  lang text not null default 'en' check (lang in ('en','ar')),
  status text not null default 'new' check (status in ('new','looking','found','not_found','listed','rejected')),
  event_id bigint references public.result_events(id) on delete set null,
  tries int not null default 0,
  handled_at timestamptz,
  handled_note text
);
alter table public.result_requests enable row level security;
revoke all on public.result_requests from anon, authenticated;
grant insert (event, day, country, place, link, lang) on public.result_requests to anon, authenticated;
drop policy if exists result_requests_add on public.result_requests;
create policy result_requests_add on public.result_requests for insert to anon, authenticated
  with check (status = 'new' and event_id is null and tries = 0 and handled_at is null and handled_note is null and day <= current_date + 1);
drop policy if exists result_requests_admin on public.result_requests;
create policy result_requests_admin on public.result_requests for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, update, delete on public.result_requests to authenticated; -- rows are still limited to admins by the policy above

-- A ceiling on how fast the list can grow: 30 rows an hour and 300 open rows in all.
create or replace function public.result_requests_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.result_requests where created_at > now() - interval '1 hour') >= 30
     or (select count(*) from public.result_requests where status in ('new','looking')) >= 300 then
    raise exception 'Too many requests right now. Please try again later.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.result_requests_limit() from public, anon, authenticated;
drop trigger if exists result_requests_limit on public.result_requests;
create trigger result_requests_limit before insert on public.result_requests for each row execute function public.result_requests_limit();

-- Arabic page: event names stay as the organizer wrote them (Dr. Saqer's decision of 31 December 2026); places are in Arabic.
-- A new row takes the Arabic city name already used for the same city. The same migration filled city_ar for the 52 cities
-- of the first fill.
create or replace function public.result_events_city_ar() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.city is not null and new.city_ar is null then
    select e.city_ar into new.city_ar from public.result_events e where e.city = new.city and e.city_ar is not null limit 1;
  end if;
  return new;
end $$;
revoke all on function public.result_events_city_ar() from public, anon, authenticated;
drop trigger if exists result_events_city_ar on public.result_events;
create trigger result_events_city_ar before insert or update of city on public.result_events for each row execute function public.result_events_city_ar();
