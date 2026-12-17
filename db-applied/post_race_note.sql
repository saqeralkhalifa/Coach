-- Post race coach note (approved by Dr. Saqer AlKhalifa on 12 December 2026). Applied on 17 December 2026 by the build as the migrations
-- post_race_note, ai_usage_allow_post_race_note, post_race_note_own_function and post_race_note_job; this file is their final state.
alter table public.plans add column if not exists post_race jsonb; -- {"key", "race", "day", "by", "at"}: the race and result the note was written for

alter table public.ai_usage drop constraint if exists ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check check (feature = any (array['chat','voice','nudge','plan_edit','feedback','daily_note','post_race_note']));

create or replace function public.on_race_result_note() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.call_function('post-race-note?user=' || new.user_id::text);
  return new;
exception when others then
  return new; -- a failed call never stops the athlete from saving a result; the daily job writes the note the next morning
end $$;
revoke all on function public.on_race_result_note() from public, anon, authenticated;
create or replace trigger race_results_post_race_note after insert on public.race_results
  for each row execute function public.on_race_result_note();

select cron.schedule('coach-post-race-note', '20 0 * * *', $$select public.call_function('post-race-note')$$);
