-- Applied to production as the migration g4_groups by the AI Coach project on 10 December 2026 at about 13:17 Bahrain,
-- which then set feature_flags g4 on and left g4_open off. Checked from the Training project at 13:35 Bahrain: every table
-- has row level security, group_join holds the ten member limit and g4_can_create reads g4_open.
-- Step G4 of the game layer: groups with one link, kudos and group challenges, 10 December 2026.
-- Additive only: new tables, functions and one feature flag row (g4, off). No existing row of plans, payments, consents
-- or memberships is changed. Safe to run twice.
--
-- Privacy model. Nobody reads another athlete's row from these tables directly. Every view of other people goes through
-- the security definer function group_view, which returns only the first name, the level, the founding member number and
-- whether the current week is kept, and only for members of a group the caller has joined. An athlete who never joined a
-- group is in no group, so no function returns them to anyone. Health, sleep, check-ins, injuries and pace are never read.
-- Every function that writes refuses while feature_flags g4 is off, except group_leave.
--
-- Revised 10 December 2026 after Dr. Saqer approved the consent text and the privacy sentence, with a staged start and small
-- groups: a second switch, feature_flags g4_open (off), decides who may create a group. While it is off only an admin can
-- create one, so the first group is one Dr. Saqer runs himself, and everyone invited by its link can join. When it is on, any
-- athlete with a finished profile (race_distance and years_training set) can create a group. A group holds at most ten
-- members, checked inside group_join. Apply this file once, then switch g4 on; switch g4_open on later.

insert into public.feature_flags (name, enabled) values ('g4', false) on conflict (name) do nothing;
insert into public.feature_flags (name, enabled) values ('g4_open', false) on conflict (name) do nothing;

create or replace function public.g4_on() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from public.feature_flags where name = 'g4'), false)
$$;

-- Who may create a group: an admin always; anyone else with a finished profile once g4_open is on.
create or replace function public.g4_can_create(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p_user is not null and (
    exists (select 1 from public.admins a where a.user_id = p_user)
    or (coalesce((select enabled from public.feature_flags where name = 'g4_open'), false)
        and exists (select 1 from public.profiles p where p.user_id = p_user and p.race_distance is not null and p.years_training is not null)))
$$;
revoke all on function public.g4_can_create(uuid) from public, anon, authenticated;

-- 1. Groups. The person who creates a group is its coach (a coach or a club captain). One link per group.
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  coach_id uuid not null references auth.users(id) on delete cascade,
  join_code text not null unique check (join_code ~ '^[a-z0-9]{10}$'),
  created_at timestamptz not null default now()
);
alter table public.groups enable row level security;

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('coach', 'member')),
  consent_version text not null,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user_idx on public.group_members (user_id);
alter table public.group_members enable row level security;

-- An athlete reads their own memberships and the groups they belong to (name and link), nothing about other members.
drop policy if exists group_members_own_select on public.group_members;
create policy group_members_own_select on public.group_members for select to authenticated using (user_id = auth.uid());
drop policy if exists groups_member_select on public.groups;
create policy groups_member_select on public.groups for select to authenticated
  using (exists (select 1 from public.group_members m where m.group_id = groups.id and m.user_id = auth.uid()));
grant select on public.groups, public.group_members to authenticated;

-- 2. Kudos: one a week from each athlete, to a member of a shared group who kept their week.
create table if not exists public.kudos (
  id bigserial primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  created_at timestamptz not null default now(),
  check (from_user <> to_user),
  unique (from_user, week_start)
);
alter table public.kudos enable row level security;
drop policy if exists kudos_own_select on public.kudos;
create policy kudos_own_select on public.kudos for select to authenticated using (from_user = auth.uid() or to_user = auth.uid());
grant select on public.kudos to authenticated;

