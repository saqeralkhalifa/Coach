\set QUIET on
create function chk(name text, ok boolean) returns text language sql as $$ select case when ok then 'PASS ' else 'FAIL ' end || name $$;
-- 1 week helpers
select chk('week start before the change is the Friday', am_week_start('2026-12-23') = '2026-12-18' and am_week_start('2026-12-31') = '2026-12-25' and am_week_start('2026-12-25') = '2026-12-25');
select chk('changeover week runs Fri 1 to Fri 8 Jan', am_week_start('2027-01-01') = '2027-01-01' and am_week_start('2027-01-07') = '2027-01-01' and am_week_start('2027-01-08') = '2027-01-01' and am_week_end('2027-01-01') = '2027-01-08');
select chk('from 9 Jan the week starts on Saturday', am_week_start('2027-01-09') = '2027-01-09' and am_week_start('2027-01-15') = '2027-01-09' and am_week_start('2027-01-16') = '2027-01-16' and extract(dow from am_week_start('2027-06-02')) = 6);
select chk('every day from 1 Dec 2026 to 31 Mar 2027 is in exactly one week, with no gap', (select bool_and(d between am_week_start(d) and am_week_end(am_week_start(d)) and am_week_start(d + 1) in (am_week_start(d), am_next_week_start(am_week_start(d)))) from (select generate_series(date '2026-12-01', date '2027-03-31', interval '1 day')::date d) x));
select chk('plan end: 7 days before, 9 for the changeover, 8 after', am_plan_end('2026-12-25') = '2026-12-31' and am_plan_end('2027-01-01') = '2027-01-09' and am_plan_end('2027-01-09') = '2027-01-16');
-- 2 weeks already counted keep their result
select chk('progress_weeks unchanged for weeks already counted (' || (select count(*) from before_pw) || ' rows)',
  not exists (select * from before_pw except select u.id, w.* from auth.users u, lateral progress_weeks(u.id) w)
  and not exists (select u.id, w.* from auth.users u, lateral progress_weeks(u.id) w except select * from before_pw));
select chk('week_kept unchanged for every existing week (' || (select count(*) from before_wk) || ' rows)',
  not exists (select * from before_wk b where b.k is distinct from week_kept(b.user_id, b.week_start)));
select chk('statuses in the seed are mixed, so the comparison means something', (select count(distinct status) from before_pw) >= 3);
-- 3 the changeover plan and two Friday plans in a row, for member 4
do $$ declare u uuid := '00000000-0000-0000-0000-000000000004'; p1 bigint; p2 bigint; p3 bigint; begin
  insert into plans(user_id, week_start, status) values (u, '2027-01-01', 'awaiting_approval') returning id into p1;
  insert into sessions(plan_id, user_id, day, sport, kind, intensity, minutes, sent_at) select p1, u, date '2027-01-01' + o, 'run', 'easy', 'easy', 40, now() from generate_series(0, 8) o;
  update plans set status = 'approved', approved_at = now() where id = p1;
  insert into plans(user_id, week_start, status) values (u, '2027-01-09', 'awaiting_approval') returning id into p2;
  insert into sessions(plan_id, user_id, day, sport, kind, intensity, minutes, sent_at) select p2, u, date '2027-01-09' + o, 'run', 'easy', 'easy', 45, now() from generate_series(0, 7) o;
  perform set_config('test.p1', p1::text, false); perform set_config('test.p2', p2::text, false);
end $$;
select chk('while the next plan waits for approval the old Saturday stays (no gap)', (select count(*) from sessions s join plans p on p.id = s.plan_id where p.status in ('approved','sent') and s.user_id::text like '%4' and s.day = '2027-01-09') = 1);
update plans set status = 'approved', approved_at = now() where id = current_setting('test.p2')::bigint;
select chk('after approval 1 to 16 Jan holds each day exactly once', (select count(*) = 16 and count(distinct s.day) = 16 and min(s.day) = '2027-01-01' and max(s.day) = '2027-01-16' from sessions s join plans p on p.id = s.plan_id where p.status in ('approved','sent') and s.user_id::text like '%4'));
select chk('the replaced Saturday is listed for removal from the watch', (select count(*) from sessions_replaced where day = '2027-01-09') = 1);
select chk('Friday 8 Jan stays in the changeover plan', exists (select 1 from sessions where plan_id = current_setting('test.p1')::bigint and day = '2027-01-08'));
do $$ declare u uuid := '00000000-0000-0000-0000-000000000004'; p3 bigint; begin
  update sessions set coach_edited_at = now() where plan_id = current_setting('test.p2')::bigint and day = '2027-01-16';
  insert into plans(user_id, week_start, status, approved_at) values (u, '2027-01-16', 'approved', now()) returning id into p3;
  insert into sessions(plan_id, user_id, day, sport, kind, intensity, minutes) select p3, u, date '2027-01-17' + o, 'run', 'easy', 'easy', 45 from generate_series(0, 6) o;
end $$;
select chk('a Saturday a coach changed by hand is kept', (select count(*) from sessions s where s.user_id::text like '%4' and s.day = '2027-01-16') = 1);
insert into session_done(session_id, user_id, day) select s.id, s.user_id, s.day from sessions s where s.user_id::text like '%4' and s.day between '2027-01-01' and '2027-01-08' and s.day <> '2027-01-03';
select chk('the changeover week counts its 8 days (Fri 1 to Fri 8 Jan) and is kept with 7 of 8', week_kept('00000000-0000-0000-0000-000000000004', '2027-01-01'));
select chk('the first Saturday week counts 7 sessions, not 8', (select count(*) from sessions s where s.plan_id = current_setting('test.p2')::bigint and s.day <= am_week_end('2027-01-09')) = 7);
-- 4 jobs
select chk('jobs: planner Friday 07:00 UTC, changeover once on 31 Dec', (select schedule from cron.job where jobname = 'coach-weekly-plans') = '0 7 * * 5' and exists (select 1 from cron.job where jobname = 'coach-changeover-plans' and schedule = '0 3 31 12 *'));
