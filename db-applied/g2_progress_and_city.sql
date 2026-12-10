-- Applied 10 December 2026 at about 11:15 Bahrain by the AI Coach project as the migration g2_progress_and_city, with one change
-- written in below: in progress_weeks a week that started before 11 December 2026 and was not kept is neutral.
-- Step G2 of the game layer and audit 2 point 2 (city for the forecast), 10 December 2026.
-- Additive only: new columns, tables, functions, one trigger and one cron job. No existing row of plans, payments,
-- consents or memberships is changed. Safe to run twice.

-- 1. City for the forecast (audit 2, point 2). The site geocodes the name once with the Open-Meteo geocoding
--    service and stores the coordinates; evening-check reads them when present.
alter table public.profiles add column if not exists city text;
alter table public.profiles add column if not exists city_lat double precision;
alter table public.profiles add column if not exists city_lon double precision;
do $$ begin
  alter table public.profiles add constraint profiles_city_len_chk check (city is null or char_length(city) <= 80);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_city_coords_chk check ((city_lat is null or city_lat between -90 and 90) and (city_lon is null or city_lon between -180 and 180));
exception when duplicate_object then null; end $$;

-- 2. One switch per step that the site and the functions can read.
create table if not exists public.feature_flags (
  name text primary key,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.feature_flags enable row level security;
drop policy if exists feature_flags_read on public.feature_flags;
create policy feature_flags_read on public.feature_flags for select to anon, authenticated using (true);
grant select on public.feature_flags to anon, authenticated;
insert into public.feature_flags (name, enabled) values ('g2', false) on conflict (name) do nothing;

-- 3. Pause history, so a week paused for illness, pain or injury for three or more days counts as neutral.
create table if not exists public.profile_pauses (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  started date not null,
  ended date,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists profile_pauses_user_idx on public.profile_pauses (user_id, started);
alter table public.profile_pauses enable row level security;
drop policy if exists profile_pauses_own_select on public.profile_pauses;
create policy profile_pauses_own_select on public.profile_pauses for select to authenticated using (user_id = auth.uid() or public.is_admin());
grant select on public.profile_pauses to authenticated;

create or replace function public.log_profile_pause() returns trigger
language plpgsql security definer set search_path = public as $$
declare t date := (now() at time zone 'Asia/Bahrain')::date;
begin
  if new.status = 'paused' and old.status is distinct from 'paused' then
    insert into public.profile_pauses (user_id, started, reason) values (new.user_id, t, new.pause_reason);
  elsif old.status = 'paused' and new.status is distinct from 'paused' then
    update public.profile_pauses set ended = t where user_id = new.user_id and ended is null;
  end if;
  return new;
end $$;
drop trigger if exists profiles_pause_log on public.profiles;
create trigger profiles_pause_log after update of status on public.profiles
  for each row execute function public.log_profile_pause();
-- Athletes paused right now: the pause is taken to start on the day the profile last changed.
insert into public.profile_pauses (user_id, started, reason)
select p.user_id, (coalesce(p.updated_at, now()) at time zone 'Asia/Bahrain')::date, p.pause_reason
from public.profiles p
where p.status = 'paused' and not exists (select 1 from public.profile_pauses x where x.user_id = p.user_id and x.ended is null);

-- 4. Badges, a small fixed set (no badge for distance, time or pace).
create table if not exists public.badges (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('first_session','first_week','watch','first_test','heat_block','ramadan_block','level_1','level_2','level_3','level_4','level_5')),
  earned_at date not null,
  created_at timestamptz not null default now(),
  unique (user_id, kind)
);
alter table public.badges enable row level security;
drop policy if exists badges_own_select on public.badges;
create policy badges_own_select on public.badges for select to authenticated using (user_id = auth.uid() or public.is_admin());
grant select on public.badges to authenticated;

-- 5. Race results: the answer to "did you finish it", asked once per race. A yes is a medal.
create table if not exists public.race_results (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  race_name text not null check (char_length(race_name) between 1 and 160),
  race_day date not null,
  distance text,
  finished boolean not null,
  finish_time text check (finish_time is null or finish_time ~ '^[0-9]{1,2}:[0-5][0-9](:[0-5][0-9])?$'),
  created_at timestamptz not null default now(),
  unique (user_id, race_name, race_day)
);
alter table public.race_results enable row level security;
drop policy if exists race_results_own_select on public.race_results;
create policy race_results_own_select on public.race_results for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists race_results_own_insert on public.race_results;
create policy race_results_own_insert on public.race_results for insert to authenticated
  with check (user_id = auth.uid() and race_day <= (now() at time zone 'Asia/Bahrain')::date and race_day >= (now() at time zone 'Asia/Bahrain')::date - 120);
grant select, insert on public.race_results to authenticated;
grant usage, select on sequence public.race_results_id_seq to authenticated;

-- 6. The weeks, computed on demand from the plans and the kept sessions, for complete weeks only
--    (a week counts once its Thursday has ended in Bahrain). Definitions are those of spec Part 9, game layer:
--    kept at four in five planned sessions other than rest days, rounded down, at least one; neutral with no
--    approved plan, no planned session, or three or more days paused; one spare week to start, one more after
--    every four kept weeks, at most two; a missed week uses a spare silently, and without one the run starts again.
create or replace function public.progress_weeks(p_user uuid)
returns table (week_start date, planned int, kept int, required int, status text, streak int, spares int, total int)
language plpgsql stable security definer set search_path = public as $$
declare
  r record;
  v_streak int := 0; v_spares int := 1; v_count int := 0; v_total int := 0;
  v_today date := (now() at time zone 'Asia/Bahrain')::date;
begin
  for r in
    with w as (
      select distinct on (p.week_start) p.week_start as ws, p.id as plan_id
      from public.plans p
      where p.user_id = p_user and p.status in ('approved', 'sent') and p.week_start + 6 < v_today
      order by p.week_start, p.approved_at desc nulls last, p.id desc
    ), s as (
      select w.ws, se.id, se.day, se.sport
      from w join public.sessions se on se.plan_id = w.plan_id
      where se.sport <> 'rest' and coalesce(se.minutes, 0) > 0
    ), k as (
      select s.ws, count(*)::int as planned,
        (count(*) filter (where exists (select 1 from public.session_done d where d.session_id = s.id)
          or exists (select 1 from public.workouts wo where wo.user_id = p_user
            and (wo.started_at at time zone 'Asia/Bahrain')::date = s.day
            and (wo.sport = s.sport or (s.sport = 'brick' and wo.sport in ('bike', 'run'))))))::int as kept
      from s group by s.ws
    )
    select w.ws, coalesce(k.planned, 0) as planned, coalesce(k.kept, 0) as kept,
      (select coalesce(sum(greatest(0, least(coalesce(pp.ended, v_today), w.ws + 6) - greatest(pp.started, w.ws) + 1)), 0)
         from public.profile_pauses pp
         where pp.user_id = p_user and coalesce(pp.reason, '') <> 'payment_due'
           and pp.started <= w.ws + 6 and coalesce(pp.ended, v_today) >= w.ws)::int as paused_days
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
end $$;
revoke all on function public.progress_weeks(uuid) from public, anon, authenticated;
grant execute on function public.progress_weeks(uuid) to service_role;

create or replace function public.level_of(p_total int) returns int language sql immutable as $$
  select case when p_total >= 104 then 5 when p_total >= 52 then 4 when p_total >= 26 then 3 when p_total >= 12 then 2 when p_total >= 4 then 1 else 0 end
$$;

-- The summary the site, the week email and the coach read. An athlete reads only their own; the service role and
-- admins may name another athlete.
create or replace function public.progress_summary(p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  u uuid := case when p_user is not null and (coalesce(auth.role(), '') = 'service_role' or public.is_admin()) then p_user else auth.uid() end;
  l record; tot int; lvl int;
begin
  if u is null then return null; end if;
  select * into l from public.progress_weeks(u) order by week_start desc limit 1;
  tot := coalesce(l.total, 0); lvl := public.level_of(tot);
  return jsonb_build_object(
    'weeks_in_row', coalesce(l.streak, 0),
    'total_kept', tot,
    'spares', coalesce(l.spares, 1),
    'level', lvl,
    'next_level_at', case lvl when 0 then 4 when 1 then 12 when 2 then 26 when 3 then 52 when 4 then 104 else null end,
    'last_week', case when l.week_start is null then null else jsonb_build_object('week_start', l.week_start, 'status', l.status, 'planned', l.planned, 'kept', l.kept) end,
    'badges', coalesce((select jsonb_agg(jsonb_build_object('kind', b.kind, 'earned_at', b.earned_at) order by b.earned_at, b.id) from public.badges b where b.user_id = u), '[]'::jsonb),
    'medals', coalesce((select jsonb_agg(jsonb_build_object('race_name', m.race_name, 'race_day', m.race_day, 'distance', m.distance, 'finish_time', m.finish_time) order by m.race_day desc) from public.race_results m where m.user_id = u and m.finished), '[]'::jsonb)
  );
end $$;
revoke all on function public.progress_summary(uuid) from public, anon;
grant execute on function public.progress_summary(uuid) to authenticated, service_role;

-- 7. Badges are awarded hourly. Each is given once and never taken away.
create or replace function public.award_badges() returns int
language plpgsql security definer set search_path = public as $$
declare
  t date := (now() at time zone 'Asia/Bahrain')::date;
  n int := 0; c int; u record; w record; lvl int; got_first boolean;
begin
  -- First session kept: a Done tap or device mark, or a workout of the planned sport on a planned day.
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

  -- Watch connected.
  insert into public.badges (user_id, kind, earned_at)
  select p.user_id, 'watch', (p.intervals_connected_at at time zone 'Asia/Bahrain')::date from public.profiles p where p.intervals_connected_at is not null
  on conflict (user_id, kind) do nothing;
  get diagnostics c = row_count; n := n + c;

  -- First fitness test recorded.
  insert into public.badges (user_id, kind, earned_at)
  select f.user_id, 'first_test', min(f.day) from public.fitness_results f group by f.user_id
  on conflict (user_id, kind) do nothing;
  get diagnostics c = row_count; n := n + c;

  -- Heat acclimation block completed: the 14 day block has ended and at least half of its planned sessions were kept.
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

  -- Per athlete: first week kept, levels, and a Ramadan block kept (every counted week touching Ramadan kept, at least two).
  for u in select distinct pl.user_id from public.plans pl where pl.status in ('approved', 'sent') loop
    got_first := false;
    for w in select * from public.progress_weeks(u.user_id) order by week_start loop
      if w.status = 'kept' then
        if not got_first then
          insert into public.badges (user_id, kind, earned_at) values (u.user_id, 'first_week', w.week_start + 6) on conflict (user_id, kind) do nothing;
          get diagnostics c = row_count; n := n + c; got_first := true;
        end if;
        lvl := public.level_of(w.total);
        if lvl > 0 and w.total in (4, 12, 26, 52, 104) then
          insert into public.badges (user_id, kind, earned_at) values (u.user_id, 'level_' || lvl, w.week_start + 6) on conflict (user_id, kind) do nothing;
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
      and (select count(*) from public.progress_weeks(u.user_id) x where x.week_start <= rd.ends and x.week_start + 6 >= rd.starts and x.status <> 'neutral') >= 2
      and not exists (select 1 from public.progress_weeks(u.user_id) x where x.week_start <= rd.ends and x.week_start + 6 >= rd.starts and x.status in ('missed', 'missed_spare'))
    on conflict (user_id, kind) do nothing;
    get diagnostics c = row_count; n := n + c;
  end loop;
  return n;
end $$;
revoke all on function public.award_badges() from public, anon, authenticated;

select cron.schedule('coach-award-badges', '55 * * * *', 'select public.award_badges()');