-- 3. Challenges between groups. The measure is the share of members who kept every week of the challenge.
create table if not exists public.challenges (
  id bigserial primary key,
  kind text not null check (kind in ('duel', 'ramadan', 'summer_heat')),
  name_en text not null,
  name_ar text not null,
  starts date not null,
  ends date not null check (ends >= starts),
  enabled boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists challenges_season_uniq on public.challenges (kind, starts) where kind <> 'duel';
alter table public.challenges enable row level security;
drop policy if exists challenges_read on public.challenges;
create policy challenges_read on public.challenges for select to authenticated using (enabled or public.is_admin());
grant select on public.challenges to authenticated;

create table if not exists public.challenge_groups (
  challenge_id bigint not null references public.challenges(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, group_id)
);
alter table public.challenge_groups enable row level security;
drop policy if exists challenge_groups_member_select on public.challenge_groups;
create policy challenge_groups_member_select on public.challenge_groups for select to authenticated
  using (exists (select 1 from public.group_members m where m.group_id = challenge_groups.group_id and m.user_id = auth.uid()));
grant select on public.challenge_groups to authenticated;

-- The two seasonal challenges, prepared and switched off. Ramadan 1448 is expected to run from about 8 February to
-- 9 March 2027 (the dates follow public.ramadan_dates when a row exists); the summer heat block is June 2027.
insert into public.challenges (kind, name_en, name_ar, starts, ends, enabled)
select 'ramadan', 'Ramadan 2027', 'رمضان ٢٠٢٧',
  coalesce((select r.starts from public.ramadan_dates r where r.country = 'Bahrain' and r.starts >= '2027-01-01' order by r.starts limit 1), date '2027-02-08'),
  coalesce((select r.ends from public.ramadan_dates r where r.country = 'Bahrain' and r.starts >= '2027-01-01' order by r.starts limit 1), date '2027-03-09'),
  false
on conflict do nothing;
insert into public.challenges (kind, name_en, name_ar, starts, ends, enabled)
values ('summer_heat', 'Summer heat block 2027', 'كتلة حر الصيف ٢٠٢٧', date '2027-06-01', date '2027-06-30', false)
on conflict do nothing;

-- 4. Kept status of one week for one athlete, by the definitions of spec Part 9 (four in five planned sessions other than
--    rest days, rounded down, at least one). Works for the current, unfinished week too: kept once enough are done.
create or replace function public.week_kept(p_user uuid, p_ws date) returns boolean
language sql stable security definer set search_path = public as $$
  with pl as (
    select p.id from public.plans p where p.user_id = p_user and p.week_start = p_ws and p.status in ('approved', 'sent')
    order by p.approved_at desc nulls last, p.id desc limit 1
  ), s as (
    select se.id, se.day, se.sport from public.sessions se join pl on pl.id = se.plan_id
    where se.sport <> 'rest' and coalesce(se.minutes, 0) > 0
  ), k as (
    select count(*) as planned,
      count(*) filter (where exists (select 1 from public.session_done d where d.session_id = s.id)
        or exists (select 1 from public.workouts wo where wo.user_id = p_user and (wo.started_at at time zone 'Asia/Bahrain')::date = s.day
          and (wo.sport = s.sport or (s.sport = 'brick' and wo.sport in ('bike', 'run'))))) as kept
    from s
  )
  select planned > 0 and kept >= greatest(1, floor(planned * 4 / 5.0)) from k
$$;
revoke all on function public.week_kept(uuid, date) from public, anon, authenticated;

create or replace function public.g4_week_start() returns date language sql stable as $$
  select d - ((extract(dow from d)::int + 2) % 7) from (select (now() at time zone 'Asia/Bahrain')::date as d) x
$$;

create or replace function public.g4_code() returns text language sql volatile as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 10)
$$;

-- 5. Functions the site calls. Each checks the caller and the g4 switch.
create or replace function public.group_create(p_name text, p_consent text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); g public.groups; c text;
begin
  if u is null then raise exception 'not_signed_in'; end if;
  if not public.g4_on() then raise exception 'groups_off'; end if;
  if coalesce(p_consent, '') = '' then raise exception 'consent_required'; end if;
  if not public.g4_can_create(u) then raise exception 'create_closed'; end if;
  if (select count(*) from public.groups where coach_id = u) >= 5 then raise exception 'too_many_groups'; end if;
  loop
    c := public.g4_code();
    exit when not exists (select 1 from public.groups where join_code = c);
  end loop;
  insert into public.groups (name, coach_id, join_code) values (btrim(p_name), u, c) returning * into g;
  insert into public.group_members (group_id, user_id, role, consent_version) values (g.id, u, 'coach', p_consent);
  return jsonb_build_object('id', g.id, 'name', g.name, 'join_code', g.join_code);
end $$;

