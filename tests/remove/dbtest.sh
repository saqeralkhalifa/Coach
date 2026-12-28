#!/bin/bash
# Tests workout_remove on a throwaway local Postgres. Usage: tests/remove/dbtest.sh "<psql options>" <sql file>
P="psql $1 -U postgres -q -v ON_ERROR_STOP=1"
$P -c "drop database if exists rm with (force)" -c "create database rm"
$P -d rm <<'SQL'
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
create table workouts (id bigint primary key, user_id uuid, source text, external_id text, started_at timestamptz, sport text);
create table workouts_removed (user_id uuid, source text, external_id text, started_at timestamptz, primary key (user_id, source, external_id));
create table sessions (id bigint primary key, user_id uuid, day date, sport text);
create table session_done (session_id bigint, user_id uuid, source text);
SQL
$P -d rm -f "$2"
$P -d rm -At <<'SQL'
insert into sessions values (1,'00000000-0000-0000-0000-00000000000a','2026-12-28','run'),(2,'00000000-0000-0000-0000-00000000000a','2026-12-28','swim'),(3,'00000000-0000-0000-0000-00000000000a','2026-12-27','brick'),(4,'00000000-0000-0000-0000-00000000000a','2026-12-26','run'),(9,'00000000-0000-0000-0000-00000000000b','2026-12-28','run');
insert into session_done select id, user_id, case when id = 4 then 'tap' else 'device' end from sessions;
insert into workouts values (1,'00000000-0000-0000-0000-00000000000a','i','a','2026-12-27 21:30+00','run'),(2,'00000000-0000-0000-0000-00000000000a','i','b','2026-12-28 05:31+00','run'),(3,'00000000-0000-0000-0000-00000000000a','i','c','2026-12-27 03:00+00','bike'),(4,'00000000-0000-0000-0000-00000000000a','i','d','2026-12-26 03:00+00','run'),(9,'00000000-0000-0000-0000-00000000000b','i','e','2026-12-28 03:00+00','run');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
select 'another member refused', not workout_remove(9);
select workout_remove(2); select 'mark stays while the real run is there', exists(select 1 from session_done where session_id=1);
select workout_remove(1); select 'mark goes with the last run', not exists(select 1 from session_done where session_id=1);
select 'swim mark untouched', exists(select 1 from session_done where session_id=2);
select workout_remove(3); select 'brick mark goes with its ride', not exists(select 1 from session_done where session_id=3);
select workout_remove(4); select 'tapped mark stays', exists(select 1 from session_done where session_id=4);
select 'other member untouched', exists(select 1 from session_done where session_id=9) and exists(select 1 from workouts where id=9);
select 'removed ids kept', count(*)=4 from workouts_removed;
select 'anon refused', not has_function_privilege('anon','workout_remove(bigint)','execute');
SQL
