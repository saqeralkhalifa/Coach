-- Applied 20 December 2026 as migration security_tighten_20261220.
revoke execute on function public.auto_approve_first_plans() from public, anon, authenticated;
do $$ declare r record; begin
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('is_server','fix_saqer_name','trg_fix_saqer','free_until','level_of','g4_week_start','g4_code') loop
    execute format('alter function %s set search_path = public, extensions, pg_temp', r.f);
  end loop;
end $$;
