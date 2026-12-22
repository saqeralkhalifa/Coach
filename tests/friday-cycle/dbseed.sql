-- Three made-up members with Friday to Thursday weeks from 30 Oct to 24 Dec 2026: one keeps every session, one keeps about
-- half, one keeps some by watch. Deterministic, so the same rows are counted before and after the migration.
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || g)::uuid from generate_series(1, 4) g;
insert into profiles(user_id) select id from auth.users;
insert into plans(user_id, week_start, status, approved_at)
  select u.id, d::date, 'approved', d - interval '2 days' from auth.users u, generate_series(date '2026-10-30', date '2026-12-25', interval '7 days') d where u.id::text not like '%4';
insert into sessions(plan_id, user_id, day, sport, kind, intensity, minutes)
  select p.id, p.user_id, p.week_start + o, case when o in (0, 3) then 'run' when o = 1 then 'rest' when o = 5 then 'swim' else 'bike' end,
         case when o = 0 then 'long' when o = 1 then 'rest' else 'easy' end, case when o = 1 then 'rest' else 'easy' end, case when o = 1 then 0 else 40 + o * 5 end
  from plans p, generate_series(0, 6) o;
insert into session_done(session_id, user_id, day)
  select s.id, s.user_id, s.day from sessions s where s.sport <> 'rest' and s.day < date '2026-12-22'
   and (s.user_id::text like '%1' or (s.user_id::text like '%2' and s.id % 2 = 0 and s.day < date '2026-12-11'));
insert into workouts(user_id, started_at, sport)
  select s.user_id, s.day + time '06:00', s.sport from sessions s where s.user_id::text like '%3' and s.sport <> 'rest' and s.day < date '2026-12-22' and extract(doy from s.day)::int % 5 <> 0;
insert into profile_pauses values ('00000000-0000-0000-0000-000000000002', '2026-11-14', '2026-11-18', 'illness');