-- Before joining, the link shows only the group's name and how many members it has.
create or replace function public.group_preview(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.g4_on() or auth.uid() is null then null else
    (select jsonb_build_object('name', g.name, 'members', (select count(*) from public.group_members m where m.group_id = g.id),
      'full', (select count(*) from public.group_members m where m.group_id = g.id) >= 10,
      'joined', exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid()))
     from public.groups g where g.join_code = lower(btrim(p_code))) end
$$;

create or replace function public.group_join(p_code text, p_consent text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); g public.groups;
begin
  if u is null then raise exception 'not_signed_in'; end if;
  if not public.g4_on() then raise exception 'groups_off'; end if;
  if coalesce(p_consent, '') = '' then raise exception 'consent_required'; end if;
  select * into g from public.groups where join_code = lower(btrim(p_code));
  if g.id is null then raise exception 'no_such_group'; end if;
  if exists (select 1 from public.group_members where group_id = g.id and user_id = u) then return jsonb_build_object('id', g.id, 'name', g.name); end if;
  -- Small groups: at most ten members, counted under a lock on the group row so two joins cannot pass the limit together.
  perform 1 from public.groups where id = g.id for update;
  if (select count(*) from public.group_members where group_id = g.id) >= 10 then raise exception 'group_full'; end if;
  insert into public.group_members (group_id, user_id, role, consent_version) values (g.id, u, 'member', p_consent)
  on conflict (group_id, user_id) do nothing;
  return jsonb_build_object('id', g.id, 'name', g.name);
end $$;

-- Leaving works even while groups are switched off, so an athlete can always withdraw. A coach who leaves closes the group.
create or replace function public.group_leave(p_group uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.groups where id = p_group and coach_id = u) then
    delete from public.groups where id = p_group;
  else
    delete from public.group_members where group_id = p_group and user_id = u;
    delete from public.kudos where group_id = p_group and (from_user = u or to_user = u);
  end if;
  return true;
end $$;

-- The member view: for each group the caller joined, its members with first name, level, founding number and whether they
-- kept the current week. A member who switched progress marks off shows only the first name. The caller also learns whether
-- they can still send this week's kudos and whether they received any; nobody else sees kudos.
create or replace function public.group_view() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); ws date := public.g4_week_start(); out jsonb := '[]'::jsonb; g record; mem jsonb; sent uuid;
begin
  if u is null or not public.g4_on() then return '[]'::jsonb; end if;
  select to_user into sent from public.kudos where from_user = u and week_start = ws;
  for g in select gr.* from public.groups gr join public.group_members m on m.group_id = gr.id and m.user_id = u order by gr.created_at loop
    select coalesce(jsonb_agg(jsonb_build_object(
        'uid', case when x.user_id = u then null else x.user_id end,
        'me', x.user_id = u,
        'coach', x.role = 'coach',
        'first_name', nullif(split_part(btrim(coalesce(p.full_name, '')), ' ', 1), ''),
        'level', case when p.progress_marks is false then null else public.level_of(coalesce((select w.total from public.progress_weeks(x.user_id) w order by w.week_start desc limit 1), 0)) end,
        'founding_no', case when p.progress_marks is false then null else p.founding_no end,
        'kept_week', case when p.progress_marks is false then null else public.week_kept(x.user_id, ws) end
      ) order by (x.role = 'coach') desc, x.joined_at), '[]'::jsonb)
      into mem
      from public.group_members x left join public.profiles p on p.user_id = x.user_id
      where x.group_id = g.id;
    out := out || jsonb_build_array(jsonb_build_object(
      'id', g.id, 'name', g.name, 'coach', g.coach_id = u,
      'join_code', case when g.coach_id = u then g.join_code else null end,
      'members', mem,
      'kudos_sent_to', case when sent is not null and exists (select 1 from public.group_members where group_id = g.id and user_id = sent) then sent else null end,
      'kudos_sent', sent is not null,
      'kudos_received', (select count(*) from public.kudos k where k.group_id = g.id and k.to_user = u and k.week_start = ws)
    ));
  end loop;
  return out;
end $$;

