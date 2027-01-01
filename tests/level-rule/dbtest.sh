#!/bin/bash
# The race-week rule and the limits kept on the plan. Starts its own local Postgres. Usage: dbtest.sh
set -e; cd "$(dirname "$0")/../.."; D=/tmp/pgl; B=$(ls -d /usr/lib/postgresql/*/bin | tail -1); rm -rf $D; mkdir -p $D; chown postgres $D
su postgres -c "$B/initdb -D $D/d -A trust >/dev/null && $B/pg_ctl -D $D/d -o '-p 54397 -k $D' -w start >/dev/null"
trap 'su postgres -c "$B/pg_ctl -D $D/d -m fast stop >/dev/null"' EXIT
F() { ls db-applied/$1 2>/dev/null || ls db-pending/$1; }
P="psql -h $D -p 54397 -U postgres -q -v ON_ERROR_STOP=1"
$P -c "create role anon" -c "create role authenticated" -c "create table profiles(user_id int, race_date date, race_distance text, race_role text, other_races jsonb)" -c "create table plans(id int, user_id int, week_start date, created_at timestamptz default now())" -c "create table plan_batches(id text, context jsonb, created_at timestamptz default now())" \
 -c "create table sessions(id int, user_id int, day date, sport text, kind text, intensity text, minutes int, distance_km numeric, title_en text, title_ar text, purpose_en text, purpose_ar text, downgraded_reason text, steps jsonb)" -f "$(F sessions_race_close.sql)" -f "$(F plan_limits.sql)"
$P -At <<'SQL'
insert into profiles values (1,current_date+10,'marathon',null,'[]'),(2,current_date+10,'10k','B','[]'),(3,null,null,null,jsonb_build_array(jsonb_build_object('day',(current_date+6)::text,'distance','half_marathon','role','A'))),(4,current_date+10,'10k','A',null);
insert into sessions(id,user_id,day,sport,kind,intensity,minutes,steps) values
(1,1,current_date+4,'bike','threshold','hard',65,'[{"min":15,"zone":2},{"min":15,"zone":3,"repeat":2},{"min":5,"zone":1,"repeat":2},{"min":10,"zone":1}]'),
(2,1,current_date+3,'run','threshold','hard',50,'[{"min":15,"zone":2},{"min":20,"zone":3},{"min":15,"zone":1}]'),
(3,1,current_date+2,'run','interval','hard',50,'[{"min":3,"zone":4,"repeat":5},{"min":2,"zone":1,"repeat":5},{"min":25,"zone":2}]'),
(4,1,current_date+6,'run','easy','moderate',35,'[{"min":12,"zone":2},{"min":12,"zone":3,"label_en":"Marathon pace"},{"min":11,"zone":1}]'),
(5,1,current_date+7,'run','strides','easy',30,'[{"min":24,"zone":2},{"min":1,"zone":4,"repeat":6,"label_en":"Stride: 20 seconds quick"}]'),
(6,2,current_date+9,'run','threshold','hard',40,'[{"min":20,"zone":3},{"min":20,"zone":1}]'),
(7,3,current_date+3,'brick','brick','hard',80,'[{"min":60,"zone":3,"label_en":"bike"},{"min":20,"zone":3,"label_en":"run"}]'),
(8,4,current_date+6,'run','threshold','hard',40,'[{"min":20,"zone":3},{"min":20,"zone":1}]'),(9,4,current_date+7,'run','threshold','hard',40,'[{"min":20,"zone":3},{"min":20,"zone":1}]'),
(10,1,current_date+12,'run','easy','easy',30,'[{"min":30,"zone":2}]'),(11,1,current_date+5,'strength','strength','easy',30,'[{"min":30,"zone":1}]');
update sessions set day=current_date+5 where id=2;
insert into plan_batches values ('b',jsonb_build_object('k',jsonb_build_object('user_id','1','ctx',jsonb_build_object('week_start',(current_date+1)::text,'caps_minutes','{"run":100}'::jsonb,'hard_sessions_max',1,'phase','peak'))));
insert into plans(id,user_id,week_start) values (1,1,current_date+1),(2,2,current_date+1);
select case when ok then 'ok   ' else 'FAIL ' end||n from (values
('threshold ride 6 days before a marathon becomes easy',(select intensity='easy' and minutes=65 and downgraded_reason='race_close' and title_en='Easy ride' from sessions where id=1)),
('intervals 8 days before a marathon become easy',(select intensity='easy' from sessions where id=3)),
('a threshold run 7 days before stays until it is moved closer',(select intensity='easy' and day=current_date+5 from sessions where id=2)),
('a 12 minute rehearsal stays',(select intensity='moderate' from sessions where id=4)),('strides stay',(select kind='strides' and downgraded_reason is null from sessions where id=5)),
('a B race changes nothing',(select intensity='hard' from sessions where id=6)),
('another main race counts, and the brick keeps both parts',(select intensity='easy' and jsonb_array_length(steps)=2 and (steps->0->>'min')::int+(steps->1->>'min')::int=80 from sessions where id=7)),
('10 km: 4 days before stays, 3 days before does not',(select (select intensity='hard' from sessions where id=8) and (select intensity='easy' from sessions where id=9))),
('after the race and strength untouched',(select count(*)=2 from sessions where id in (10,11) and downgraded_reason is null)),
('the plan keeps its limits',(select limits->'caps_minutes'->>'run'='100' and limits->>'phase'='peak' from plans where id=1)),('no batch, no limits',(select limits is null from plans where id=2))) t(n,ok);
SQL
