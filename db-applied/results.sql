-- Results section (31 December 2026): one place for the results of running and triathlon events in the six Gulf countries.
-- result_events: one row for each event, past or coming. A coming event carries the platform its results are expected on
-- (expected_platform), so the weekly task knows where to look once the day has passed. status: expected (not held yet),
-- due (held, results not found yet), linked (the official results page is known), imported (the full list is in results),
-- none (no results were published). permission: full lists of names are copied into public.results only when the organizer
-- or the timing company has agreed in writing (granted). Without that the page links to the official results.
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

create table if not exists public.result_events (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,120}$'),
  calendar_key text references public.calendar_items(item_key) on update cascade on delete set null,
  name text not null check (char_length(name) between 2 and 200),
  name_ar text,
  day date not null,
  country text not null check (country in ('Bahrain','Saudi Arabia','United Arab Emirates','Qatar','Kuwait','Oman')),
  city text, city_ar text,
  sport text not null check (sport in ('run','trail','triathlon','duathlon','aquathlon')),
  distances text,
  organizer text,
  timer text,
  platform text check (platform in ('sporthive','raceresult','mika','hopasports','ironman','worldtriathlon','premieronline','own','other')),
  results_url text check (results_url is null or results_url ~ '^https://'),
  expected_platform text,
  expected_note text,
  status text not null default 'expected' check (status in ('expected','due','linked','imported','none')),
  permission text not null default 'not_asked' check (permission in ('not_asked','asked','granted','refused')),
  finishers integer,
  tries smallint not null default 0,
  note text,
  active boolean not null default true,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (name, day)
);
create index if not exists result_events_day on public.result_events (day desc);
alter table public.result_events enable row level security;
create policy result_events_admin on public.result_events for all to authenticated using (is_admin()) with check (is_admin());
create policy result_events_read on public.result_events for select to anon, authenticated using (active);
-- note, tries and permission are working information and are not readable by the public.
revoke select on public.result_events from anon, authenticated;
grant select (id,slug,calendar_key,name,name_ar,day,country,city,city_ar,sport,distances,organizer,timer,platform,results_url,expected_platform,status,finishers,active,checked_at) on public.result_events to anon, authenticated;

-- Names are searched without accents, case, Arabic vowel marks or the usual Arabic letter variants.
create or replace function public.result_norm(t text) returns text language sql immutable parallel safe set search_path = public, extensions, pg_temp as $$
  select btrim(regexp_replace(translate(lower(extensions.unaccent(regexp_replace(coalesce(t,''), '[ًٌٍَُِّْـ]', '', 'g'))), 'أإآٱىةؤئ', 'اااايهوي'), '\s+', ' ', 'g'))
$$;

create table if not exists public.results (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.result_events(id) on delete cascade,
  race text not null,                 -- the distance or race inside the event, for example 10 km
  place integer, gender_place integer, category_place integer,
  bib text,
  name text not null check (char_length(name) between 1 and 160),
  first_name text, last_name text,
  gender text check (gender in ('M','F')),
  category text,                      -- age group or category as the organizer names it
  age smallint check (age between 18 and 110),
  nationality text, club text,
  gun_time text, chip_time text, seconds integer,
  splits jsonb,
  state text not null default 'finished' check (state in ('finished','dnf','dns','dq')),
  source text not null default 'organizer' check (source in ('organizer','timer','member')),
  hidden boolean not null default false,   -- set when a person asks for their name to be taken off
  name_norm text generated always as (public.result_norm(name)) stored,
  created_at timestamptz not null default now()
);
create index if not exists results_event on public.results (event_id, race, place);
create index if not exists results_name_trgm on public.results using gin (name_norm extensions.gin_trgm_ops);
alter table public.results enable row level security;
create policy results_admin on public.results for all to authenticated using (is_admin()) with check (is_admin());
create policy results_read on public.results for select to anon, authenticated using (
  not hidden and exists (select 1 from public.result_events e where e.id = event_id and e.active and e.permission = 'granted'));

-- Search by first name, last name or both, with optional filters. Security invoker, so the reading rule above applies.
create or replace function public.search_results(q text default null, p_country text default null, p_sport text default null, p_year integer default null,
  p_event bigint default null, p_race text default null, p_category text default null, p_gender text default null, p_limit integer default 50, p_offset integer default 0)
returns table (id bigint, event_id bigint, event text, event_ar text, slug text, day date, country text, city text, sport text, race text, place integer, gender_place integer,
  category_place integer, bib text, name text, gender text, category text, nationality text, club text, gun_time text, chip_time text, state text, total bigint)
language sql stable set search_path = public, extensions, pg_temp as $$
  with w as (select public.result_norm(q) as n)
  select r.id, r.event_id, e.name, e.name_ar, e.slug, e.day, e.country, e.city, e.sport, r.race, r.place, r.gender_place, r.category_place, r.bib, r.name, r.gender,
         r.category, r.nationality, r.club, r.gun_time, r.chip_time, r.state, count(*) over () as total
  from public.results r join public.result_events e on e.id = r.event_id, w
  where (w.n = '' or (select bool_and(r.name_norm like '%' || tok || '%') from unnest(string_to_array(w.n, ' ')) tok) or r.bib = btrim(q))
    and (p_country is null or e.country = p_country) and (p_sport is null or e.sport = p_sport)
    and (p_year is null or extract(year from e.day) = p_year) and (p_event is null or r.event_id = p_event)
    and (p_race is null or r.race = p_race) and (p_category is null or r.category = p_category) and (p_gender is null or r.gender = p_gender)
    and (w.n <> '' or p_event is not null)   -- a search needs a name or one event, so the whole table is never listed
  order by e.day desc, r.race, r.place nulls last, r.name
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)
$$;
revoke all on function public.search_results(text,text,text,integer,bigint,text,text,text,integer,integer) from public;
grant execute on function public.search_results(text,text,text,integer,bigint,text,text,text,integer,integer) to anon, authenticated;

-- The drop down lists of one event: its races and categories.
create or replace function public.result_filters(p_event bigint) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'races', coalesce((select jsonb_agg(x order by x) from (select distinct race x from public.results where event_id = p_event) a), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(x order by x) from (select distinct category x from public.results where event_id = p_event and category is not null) b), '[]'::jsonb))
$$;
revoke all on function public.result_filters(bigint) from public;
grant execute on function public.result_filters(bigint) to anon, authenticated;

-- A held event whose results are still to find: the list the weekly task works from.
create or replace view public.result_events_due with (security_invoker = true) as
  select * from public.result_events where active and day < current_date and status in ('expected','due') order by day;
revoke all on public.result_events_due from anon, authenticated;

-- Migration results_from_calendar (31 December 2026): every running and triathlon event of the calendar gets a row in
-- result_events with the platform its results are expected on, an event whose day has passed moves from expected to due, and a
-- date that moved on the calendar moves here too. The weekly tasks call select public.result_events_from_calendar();
-- it is revoked from public, anon and authenticated. The full text of the function is in the migration of that name.
