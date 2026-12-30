-- Gulf sports calendar (30 December 2026): events people can enter, group training open to the public, and groups to ask.
-- kind event: day (and end_day). kind training: either day (one date) or weekday (0 Sunday to 6 Saturday, every week).
-- kind group: no day; the page lists it under "Groups to ask" because its weekly time is not confirmed.
create table if not exists public.calendar_items (
  id bigint generated always as identity primary key,
  item_key text not null unique check (item_key ~ '^[a-z0-9-]{3,80}$'),
  kind text not null check (kind in ('event','training','group')),
  name text not null check (char_length(name) between 2 and 160),
  name_ar text,
  sport text not null check (sport in ('run','trail','run_walk','ride','swim','triathlon','obstacle','multi')),
  details text, details_ar text,
  country text not null check (country in ('Bahrain','Saudi Arabia','United Arab Emirates','Qatar','Kuwait','Oman')),
  city text, city_ar text, venue text, venue_ar text,
  day date, end_day date, weekday smallint check (weekday between 0 and 6), start_time time,
  valid_from date, valid_until date, skip_days date[] not null default '{}',
  map_url text check (map_url is null or map_url ~ '^https://'),
  link_url text check (link_url is null or link_url ~ '^https://'),
  link_type text not null default 'details' check (link_type in ('register','details','join','instagram')),
  sold_out boolean not null default false,
  women_only boolean not null default false,
  free boolean,
  organizer text,
  source text not null default 'web' check (source in ('web','instagram','whatsapp','manual')),
  source_note text,
  active boolean not null default true,
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint calendar_when check (
    (kind='event' and day is not null and weekday is null) or
    (kind='training' and (day is null) <> (weekday is null)) or
    (kind='group' and day is null and weekday is null)),
  constraint calendar_end check (end_day is null or (day is not null and end_day >= day))
);
alter table public.calendar_items enable row level security;
create policy calendar_items_admin on public.calendar_items for all to authenticated using (is_admin()) with check (is_admin());
-- A listing not confirmed for 30 days leaves the page by itself (training and groups); events stay until they have passed.
create policy calendar_items_read on public.calendar_items for select to anon, authenticated using (
  active and (kind='event' and coalesce(end_day,day) >= current_date
    or kind='training' and checked_at > now() - interval '30 days' and (day is null or day >= current_date) and (valid_until is null or valid_until >= current_date)
    or kind='group' and checked_at > now() - interval '120 days'));
-- source_note is private working information and is not readable by the public.
revoke select on public.calendar_items from anon, authenticated;
grant select (id,item_key,kind,name,name_ar,sport,details,details_ar,country,city,city_ar,venue,venue_ar,day,end_day,weekday,start_time,valid_from,valid_until,skip_days,map_url,link_url,link_type,sold_out,women_only,free,organizer,active,checked_at) on public.calendar_items to anon, authenticated;
-- The training plan pages of a race belong to one calendar event.
alter table public.race_events add column if not exists calendar_key text references public.calendar_items(item_key) on update cascade on delete set null;
