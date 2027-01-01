#!/bin/bash
# Steps follow the minutes of a session (sessions_time_or_distance). Usage: dbtest.sh <sql file> [psql connection options]
P="psql ${2:--h /tmp/pgt -p 54399} -U postgres -q -v ON_ERROR_STOP=1"
$P -c "drop database if exists sfm" -c "create database sfm"
$P -d sfm -c "do \$\$ begin create role anon; exception when duplicate_object then null; end \$\$; do \$\$ begin create role authenticated; exception when duplicate_object then null; end \$\$; create table public.sessions(id int primary key, minutes int, distance_km numeric, title_en text, title_ar text, steps jsonb not null default '[]')" -f "$1" -c "create trigger sessions_time_or_distance before update of minutes on public.sessions for each row execute function public.sessions_time_or_distance()"
$P -d sfm -At <<'SQL'
insert into sessions values
(1,60,null,'Easy run','جري سهل','[{"min":10,"zone":1,"label_en":"a"},{"min":45,"zone":2,"label_en":"b"},{"min":5,"zone":1,"label_en":"c"}]'),
(2,54,null,'Threshold','عتبة','[{"min":15,"zone":2,"label_en":"a"},{"min":6,"zone":3,"repeat":3,"label_en":"b"},{"min":3,"zone":1,"repeat":3,"label_en":"c"},{"min":12,"zone":1,"label_en":"d"}]'),
(3,45,9,'Easy run, 9 km','جري خفيف، 9 كم','[{"km":9,"min":45,"zone":2,"label_en":"Run until 9 km"}]'),
(4,45,9,'Easy run, 9 km','جري خفيف، ٩ كم','[{"km":9,"min":45,"zone":2,"label_en":"x"}]'),
(5,40,null,'Strength','قوة','[]'),(6,30,null,'Run','جري','[{"min":30,"zone":2,"label_en":"x"}]');
update sessions set minutes=45 where id=1; update sessions set minutes=40 where id=2; update sessions set minutes=30 where id=3;
update sessions set minutes=55, distance_km=11, title_en='Easy run, 11 km', steps='[{"km":11,"min":55,"zone":2,"label_en":"x"}]' where id=4;
update sessions set minutes=30 where id=5; update sessions set minutes=0, steps='[]' where id=6;
select case when ok then 'ok   ' else 'FAIL ' end||n from (values
('steps add up to 45',(select sum((e->>'min')::int)=45 from sessions, jsonb_array_elements(steps) e where id=1)),
('rounds kept and total close to 40',(select steps->1->>'repeat'='3' and (select sum((e->>'min')::int*coalesce((e->>'repeat')::int,1)) from jsonb_array_elements(steps) e)=40 from sessions where id=2)),
('distance becomes time',(select distance_km is null and title_en='Easy run' and title_ar='جري خفيف' and steps->0->>'min'='30' and not steps->0 ? 'km' and steps->0->>'label_en'='Easy, conversational effort' from sessions where id=3)),
('a chosen distance stays',(select distance_km=11 and title_en='Easy run, 11 km' and steps->0->>'km'='11' and steps->0->>'min'='55' from sessions where id=4)),
('no steps',(select minutes=30 and steps='[]' from sessions where id=5)),('rest',(select minutes=0 from sessions where id=6))) t(n,ok);
SQL
