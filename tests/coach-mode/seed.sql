set coach.internal = '1';
\set meta '{"consents":{"age":true,"terms":true,"medical":true,"health_data":true,"transfer":true,"ai_processing":true},"consent_version":"2026-12-18","country":"Bahrain","birth_year":"1985"}'
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','admin@test.local', (:'meta'::jsonb || '{"full_name":"Admin Tester"}')),
 ('00000000-0000-0000-0000-0000000000c1','coach.ahmed@test.local', (:'meta'::jsonb || '{"full_name":"Ahmed Coach","role_wanted":"coach"}')),
 ('00000000-0000-0000-0000-0000000000c2','coach.noor@test.local', (:'meta'::jsonb || '{"full_name":"Noor Pending","role_wanted":"coach"}')),
 ('00000000-0000-0000-0000-0000000000a1','sara@test.local', (:'meta'::jsonb || '{"full_name":"Sara Test"}')),
 ('00000000-0000-0000-0000-0000000000a2','yousif@test.local', (:'meta'::jsonb || '{"full_name":"Yousif Test","lang":"ar"}')),
 ('00000000-0000-0000-0000-0000000000a3','omar@test.local', (:'meta'::jsonb || '{"full_name":"Omar Nocoach"}'));
insert into public.admins(user_id) values ('00000000-0000-0000-0000-00000000000a');
update public.profiles set status='active', race_name='Doha Marathon', race_date='2027-01-16', race_distance='marathon', years_training='3to5', weekly_hours=7,
  train_days='{sat,sun,mon,wed,thu,fri}', first_plan_approved=true, paid_until='2027-12-31' where user_id not in ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c2');
update public.profiles set status='active', paid_until='2027-12-31' where user_id in ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c2');
update public.profiles set injuries='SECRET knee note' where user_id='00000000-0000-0000-0000-0000000000a1';
insert into public.feature_flags(name,enabled) values ('g2',true),('g3',true) on conflict (name) do update set enabled=excluded.enabled;
update public.feature_flags set enabled=true where name='coach_mode';
-- plans: previous week (11 Dec) and current (18 Dec) for three athletes
do $$ declare u uuid; pid bigint; d date; i int; mins int[] := array[45,40,60,0,50,50,150]; sp text[] := array['run','swim','run','rest','run','bike','run']; begin
 foreach u in array array['00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a3']::uuid[] loop
  foreach d in array array['2026-12-11','2026-12-18','2026-12-25']::date[] loop
   insert into public.plans(user_id, week_start, status, phase, week_index, weeks_to_race, rules_version, validation, approved_at)
     values (u, d, 'approved', 'peak', 7, ((date '2027-01-16' - d)/7)::int, 'test', '{}'::jsonb, now()) returning id into pid;
   for i in 1..7 loop
     insert into public.sessions(plan_id,user_id,day,sport,kind,intensity,title_en,title_ar,minutes,steps)
     values (pid,u,d+i-1,sp[i], case when sp[i]='rest' then 'rest' else 'easy' end, case when sp[i]='rest' then 'rest' else 'easy' end,
       case sp[i] when 'run' then 'Easy run' when 'swim' then 'Technique swim' when 'bike' then 'Easy ride' else 'Rest day' end,
       case sp[i] when 'run' then 'جري سهل' when 'swim' then 'سباحة تقنية' when 'bike' then 'دراجة سهلة' else 'يوم راحة' end,
       case when sp[i]='rest' then 0 when d='2026-12-11' then (mins[i]*0.9)::int else mins[i] end, '[]'::jsonb);
   end loop;
  end loop;
 end loop; end $$;
insert into public.workouts(user_id,source,started_at,sport,duration_s,distance_m,avg_hr,device_name)
 values ('00000000-0000-0000-0000-0000000000a1','intervals','2026-12-20 05:30+03','run',2700,8200,141,'Garmin Forerunner 965'),
        ('00000000-0000-0000-0000-0000000000a1','intervals','2026-12-19 06:00+03','swim',2400,2000,128,'Garmin Forerunner 965');
