-- 1 January 2027: one source for the limits of a week. The planner works them out, this trigger keeps them on the plan, and the coach reads them
-- there, so a rule changed in the planner holds everywhere. Members do not see the column on the site.
alter table public.plans add column if not exists limits jsonb;
create or replace function public.plan_keep_limits() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.limits is null then
    select jsonb_strip_nulls(jsonb_build_object('caps_minutes', c->'caps_minutes', 'single_run_max_min', c->'single_run_max_min', 'long_run_max_min', c->'long_run_max_min',
        'hard_sessions_max', c->'hard_sessions_max', 'hours_between_hard', c->'hours_between_hard', 'intervals_allowed', c->'intervals_allowed', 'phase', c->'phase',
        'is_recovery', c->'is_recovery', 'is_taper', c->'is_taper', 'level', c->'level', 'masters', c->'masters', 'rules_version', c->'rules_version'))
      into new.limits
      from public.plan_batches b, jsonb_each(b.context::jsonb) e, lateral (select e.value->'ctx' c) x
      where e.value->>'user_id' = new.user_id::text and c->>'week_start' = new.week_start::text and b.created_at > now() - interval '8 days'
      order by b.created_at desc limit 1;
  end if;
  return new;
end $$;
revoke all on function public.plan_keep_limits() from public, anon, authenticated;
drop trigger if exists plans_keep_limits on public.plans;
create trigger plans_keep_limits before insert on public.plans for each row execute function public.plan_keep_limits();
update public.plans p set limits = (select jsonb_strip_nulls(jsonb_build_object('caps_minutes', c->'caps_minutes', 'single_run_max_min', c->'single_run_max_min', 'long_run_max_min', c->'long_run_max_min',
        'hard_sessions_max', c->'hard_sessions_max', 'hours_between_hard', c->'hours_between_hard', 'intervals_allowed', c->'intervals_allowed', 'phase', c->'phase',
        'is_recovery', c->'is_recovery', 'is_taper', c->'is_taper', 'level', c->'level', 'masters', c->'masters', 'rules_version', c->'rules_version'))
      from public.plan_batches b, jsonb_each(b.context::jsonb) e, lateral (select e.value->'ctx' c) x
      where e.value->>'user_id' = p.user_id::text and c->>'week_start' = p.week_start::text and b.created_at <= p.created_at order by b.created_at desc limit 1)
  where p.limits is null and p.week_start >= date '2026-12-25';
