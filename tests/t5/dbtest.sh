#!/bin/bash
# Tests db-pending/t5_device_first.sql (later db-applied/) on a throwaway local Postgres with a stand-in checkins table and the
# live on_checkin trigger. Usage: tests/t5/dbtest.sh [psql connection options]
P="psql ${1:--h /tmp/pgt -p 54399} -U postgres -q -v ON_ERROR_STOP=1"
F="$(dirname "$0")/../../db-applied/t5_device_first.sql"; [ -f "$F" ] || F="$(dirname "$0")/../../db-pending/t5_device_first.sql"
$P -c "drop database if exists t5 with (force)" -c "create database t5"
$P -d t5 <<'SQL'
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create table public.profiles (user_id uuid primary key, status text default 'active', pause_reason text);
create table public.flags (id serial, user_id uuid, reason text, detail text, urgent boolean);
create table public.checkins (id bigserial primary key, user_id uuid not null, day date not null, created_at timestamptz not null default now(),
  sleep_hours numeric, resting_hr integer, feel text, pain boolean not null default false, ill boolean not null default false,
  fever boolean not null default false, warning_symptom boolean not null default false, note text, source text not null default 'checkin', unique (user_id, day, source));
create function public.on_checkin() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare reason text;
begin
  if new.warning_symptom then reason := 'warning_symptom'; elsif new.pain then reason := 'pain'; elsif new.ill or new.fever then reason := 'illness'; end if;
  if reason is not null then
    update public.profiles set status = 'paused', pause_reason = reason where user_id = new.user_id;
    insert into public.flags (user_id, reason, detail, urgent) values (new.user_id, reason, new.note, new.warning_symptom);
  end if;
  return new;
end $f$;
create trigger checkins_after after insert or update on public.checkins for each row execute function on_checkin();
insert into profiles values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
-- an old day with both rows, before the migration
insert into checkins (user_id, day, source, sleep_hours, resting_hr) values ('00000000-0000-0000-0000-00000000000a', '2026-12-20', 'intervals', 6.0, 50);
insert into checkins (user_id, day, source, sleep_hours, resting_hr, feel) values ('00000000-0000-0000-0000-00000000000a', '2026-12-20', 'checkin', 7.5, null, 'normal');
SQL
$P -d t5 -f "$F"
$P -d t5 -f "$F"   # safe to run twice
$P -d t5 <<'SQL'
create table r (n int, ok boolean, what text);
create function merged(u uuid, d date) returns jsonb language sql as $f$
  select jsonb_object_agg(k, v) from (select k, v from checkins c, jsonb_each(to_jsonb(c) - 'id' - 'created_at' - 'source' - 'device_sleep_hours' - 'device_resting_hr') e(k, v)
   where c.user_id = u and c.day = d and v <> 'null'::jsonb and not (k in ('pain','ill','fever','warning_symptom') and v = 'false'::jsonb)) x $f$;
do $$
declare a uuid := '00000000-0000-0000-0000-00000000000a'; b uuid := '00000000-0000-0000-0000-00000000000b'; x record; s text;
begin
  select * into x from checkins where user_id = a and day = '2026-12-20' and source = 'intervals';
  insert into r values (1, x.device_sleep_hours = 6.0 and x.device_resting_hr = 50, 'backfill keeps the device reading');
  insert into r values (2, x.sleep_hours is null and x.resting_hr = 50, 'backfill: the typed sleep wins, resting HR stays from the device');
  -- device sync of today, then the athlete keeps the device values (sends nulls)
  insert into checkins (user_id, day, source, sleep_hours, resting_hr) values (a, '2026-12-31', 'intervals', 7.3, 40)
    on conflict (user_id, day, source) do update set sleep_hours = excluded.sleep_hours, resting_hr = excluded.resting_hr;
  insert into checkins (user_id, day, source, sleep_hours, resting_hr, feel) values (a, '2026-12-31', 'checkin', null, null, 'fresh')
    on conflict (user_id, day, source) do update set sleep_hours = excluded.sleep_hours, resting_hr = excluded.resting_hr, feel = excluded.feel;
  select * into x from checkins where user_id = a and day = '2026-12-31' and source = 'intervals';
  insert into r values (3, x.sleep_hours = 7.3 and x.resting_hr = 40, 'device values stay when the athlete keeps them');
  -- the athlete edits sleep by hand
  update checkins set sleep_hours = 6.5 where user_id = a and day = '2026-12-31' and source = 'checkin';
  select * into x from checkins where user_id = a and day = '2026-12-31' and source = 'intervals';
  insert into r values (4, x.sleep_hours is null and x.device_sleep_hours = 7.3 and x.resting_hr = 40, 'a hand edited sleep empties the device field and keeps the reading');
  insert into r values (5, (merged(a, '2026-12-31')->>'sleep_hours')::numeric = 6.5 and (merged(a, '2026-12-31')->>'resting_hr')::int = 40, 'merged day reads the hand sleep and the device resting HR');
  -- a later sync must not bring the device sleep back over the hand value
  insert into checkins (user_id, day, source, sleep_hours, resting_hr) values (a, '2026-12-31', 'intervals', 7.4, 41)
    on conflict (user_id, day, source) do update set sleep_hours = excluded.sleep_hours, resting_hr = excluded.resting_hr;
  select * into x from checkins where user_id = a and day = '2026-12-31' and source = 'intervals';
  insert into r values (6, x.sleep_hours is null and x.device_sleep_hours = 7.4 and x.resting_hr = 41, 'a later sync keeps the hand value first and updates the reading');
  -- the athlete clears the hand value: the device value comes back
  update checkins set sleep_hours = null where user_id = a and day = '2026-12-31' and source = 'checkin';
  select * into x from checkins where user_id = a and day = '2026-12-31' and source = 'intervals';
  insert into r values (7, x.sleep_hours = 7.4, 'clearing the hand value brings the device value back');
  -- hand check-in before any device row, then the device row arrives
  insert into checkins (user_id, day, source, sleep_hours, resting_hr, feel) values (b, '2026-12-31', 'checkin', 8, 55, 'normal');
  insert into checkins (user_id, day, source, sleep_hours, resting_hr) values (b, '2026-12-31', 'intervals', 5.5, 60);
  select * into x from checkins where user_id = b and day = '2026-12-31' and source = 'intervals';
  insert into r values (8, x.sleep_hours is null and x.resting_hr is null and x.device_sleep_hours = 5.5 and x.device_resting_hr = 60, 'a device row arriving after the hand row stays behind it');
  -- safety boxes still pause exactly as before
  insert into checkins (user_id, day, source, pain, feel) values (b, '2026-12-30', 'checkin', true, 'tired');
  select status || ':' || pause_reason into s from profiles where user_id = b;
  insert into r values (9, s = 'paused:pain', 'the pain box pauses the plan');
  insert into checkins (user_id, day, source, warning_symptom, feel) values (a, '2026-12-30', 'checkin', true, 'tired');
  select status || ':' || pause_reason into s from profiles where user_id = a;
  insert into r values (10, s = 'paused:warning_symptom' and exists (select 1 from flags where user_id = a and urgent), 'a warning symptom pauses with an urgent flag');
  insert into r values (11, (select count(*) from flags) = 2, 'device rows and edits raise no flag');
end $$;
select n, case when ok then 'pass' else 'FAIL' end, what from r order by n;
select count(*) filter (where ok) || ' of ' || count(*) as passed from r;
SQL
