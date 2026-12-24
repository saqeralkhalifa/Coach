#!/bin/bash
# Tests db-pending/t4_invites.sql on a throwaway local Postgres with stand-ins for auth.users, auth.uid() and profiles.
# Usage: tests/t4/dbtest.sh [psql connection options]
P="psql ${1:--h /tmp/pgt -p 54399} -U postgres -q -v ON_ERROR_STOP=1"
$P -c "drop database if exists t4 with (force)" -c "create database t4"
$P -d t4 <<'SQL'
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create schema auth; create schema extensions;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
create table public.profiles (user_id uuid primary key references auth.users(id) on delete cascade, full_name text, race_distance text, years_training text, status text default 'active');
create function public.is_admin() returns boolean language sql stable as $f$ select false $f$;
create function public.is_server() returns boolean language sql stable as $f$ select coalesce(current_setting('test.server', true), '') = '1' $f$;
create function public.handle_new_user() returns trigger language plpgsql security definer as $f$ begin insert into public.profiles (user_id, full_name) values (new.id, 'x'); return new; end $f$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
grant usage on schema public, auth to authenticated, anon; grant select, update on public.profiles to authenticated;
insert into auth.users (id, created_at) values ('00000000-0000-0000-0000-00000000000a', now() - interval '30 days');
SQL
$P -d t4 -f "$(dirname "$0")/../../db-pending/t4_invites.sql"
$P -d t4 <<'SQL'
create table public.r (n int, ok boolean, what text); grant all on public.r to public;
do $$
declare a uuid := '00000000-0000-0000-0000-00000000000a'; ca text; v uuid; b boolean; j jsonb;
begin
  select invite_code into ca from public.profiles where user_id = a;
  insert into r values (1, ca ~ '^[a-z0-9]{8}$', 'an existing profile got a code');
  insert into auth.users (id, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000b', jsonb_build_object('ref', upper(ca)));
  select invited_by into v from public.profiles where user_id = '00000000-0000-0000-0000-00000000000b';
  insert into r values (2, v = a, 'a registration through the link is recorded against the inviter');
  insert into auth.users (id, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000c', '{"ref":"zzzzzzzz"}');
  select invited_by into v from public.profiles where user_id = '00000000-0000-0000-0000-00000000000c';
  insert into r values (3, v is null, 'an unknown code records nothing');
  insert into r values (4, (select count(distinct invite_code) = count(*) from public.profiles), 'codes are unique');
end $$;
-- as a signed in member
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
update public.profiles set invited_by = '00000000-0000-0000-0000-00000000000a', invite_code = 'aaaaaaaa' where user_id = auth.uid();
reset role;
insert into r select 5, invited_by is null and invite_code <> 'aaaaaaaa', 'a member cannot set the inviter or the code' from public.profiles where user_id = '00000000-0000-0000-0000-00000000000c';
set role authenticated;
insert into r select 6, public.invite_claim((select invite_code from public.profiles where user_id = '00000000-0000-0000-0000-00000000000a')), 'invite_claim records a kept code once';
insert into r select 7, not public.invite_claim((select invite_code from public.profiles where user_id = '00000000-0000-0000-0000-00000000000a')), 'a second claim is refused';
reset role;
insert into r select 8, invited_by = '00000000-0000-0000-0000-00000000000a', 'the claim set the inviter' from public.profiles where user_id = '00000000-0000-0000-0000-00000000000c';
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000d');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
insert into r select 9, not public.invite_claim((select invite_code from public.profiles where user_id = '00000000-0000-0000-0000-00000000000d')), 'a member cannot claim their own code';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into r select 10, not public.invite_claim((select invite_code from public.profiles where user_id = '00000000-0000-0000-0000-00000000000d')), 'an older account cannot claim a newer one';
insert into r select 11, (public.my_invites()->>'joined')::int = 2 and public.my_invites() ? 'code' and not (public.my_invites() ? 'names'), 'the inviter sees the code and a count of 2, and no names';
reset role;
set role anon;
do $$ begin perform public.invite_claim('x'); insert into r values (12, false, 'anon is refused'); exception when insufficient_privilege then insert into r values (12, true, 'anon cannot call invite_claim'); end $$;
reset role;
select set_config('test.server', '1', false);
update public.profiles set invited_by = null where user_id = '00000000-0000-0000-0000-00000000000c';
insert into r select 13, invited_by is null, 'the server may correct the inviter' from public.profiles where user_id = '00000000-0000-0000-0000-00000000000c';
select n, case when ok then 'pass' else 'FAIL' end, what from r order by n;
select count(*) filter (where ok) || ' of ' || count(*) || ' passed' as result from r;
SQL
