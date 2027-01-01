#!/bin/bash
# Steps written by the planner add up, and a distance needs km in the steps. Starts its own local Postgres. Usage: dbtest.sh
set -e; cd "$(dirname "$0")/../.."; D=/tmp/pgw; B=$(ls -d /usr/lib/postgresql/*/bin | tail -1); rm -rf $D; mkdir -p $D; chown postgres $D
su postgres -c "$B/initdb -D $D/d -A trust >/dev/null && $B/pg_ctl -D $D/d -o '-p 54398 -k $D' -w start >/dev/null"
trap 'su postgres -c "$B/pg_ctl -D $D/d -m fast stop >/dev/null"' EXIT
P="psql -h $D -p 54398 -U postgres -q -v ON_ERROR_STOP=1"
$P -c "create role anon" -c "create role authenticated" -c "create role service_role" -c "create table public.sessions(id int primary key, minutes int, distance_km numeric, steps jsonb not null default '[]')" -c "grant all on public.sessions to service_role" -f db-applied/sessions_planner_steps_add_up.sql -c "create trigger t before insert on public.sessions for each row execute function public.sessions_planner_distance()"
$P -At <<'SQL'
insert into sessions values (9,50,8,'[{"min":53,"zone":2}]');
set role service_role;
insert into sessions values
(1,50,7.4,'[{"min":12,"km":1.6,"zone":1},{"min":10,"km":1.5,"zone":3,"repeat":2},{"min":3,"km":0.4,"zone":1,"repeat":2},{"min":15,"km":2,"zone":1}]'),
(2,30,5,'[{"min":30,"zone":2,"km":null}]'),(3,30,5,'[{"min":30,"zone":2}]'),(4,0,null,'[]'),(5,40,null,'[]'),
(6,30,null,'[{"min":2,"zone":2,"repeat":8},{"min":1,"zone":1,"repeat":8}]'),
(7,35,null,'[{"min":5,"zone":1},{"min":20,"zone":2},{"min":5,"zone":1}]'),(8,30,null,'[{"min":5,"zone":1},{"min":20,"zone":2},{"min":5,"zone":1}]');
reset role;
select case when ok then 'ok   ' else 'FAIL ' end||n from (values
('3 extra minutes leave the longest single step',(select steps->3->>'min'='12' and steps->1->>'min'='10' and distance_km=7.4 and minutes=50 from sessions where id=1)),
('empty km is no distance',(select distance_km is null from sessions where id=2)),('no km is no distance',(select distance_km is null from sessions where id=3)),
('rest and no steps',(select bool_and(steps='[]') from sessions where id in (4,5))),
('only rounds: minutes follow the steps',(select minutes=24 and steps->0->>'min'='2' from sessions where id=6)),
('missing minutes go to the longest step',(select steps->1->>'min'='25' from sessions where id=7)),
('a right session is untouched',(select steps->1->>'min'='20' and minutes=30 from sessions where id=8)),
('a session not written by a function is untouched',(select distance_km=8 and minutes=50 from sessions where id=9))) t(n,ok);
SQL
