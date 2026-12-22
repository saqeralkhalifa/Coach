import re,sys
s=open('/home/claude/work/live/dbfuncs.sql').read()
defs={}
for p in re.split(r'(?=CREATE OR REPLACE FUNCTION public\.)',s):
    m=re.match(r'CREATE OR REPLACE FUNCTION public\.(\w+)',p)
    if m: defs[m.group(1)]=p.strip().rstrip(';').rstrip()
def ed(name,reps):
    t=defs[name]
    for a,b,n in reps:
        c=t.count(a)
        if c!=n: print('MIG',name,'expected',n,'found',c,a[:70]); sys.exit(1)
        t=t.replace(a,b)
    return t+';\n'
out=[]
out.append('''-- Friday plan cycle (Dr. Saqer AlKhalifa's decision of 19 December 2026, rule section 22; schedule approved 22 December 2026).
-- NOT APPLIED. Apply between Thursday 24 and Wednesday 30 December 2026, after the Wednesday 23 December planner run,
-- together with the functions in fn-pending and the site build on the branch friday-cycle.
-- Until Thursday 31 December 2026 a week runs Friday to Thursday. The changeover week starts Friday 1 January 2027 and also holds
-- Friday 8 January. From Saturday 9 January 2027 a week runs Saturday to Friday. A plan also holds the first day of the next
-- week (the changeover plan holds Friday 8 and Saturday 9 January), and the next approved plan removes and rewrites that day.
-- Weeks counted before the change keep their Friday start and their result.

create or replace function public.am_week_start(d date) returns date language sql immutable set search_path to 'public', 'pg_temp' as $$
  select case when d >= date '2027-01-09' then d - ((extract(dow from d)::int + 1) % 7)
              when d >= date '2027-01-08' then date '2027-01-01'
              else d - ((extract(dow from d)::int + 2) % 7) end
$$;
create or replace function public.am_week_end(ws date) returns date language sql immutable set search_path to 'public', 'pg_temp' as $$
  select case when ws = date '2027-01-01' then ws + 7 else ws + 6 end
$$;
create or replace function public.am_next_week_start(ws date) returns date language sql immutable set search_path to 'public', 'pg_temp' as $$
  select public.am_week_end(ws) + 1
$$;
create or replace function public.am_plan_end(ws date) returns date language sql immutable set search_path to 'public', 'pg_temp' as $$
  select case when ws = date '2027-01-01' then ws + 8 when ws >= date '2027-01-09' then ws + 7 else ws + 6 end
$$;

-- Sessions the next plan replaced, kept until the daily job has taken them off the member's Intervals.icu calendar.
create table if not exists public.sessions_replaced (
  session_id bigint primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  sport text,
  replaced_at timestamptz not null default now(),
  removed_at timestamptz
);
alter table public.sessions_replaced enable row level security;

-- When a plan is approved, the day or days an earlier plan wrote past its own week are removed, so each day is held once.
-- A session a coach changed by hand, or one already marked done, stays (the planner then leaves that day out of the new plan).
create or replace function public.on_plan_takes_over() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if new.status not in ('approved', 'sent') then return new; end if;
  if tg_op = 'UPDATE' and old.status in ('approved', 'sent') then return new; end if;
  with gone as (
    delete from public.sessions s using public.plans o
     where o.id = s.plan_id and o.user_id = new.user_id and o.id <> new.id and o.week_start < new.week_start
       and o.status in ('approved', 'sent')
       and s.day >= new.week_start and s.day > o.week_start + 6
       and s.coach_edited_at is null
       and not exists (select 1 from public.session_done d where d.session_id = s.id)
    returning s.id, s.user_id, s.day, s.sport, s.sent_at)
  insert into public.sessions_replaced (session_id, user_id, day, sport)
  select id, user_id, day, sport from gone where sent_at is not null
  on conflict (session_id) do nothing;
  return new;
end $$;
revoke execute on function public.on_plan_takes_over() from public, anon, authenticated;
drop trigger if exists plans_take_over on public.plans;
create trigger plans_take_over after insert or update of status on public.plans for each row execute function public.on_plan_takes_over();
''')
AMW="public.am_week_end(p.week_start)"
out.append(ed('progress_weeks',[
 ("p.week_start + 6 < v_today","public.am_week_end(p.week_start) < v_today",1),
 ("where se.sport <> 'rest' and coalesce(se.minutes, 0) > 0\n    ), k as","where se.sport <> 'rest' and coalesce(se.minutes, 0) > 0 and (w.ws < date '2027-01-01' or se.day <= public.am_week_end(w.ws))\n    ), k as",1),
 ("least(coalesce(pp.ended, v_today), w.ws + 6)","least(coalesce(pp.ended, v_today), public.am_week_end(w.ws))",1),
 ("pp.started <= w.ws + 6","pp.started <= public.am_week_end(w.ws)",1),
]))
out.append(ed('week_kept',[
 ("where se.sport <> 'rest' and coalesce(se.minutes, 0) > 0","where se.sport <> 'rest' and coalesce(se.minutes, 0) > 0 and (p_ws < date '2027-01-01' or se.day <= public.am_week_end(p_ws))",1),
]))
out.append(ed('g4_week_start',[
 ("select d - ((extract(dow from d)::int + 2) % 7) from","select public.am_week_start(d) from",1),
]))
out.append(ed('my_plan_waiting',[
 ("pl.week_start + 6 >=","public.am_plan_end(pl.week_start) >=",1),
]))
out.append(ed('on_profile_onboard',[
 ("nxt := t - ((extract(dow from t)::int + 2) % 7) + 7;","nxt := public.am_next_week_start(public.am_week_start(t));",1),
 ("elsif extract(dow from t) in (3, 4) then","elsif nxt - t <= 1 or (nxt <= date '2027-01-01' and nxt - t <= 2) then",1),
]))
out.append(ed('season_continuity',[
 ("ws := current_date - ((extract(dow from current_date)::int + 2) % 7) + 7;","ws := public.am_next_week_start(public.am_week_start(current_date));",1),
]))
out.append(ed('on_plan_replaced',[
 ("if new.week_start + 6 < t then return new; end if;","if public.am_plan_end(new.week_start) < t then return new; end if;",1),
 ("  d_en text; d_ar text;","  d_en text; d_ar text; n_en text; n_ar text;\n  days_ar text[] := array['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];",1),
 ("  d_en := to_char(new.week_start, 'FMMonth FMDD');","  d_en := to_char(new.week_start, 'FMMonth FMDD');\n  n_en := to_char(new.week_start, 'FMDay');\n  n_ar := days_ar[extract(dow from new.week_start)::int + 1];",1),
 ("'تم تحديث خطتك للأسبوع الذي يبدأ يوم الجمعة ' || d_ar","'تم تحديث خطتك للأسبوع الذي يبدأ يوم ' || n_ar || ' ' || d_ar",1),
 ("'Your plan for the week starting Friday, ' || d_en","'Your plan for the week starting ' || n_en || ', ' || d_en",1),
]))
out.append(ed('award_badges',[
 ("values (u.user_id, 'first_week', w.week_start + 6)","values (u.user_id, 'first_week', public.am_week_end(w.week_start))",1),
 ("values (u.user_id, 'level_' || lvl, w.week_start + 6)","values (u.user_id, 'level_' || lvl, public.am_week_end(w.week_start))",1),
 ("x.week_start + 6 >= rd.starts","public.am_week_end(x.week_start) >= rd.starts",2),
]))
out.append(ed('repair_rest_day',[
 ("where s.plan_id = p_plan group by s.day having bool_and(s.sport = 'rest' or coalesce(s.minutes, 0) = 0)","where s.plan_id = p_plan and s.day <= (select week_start + 6 from public.plans where id = p_plan) group by s.day having bool_and(s.sport = 'rest' or coalesce(s.minutes, 0) = 0)",1),
 ("where s.plan_id = p_plan and s.day > today\n","where s.plan_id = p_plan and s.day > today and s.day <= (select week_start + 6 from public.plans where id = p_plan)\n",1),
]))
out.append('''
-- The jobs. Assumption (the hour was not decided): the planner runs on Friday at 10:00 Bahrain time (07:00 UTC).
-- The changeover runs once on Thursday 31 December 2026 at 06:00 Bahrain time and then removes its own job.
select cron.alter_job((select jobid from cron.job where jobname = 'coach-weekly-plans'), schedule := '0 7 * * 5');
select cron.alter_job((select jobid from cron.job where jobname = 'coach-season-continuity'), schedule := '30 6 * * 5');
select cron.alter_job((select jobid from cron.job where jobname = 'coach-starter-next-week'), schedule := '15 7 * * 5');
select cron.alter_job((select jobid from cron.job where jobname = 'coach-threshold-auto'), schedule := '30 2 * * 4');
select cron.schedule('coach-changeover-plans', '0 3 31 12 *',
  $job$select public.season_continuity(); select public.call_function('weekly-plans'); select public.call_function('starter-plans?next=1'); select cron.unschedule('coach-changeover-plans');$job$);
''')
open('/home/claude/coach/db-pending/friday_cycle.sql','w').write('\n'.join(out))
print('written',sum(len(x) for x in out))
