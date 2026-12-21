-- Training methods (21 December 2026, coach-preview branch, NOT applied to the live project).
-- An athlete chooses how they are coached: the Arabian Method algorithm (am, the default), one of twelve
-- published methods (each based on a coach's published work and not endorsed by that coach), or their own
-- human coach (coach mode). Twelve methods approved by Dr. Saqer AlKhalifa on 21 December 2026 at 08:57 Bahrain and seventeen more at 09:30, AI Coach doc
-- "Training methods catalog draft". The safety rules of the plan checker apply to every method.
-- Hidden until feature_flags methods is switched on.

insert into public.feature_flags(name, enabled) values ('methods', false) on conflict do nothing;

alter table public.profiles add column if not exists training_method text not null default 'am';
alter table public.profiles add column if not exists training_method_at timestamptz;

-- Which methods an athlete may choose. Returns null when allowed, otherwise a reason code the site translates.
-- Keep in step with methodWhy in coach.js and methodAllowed in fn-pending/methods.ts.
drop function if exists public.method_block_reason(text, text, text, int);
create or replace function public.method_block_reason(p_method text, p_dist text, p_years text, p_days int, p_power boolean default false)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_method in ('am', 'coach') then null
    when p_method not in ('daniels','pfitzinger','hansons','lydiard','norwegian_dt','eighty20','canova','maf','galloway','friel','trisutto','norwegian_tri',
                          'first','mcmillan','hudson','magness','tinman','magill','higdon','c25k','koop','uphill',
                          'purple_patch','iron_fit','time_crunched','going_long','swim_smooth','total_immersion','power_meter') then 'unknown'
    when p_dist is null or p_dist = '' then 'no_race'
    when p_method in ('daniels','pfitzinger','hansons','lydiard','norwegian_dt','canova','galloway','first','mcmillan','hudson','magness','tinman','magill','higdon','c25k','koop','uphill')
         and p_dist not in ('3k','5k','10k','15k','half_marathon','marathon','ultra') then 'running_only'
    when p_method in ('friel','trisutto','norwegian_tri','purple_patch','iron_fit','time_crunched','going_long','swim_smooth','total_immersion','power_meter')
         and p_dist not in ('sprint','olympic','70.3','ironman') then 'triathlon_only'
    when p_method in ('pfitzinger','hansons') and p_dist not in ('half_marathon','marathon') then 'half_or_marathon'
    when p_method = 'canova' and p_dist <> 'marathon' then 'marathon_only'
    when p_method in ('norwegian_dt','first','hudson','magness','tinman','higdon') and p_dist = 'ultra' then 'not_ultra'
    when p_method = 'koop' and p_dist <> 'ultra' then 'ultra_only'
    when p_method = 'uphill' and p_dist not in ('half_marathon','marathon','ultra') then 'long_run'
    when p_method = 'c25k' and p_dist not in ('3k','5k') then 'five_k_only'
    when p_method = 'c25k' and coalesce(p_years, '') not in ('lt1','1to2') then 'new_runner'
    when p_method in ('iron_fit','going_long') and p_dist not in ('70.3','ironman') then 'long_tri'
    when p_method = 'time_crunched' and p_dist = 'ironman' then 'not_ironman'
    when p_method = 'power_meter' and not coalesce(p_power, false) then 'power_meter'
    when p_method in ('norwegian_dt','canova','norwegian_tri') and coalesce(p_years, '') not in ('3to5','gt5') then 'three_years'
    when p_method = 'hansons' and coalesce(p_days, 0) < 5 then 'five_days'
    else null end;
$$;

create or replace function public.profiles_method_check() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare why text; jrole text;
begin
  if new.training_method is distinct from old.training_method then
    -- members (signed in or not) are checked; the service role and direct database work are not
    begin jrole := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', ''); exception when others then jrole := ''; end;
    if jrole in ('authenticated', 'anon') then
      if new.training_method <> 'am' and not exists (select 1 from public.feature_flags where name = 'methods' and enabled) then
        raise exception 'methods_off';
      end if;
      why := public.method_block_reason(new.training_method, new.race_distance, new.years_training, coalesce(array_length(new.train_days, 1), 0), new.has_power);
      if why is not null then raise exception 'method_blocked:%', why; end if;
    end if;
    new.training_method_at := now();
  end if;
  return new;
end $$;

drop trigger if exists profiles_method_check on public.profiles;
create trigger profiles_method_check before update of training_method on public.profiles
  for each row execute function public.profiles_method_check();

alter table public.profiles drop constraint if exists profiles_training_method_known;
alter table public.profiles add constraint profiles_training_method_known check (training_method in
  ('am','coach','daniels','pfitzinger','hansons','lydiard','norwegian_dt','eighty20','canova','maf','galloway','friel','trisutto','norwegian_tri',
   'first','mcmillan','hudson','magness','tinman','magill','higdon','c25k','koop','uphill',
   'purple_patch','iron_fit','time_crunched','going_long','swim_smooth','total_immersion','power_meter'));

revoke execute on function public.profiles_method_check() from public, anon, authenticated;