create or replace function public.send_kudos(p_group uuid, p_to uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); ws date := public.g4_week_start();
begin
  if u is null then raise exception 'not_signed_in'; end if;
  if not public.g4_on() then raise exception 'groups_off'; end if;
  if p_to = u then raise exception 'not_yourself'; end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = u)
     or not exists (select 1 from public.group_members where group_id = p_group and user_id = p_to) then raise exception 'not_in_group'; end if;
  if coalesce((select progress_marks from public.profiles where user_id = p_to), true) is false or not public.week_kept(p_to, ws) then raise exception 'week_not_kept'; end if;
  insert into public.kudos (group_id, from_user, to_user, week_start) values (p_group, u, p_to, ws);
  return true;
exception when unique_violation then raise exception 'kudos_used';
end $$;

-- Challenges: a coach enters their group in an enabled challenge, or opens a month long duel with another group by its link.
create or replace function public.challenge_enter(p_challenge bigint, p_group uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not public.g4_on() then raise exception 'groups_off'; end if;
  if not exists (select 1 from public.groups where id = p_group and coach_id = auth.uid()) then raise exception 'coach_only'; end if;
  if not exists (select 1 from public.challenges where id = p_challenge and enabled and ends >= (now() at time zone 'Asia/Bahrain')::date) then raise exception 'no_such_challenge'; end if;
  insert into public.challenge_groups (challenge_id, group_id) values (p_challenge, p_group) on conflict do nothing;
  return true;
end $$;

create or replace function public.challenge_duel(p_group uuid, p_other_code text) returns bigint
language plpgsql security definer set search_path = public as $$
declare other uuid; c bigint; s date := public.g4_week_start() + 7;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not public.g4_on() then raise exception 'groups_off'; end if;
  if not exists (select 1 from public.groups where id = p_group and coach_id = auth.uid()) then raise exception 'coach_only'; end if;
  select id into other from public.groups where join_code = lower(btrim(p_other_code)) and id <> p_group;
  if other is null then raise exception 'no_such_group'; end if;
  insert into public.challenges (kind, name_en, name_ar, starts, ends, enabled, created_by)
  values ('duel', 'Four week challenge', 'تحدي الأسابيع الأربعة', s, s + 27, true, auth.uid()) returning id into c;
  insert into public.challenge_groups (challenge_id, group_id) values (c, p_group), (c, other);
  return c;
end $$;

-- Standings: per group in the challenge, the share of members who kept every complete week of it so far (neutral weeks
-- do not count against a member). Group names and shares only; no member is named.
create or replace function public.challenge_view() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or not public.g4_on() then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'name_en', c.name_en, 'name_ar', c.name_ar, 'starts', c.starts, 'ends', c.ends,
      'groups', (select jsonb_agg(jsonb_build_object('name', g.name, 'mine', exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid()),
          'share', (select round(100.0 * count(*) filter (where not exists (
                        select 1 from public.progress_weeks(m2.user_id) w
                        where w.week_start between c.starts and c.ends - 6 and w.status in ('missed', 'missed_spare'))) / greatest(1, count(*)))
                    from public.group_members m2 where m2.group_id = g.id)) order by g.name)
        from public.challenge_groups cg join public.groups g on g.id = cg.group_id where cg.challenge_id = c.id)) order by c.starts)
    from public.challenges c
    where c.enabled and exists (select 1 from public.challenge_groups cg join public.group_members m on m.group_id = cg.group_id
                                where cg.challenge_id = c.id and m.user_id = auth.uid())), '[]'::jsonb) end
$$;

-- Seasonal challenges a coach may enter (enabled ones only; both prepared ones stay off until switched on).
create or replace function public.challenge_open() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or not public.g4_on() then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name_en', name_en, 'name_ar', name_ar, 'starts', starts, 'ends', ends) order by starts)
    from public.challenges where enabled and kind <> 'duel' and ends >= (now() at time zone 'Asia/Bahrain')::date), '[]'::jsonb) end
$$;

revoke all on function public.group_create(text, text), public.group_preview(text), public.group_join(text, text), public.group_leave(uuid),
  public.group_view(), public.send_kudos(uuid, uuid), public.challenge_enter(bigint, uuid), public.challenge_duel(uuid, text),
  public.challenge_view(), public.challenge_open() from public, anon;
grant execute on function public.group_create(text, text), public.group_preview(text), public.group_join(text, text), public.group_leave(uuid),
  public.group_view(), public.send_kudos(uuid, uuid), public.challenge_enter(bigint, uuid), public.challenge_duel(uuid, text),
  public.challenge_view(), public.challenge_open() to authenticated;
grant execute on function public.g4_on() to anon, authenticated;
