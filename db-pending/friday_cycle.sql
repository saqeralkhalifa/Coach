-- Friday plan cycle (Dr. Saqer AlKhalifa's decision of 19 December 2026, rule section 22; schedule approved 22 December 2026).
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

CREATE OR REPLACE FUNCTION public.progress_weeks(p_user uuid)
 RETURNS TABLE(week_start date, planned integer, kept integer, required integer, status text, streak integer, spares integer, total integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  v_streak int := 0; v_spares int := 1; v_count int := 0; v_total int := 0;
  v_today date := (now() at time zone 'Asia/Bahrain')::date;
begin
  for r in
    with w as (
      select distinct on (p.week_start) p.week_start as ws, p.id as plan_id
      from public.plans p
      where p.user_id = p_user and p.status in ('approved', 'sent') and public.am_week_end(p.week_start) < v_today
      order by p.week_start, p.approved_at desc nulls last, p.id desc
    ), s as (
      select w.ws, se.id, se.day, se.sport
      from w join public.sessions se on se.plan_id = w.plan_id
      where se.sport <> 'rest' and coalesce(se.minutes, 0) > 0 and (w.ws < date '2027-01-01' or se.day <= public.am_week_end(w.ws))
    ), k as (
      select s.ws, count(*)::int as planned,
        (count(*) filter (where exists (select 1 from public.session_done d where d.session_id = s.id)
          or exists (select 1 from public.workouts wo where wo.user_id = p_user
            and (wo.started_at at time zone 'Asia/Bahrain')::date = s.day
            and (wo.sport = s.sport or (s.sport = 'brick' and wo.sport in ('bike', 'run'))))))::int as kept
      from s group by s.ws
    )
    select w.ws, coalesce(k.planned, 0) as planned, coalesce(k.kept, 0) as kept,
      (select coalesce(sum(greatest(0, least(coalesce(pp.ended, v_today), public.am_week_end(w.ws)) - greatest(pp.started, w.ws) + 1)), 0)
         from public.profile_pauses pp
         where pp.user_id = p_user and coalesce(pp.reason, '') <> 'payment_due'
           and pp.started <= public.am_week_end(w.ws) and coalesce(pp.ended, v_today) >= w.ws)::int as paused_days
    from w left join k on k.ws = w.ws
    order by w.ws
  loop
    week_start := r.ws; planned := r.planned; kept := r.kept;
    required := greatest(1, floor(r.planned * 4 / 5.0))::int;
    if r.planned = 0 or r.paused_days >= 3 then
      status := 'neutral';
    elsif r.kept >= required then
      status := 'kept'; v_streak := v_streak + 1; v_total := v_total + 1; v_count := v_count + 1;
      if v_count >= 4 then v_count := 0; v_spares := least(2, v_spares + 1); end if;
    elsif r.ws < date '2026-12-11' then
      status := 'neutral'; -- before the Done button existed an athlete without a watch had no way to keep a week
    elsif v_spares > 0 then
      status := 'missed_spare'; v_spares := v_spares - 1;
    else
      status := 'missed'; v_streak := 0; v_count := 0;
    end if;
    streak := v_streak; spares := v_spares; total := v_total;
    return next;
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.week_kept(p_user uuid, p_ws date)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with pl as (
    select p.id from public.plans p where p.user_id = p_user and p.week_start = p_ws and p.status in ('approved', 'sent')
    order by p.approved_at desc nulls last, p.id desc limit 1
  ), s as (
    select se.id, se.day, se.sport from public.sessions se join pl on pl.id = se.plan_id
    where se.sport <> 'rest' and coalesce(se.minutes, 0) > 0 and (p_ws < date '2027-01-01' or se.day <= public.am_week_end(p_ws))
  ), k as (
    select count(*) as planned,
      count(*) filter (where exists (select 1 from public.session_done d where d.session_id = s.id)
        or exists (select 1 from public.workouts wo where wo.user_id = p_user and (wo.started_at at time zone 'Asia/Bahrain')::date = s.day
          and (wo.sport = s.sport or (s.sport = 'brick' and wo.sport in ('bike', 'run'))))) as kept
    from s
  )
  select planned > 0 and kept >= greatest(1, floor(planned * 4 / 5.0)) from k
$function$;

CREATE OR REPLACE FUNCTION public.g4_week_start()
 RETURNS date
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
  select public.am_week_start(d) from (select (now() at time zone 'Asia/Bahrain')::date as d) x
$function$;

CREATE OR REPLACE FUNCTION public.my_plan_waiting()
 RETURNS date
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select pl.week_start from public.plans pl
  where pl.user_id = auth.uid() and pl.status = 'awaiting_approval'
    and public.am_plan_end(pl.week_start) >= (now() at time zone 'Asia/Bahrain')::date
    and not exists (select 1 from public.plans a where a.user_id = pl.user_id and a.week_start = pl.week_start and a.status in ('approved', 'sent'))
  order by pl.week_start limit 1
$function$;

CREATE OR REPLACE FUNCTION public.on_profile_onboard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  was_basic boolean := old.race_distance is null or old.years_training is null;
  is_basic boolean := new.race_distance is null or new.years_training is null;
  t date := (now() at time zone 'Asia/Bahrain')::date;
  nxt date;
begin
  if new.status <> 'active' or exists (select 1 from public.admins where user_id = new.user_id) then return new; end if;
  if old.status is distinct from 'active' and old.status in ('pending_payment', 'pending_consent') then
    perform public.call_function('starter-plans?onboard=1&user=' || new.user_id);
  elsif old.status = 'active' and was_basic and not is_basic then
    perform public.call_function('starter-plans?onboard=1&replace=1&user=' || new.user_id);
  else
    return new;
  end if;
  if not is_basic then
    nxt := public.am_next_week_start(public.am_week_start(t));
    if exists (select 1 from public.plans where user_id = new.user_id and week_start = nxt and status not in ('rejected', 'superseded')) then
      perform public.call_function('weekly-plans?replace=1&user=' || new.user_id);
    elsif nxt - t <= 1 or (nxt <= date '2027-01-01' and nxt - t <= 2) then
      perform public.call_function('weekly-plans?user=' || new.user_id);
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.season_continuity()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  p record; nxt jsonb; rec int; ws date; promoted int := 0; reminded int := 0;
begin
  ws := public.am_next_week_start(public.am_week_start(current_date));
  for p in select * from profiles where status = 'active' and race_date is not null and race_date < current_date loop
    rec := case p.race_distance when '3k' then 5 when '5k' then 7 when '10k' then 7 when '15k' then 10 when 'sprint' then 7
      when 'half_marathon' then 10 when 'olympic' then 10 when 'marathon' then 21 when '70.3' then 21 when 'ironman' then 28 when 'ultra' then 28 else 7 end;
    select r into nxt from jsonb_array_elements(coalesce(p.other_races,'[]'::jsonb)) r
      where (r->>'day')::date > current_date and r->>'distance' is not null order by (r->>'day')::date limit 1;
    if nxt is not null and (ws - p.race_date) > rec + 7 then
      update profiles set race_name = nxt->>'name', race_date = (nxt->>'day')::date, race_distance = nxt->>'distance',
        race_km = case when nxt->>'distance' = 'ultra' then nullif(nxt->>'km', '')::numeric else null end,
        other_races = coalesce((select jsonb_agg(r) from jsonb_array_elements(p.other_races) r where r <> nxt), '[]'::jsonb),
        updated_at = now()
      where user_id = p.user_id;
      insert into coach_messages(user_id, role, body, source, meta) values (p.user_id, 'coach',
        case when p.lang = 'ar'
          then 'انتهت فترة التعافي بعد سباقك الأخير، وأصبح سباقك التالي ' || coalesce(nxt->>'name','') || ' هو السباق المستهدف. ستُبنى خططك القادمة حوله. يمكنك تغيير ذلك في أي وقت من صفحة الملف.'
          else 'Your recovery after your last race is complete, and your next race, ' || coalesce(nxt->>'name','') || ', is now your target race. Your coming plans are built toward it. You can change this at any time on your Profile page.' end,
        'system', jsonb_build_object('kind','race_promoted','race',nxt));
      promoted := promoted + 1;
    elsif nxt is null and p.race_date <= current_date - 2
      and not exists (select 1 from coach_messages m where m.user_id = p.user_id and m.meta->>'kind' = 'add_race' and m.created_at > now() - interval '21 days') then
      insert into coach_messages(user_id, role, body, source, meta) values (p.user_id, 'coach',
        case when p.lang = 'ar'
          then 'أتمنى أن يكون سباقك قد سار بشكل جيد. لتستمر خططك بعد فترة التعافي، أضف سباقك التالي من صفحة الملف، إما من قائمة السباقات أو بإدخال الاسم والتاريخ والمسافة.'
          else 'I hope your race went well. To keep your plans coming after the recovery weeks, add your next race on your Profile page, either from the race list or by entering its name, date and distance.' end,
        'system', jsonb_build_object('kind','add_race'));
      reminded := reminded + 1;
    end if;
  end loop;
  return jsonb_build_object('promoted', promoted, 'reminded', reminded);
end $function$;

CREATE OR REPLACE FUNCTION public.on_plan_replaced()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  p record;
  t date := (now() at time zone 'Asia/Bahrain')::date;
  d_en text; d_ar text; n_en text; n_ar text;
  days_ar text[] := array['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  months text[] := array['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
begin
  if new.status not in ('approved', 'sent') then return new; end if;
  if tg_op = 'UPDATE' and old.status in ('approved', 'sent') then return new; end if;
  if public.am_plan_end(new.week_start) < t then return new; end if;
  if not exists (select 1 from public.plans o where o.user_id = new.user_id and o.week_start = new.week_start
                  and o.id <> new.id and o.status = 'superseded' and o.approved_at is not null) then return new; end if;
  if exists (select 1 from public.coach_messages m where m.user_id = new.user_id
              and m.meta->>'kind' = 'plan_updated' and m.meta->>'plan_id' = new.id::text) then return new; end if;
  select lang, intervals_athlete_id into p from public.profiles where user_id = new.user_id;
  d_en := to_char(new.week_start, 'FMMonth FMDD');
  n_en := to_char(new.week_start, 'FMDay');
  n_ar := days_ar[extract(dow from new.week_start)::int + 1];
  d_ar := translate(to_char(new.week_start, 'FMDD'), '0123456789', '٠١٢٣٤٥٦٧٨٩') || ' ' || months[extract(month from new.week_start)::int];
  insert into public.coach_messages(user_id, role, body, source, meta) values (new.user_id, 'coach',
    case when p.lang = 'ar'
      then 'تم تحديث خطتك للأسبوع الذي يبدأ يوم ' || n_ar || ' ' || d_ar || '، وتعرض صفحة أسبوعي الآن الحصص الجديدة.'
        || case when p.intervals_athlete_id is not null then ' وتصل الحصص الجديدة إلى ساعتك عند مزامنتها التالية.' else '' end
        || ' وإن كنت قد وصفت لك هذا الأسبوع في هذه المحادثة من قبل، فاعتمد على صفحة أسبوعي.'
      else 'Your plan for the week starting ' || n_en || ', ' || d_en || ', has been updated, and My week now shows the new sessions.'
        || case when p.intervals_athlete_id is not null then ' Your watch gets the new sessions at its next sync.' else '' end
        || ' If I described this week to you earlier in this chat, please go by My week.'
    end,
    'system', jsonb_build_object('kind', 'plan_updated', 'plan_id', new.id, 'week_start', new.week_start));
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.award_badges()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t date := (now() at time zone 'Asia/Bahrain')::date;
  n int := 0; c int; u record; w record; lvl int; got_first boolean;
begin
  insert into public.badges (user_id, kind, earned_at)
  select x.user_id, 'first_session', min(x.day) from (
    select d.user_id, d.day from public.session_done d
    union all
    select se.user_id, se.day from public.sessions se join public.plans p on p.id = se.plan_id
    where p.status in ('approved', 'sent') and se.sport <> 'rest' and se.day <= t and exists (
      select 1 from public.workouts wo where wo.user_id = se.user_id and (wo.started_at at time zone 'Asia/Bahrain')::date = se.day
        and (wo.sport = se.sport or (se.sport = 'brick' and wo.sport in ('bike', 'run'))))
  ) x group by x.user_id
  on conflict (user_id, kind) do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.badges (user_id, kind, earned_at)
  select p.user_id, 'watch', (p.intervals_connected_at at time zone 'Asia/Bahrain')::date from public.profiles p where p.intervals_connected_at is not null
  on conflict (user_id, kind) do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.badges (user_id, kind, earned_at)
  select f.user_id, 'first_test', min(f.day) from public.fitness_results f group by f.user_id
  on conflict (user_id, kind) do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.badges (user_id, kind, earned_at)
  select p.user_id, 'heat_block', p.heat_new_until from public.profiles p
  where p.heat_new_until is not null and p.heat_new_until < t and (
    select count(*) filter (where exists (select 1 from public.session_done d where d.session_id = se.id)
             or exists (select 1 from public.workouts wo where wo.user_id = se.user_id and (wo.started_at at time zone 'Asia/Bahrain')::date = se.day
               and (wo.sport = se.sport or (se.sport = 'brick' and wo.sport in ('bike', 'run'))))) * 2
           >= greatest(1, count(*))
    from public.sessions se join public.plans pl on pl.id = se.plan_id
    where se.user_id = p.user_id and pl.status in ('approved', 'sent') and se.sport <> 'rest'
      and se.day between p.heat_new_until - 13 and p.heat_new_until)
    and exists (select 1 from public.sessions se join public.plans pl on pl.id = se.plan_id
      where se.user_id = p.user_id and pl.status in ('approved', 'sent') and se.sport <> 'rest' and se.day between p.heat_new_until - 13 and p.heat_new_until)
  on conflict (user_id, kind) do nothing;
  get diagnostics c = row_count; n := n + c;

  for u in select distinct pl.user_id from public.plans pl where pl.status in ('approved', 'sent') loop
    got_first := false;
    for w in select * from public.progress_weeks(u.user_id) order by week_start loop
      if w.status = 'kept' then
        if not got_first then
          insert into public.badges (user_id, kind, earned_at) values (u.user_id, 'first_week', public.am_week_end(w.week_start)) on conflict (user_id, kind) do nothing;
          get diagnostics c = row_count; n := n + c; got_first := true;
        end if;
        lvl := public.level_of(w.total);
        if lvl > 0 and w.total in (4, 12, 26, 52, 104) then
          insert into public.badges (user_id, kind, earned_at) values (u.user_id, 'level_' || lvl, public.am_week_end(w.week_start)) on conflict (user_id, kind) do nothing;
          get diagnostics c = row_count; n := n + c;
        end if;
      end if;
    end loop;
    insert into public.badges (user_id, kind, earned_at)
    select u.user_id, 'ramadan_block', rd.ends
    from public.profiles p
    join lateral (select r.starts, r.ends from public.ramadan_dates r where r.country in (p.country, 'Other') and r.ends < t
                  order by (r.country = p.country) desc, r.ends desc limit 1) rd on true
    where p.user_id = u.user_id and p.ramadan_mode in ('fasting', 'partly')
      and (select count(*) from public.progress_weeks(u.user_id) x where x.week_start <= rd.ends and public.am_week_end(x.week_start) >= rd.starts and x.status <> 'neutral') >= 2
      and not exists (select 1 from public.progress_weeks(u.user_id) x where x.week_start <= rd.ends and public.am_week_end(x.week_start) >= rd.starts and x.status in ('missed', 'missed_spare'))
    on conflict (user_id, kind) do nothing;
    get diagnostics c = row_count; n := n + c;
  end loop;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.repair_rest_day(p_plan bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v jsonb;
  d date;
  keep bigint;
  today date := (now() at time zone 'Asia/Bahrain')::date;
begin
  select validation into v from public.plans where id = p_plan for update;
  if v is null or jsonb_typeof(v) <> 'array' then return 'no validation'; end if;
  if not exists (select 1 from jsonb_array_elements(v) e where e->>'code' = 'rest_day' and (e->>'fixed') = 'false') then return 'no open rest_day note'; end if;
  if exists (select 1 from public.sessions s where s.plan_id = p_plan and s.day <= (select week_start + 6 from public.plans where id = p_plan) group by s.day having bool_and(s.sport = 'rest' or coalesce(s.minutes, 0) = 0)) then
    d := null;
  else
    select s.day into d
      from public.sessions s
     where s.plan_id = p_plan and s.day > today and s.day <= (select week_start + 6 from public.plans where id = p_plan)
     group by s.day
    having bool_and(s.intensity = 'easy' and s.kind not in ('long', 'brick', 'test') and s.coach_edited_at is null)
     order by sum(s.minutes), s.day desc
     limit 1;
    if d is null then return 'no day can be made a rest day'; end if;
    select min(id) into keep from public.sessions where plan_id = p_plan and day = d;
    delete from public.sessions where plan_id = p_plan and day = d and id <> keep;
    update public.sessions
       set sport = 'rest', kind = 'rest', intensity = 'rest', orig_minutes = coalesce(orig_minutes, minutes), minutes = 0, distance_km = null,
           steps = '[]'::jsonb, title_en = 'Rest day', title_ar = 'يوم راحة',
           purpose_en = 'A full rest day lets the body absorb the week''s training.',
           purpose_ar = 'يوم راحة كامل يتيح للجسم الاستفادة من تدريب الأسبوع.',
           downgraded_reason = 'rest_day'
     where id = keep;
  end if;
  update public.plans
     set validation = (select jsonb_agg(case when e->>'code' = 'rest_day' and (e->>'fixed') = 'false'
                         then e || jsonb_build_object('fixed', true, 'message', case when d is null then 'The week already has a full rest day.' else 'No full rest day; ' || d::text || ' was made a rest day.' end)
                         else e end) from jsonb_array_elements(v) e)
   where id = p_plan;
  return coalesce('rest day set on ' || d::text, 'already had a rest day');
end $function$;


-- The jobs. Assumption (the hour was not decided): the planner runs on Friday at 10:00 Bahrain time (07:00 UTC).
-- The changeover runs once on Thursday 31 December 2026 at 06:00 Bahrain time and then removes its own job.
select cron.alter_job((select jobid from cron.job where jobname = 'coach-weekly-plans'), schedule := '0 7 * * 5');
select cron.alter_job((select jobid from cron.job where jobname = 'coach-season-continuity'), schedule := '30 6 * * 5');
select cron.alter_job((select jobid from cron.job where jobname = 'coach-starter-next-week'), schedule := '15 7 * * 5');
select cron.alter_job((select jobid from cron.job where jobname = 'coach-threshold-auto'), schedule := '30 2 * * 4');
select cron.schedule('coach-changeover-plans', '0 3 31 12 *',
  $job$select public.season_continuity(); select public.call_function('weekly-plans'); select public.call_function('starter-plans?next=1'); select cron.unschedule('coach-changeover-plans');$job$);
