-- Step T5, data from devices first (31 December 2026). Additive: two columns, two trigger functions, three triggers.
-- No plan, payment, consent or membership row is changed. Safe to run twice.
--
-- Sleep and resting heart rate from a device arrive as checkins rows with source 'intervals' (daily and weekly-plans sync).
-- A daily check-in typed on My week is the row with source 'checkin'. Every reader merges the rows of a day and skips null
-- values, so a hand value only wins for sure when the device row holds no value for that field. These triggers keep the
-- device reading in device_sleep_hours and device_resting_hr, and leave sleep_hours or resting_hr empty on the device row
-- whenever the athlete typed their own value for that day. A later sync keeps that order. When the athlete clears their own
-- value again, the device value comes back.

alter table public.checkins add column if not exists device_sleep_hours numeric;
alter table public.checkins add column if not exists device_resting_hr integer;

create or replace function public.checkins_device_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare h record;
begin
  if new.source <> 'intervals' then return new; end if;
  new.device_sleep_hours := coalesce(new.sleep_hours, new.device_sleep_hours);
  new.device_resting_hr := coalesce(new.resting_hr, new.device_resting_hr);
  -- On insert only the reading is kept. INSERT ... ON CONFLICT copies the inserted values into the update, so emptying a field
  -- here would reach the update as an empty value. checkins_hand_after touches a newly inserted device row instead.
  if tg_op = 'INSERT' then return new; end if;
  select c.sleep_hours, c.resting_hr into h from public.checkins c
   where c.user_id = new.user_id and c.day = new.day and c.source = 'checkin';
  if found then
    new.sleep_hours := case when h.sleep_hours is not null then null else new.device_sleep_hours end;
    new.resting_hr := case when h.resting_hr is not null then null else new.device_resting_hr end;
  end if;
  return new;
end $$;
revoke all on function public.checkins_device_row() from public, anon, authenticated;

drop trigger if exists checkins_device_before on public.checkins;
create trigger checkins_device_before before insert or update on public.checkins
  for each row execute function public.checkins_device_row();

create or replace function public.checkins_hand_wins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Touch the device row of the day, so checkins_device_row sets its values again against the hand row.
  if new.source = 'intervals' then
    update public.checkins d set sleep_hours = d.device_sleep_hours, resting_hr = d.device_resting_hr where d.id = new.id;
  elsif new.source = 'checkin' then
    update public.checkins d set sleep_hours = d.device_sleep_hours, resting_hr = d.device_resting_hr
     where d.user_id = new.user_id and d.day = new.day and d.source = 'intervals';
  end if;
  return null;
end $$;
revoke all on function public.checkins_hand_wins() from public, anon, authenticated;

drop trigger if exists checkins_hand_after on public.checkins;
create trigger checkins_hand_after after insert or update of sleep_hours, resting_hr on public.checkins
  for each row when (new.source = 'checkin') execute function public.checkins_hand_wins();
drop trigger if exists checkins_device_after on public.checkins;
create trigger checkins_device_after after insert on public.checkins
  for each row when (new.source = 'intervals') execute function public.checkins_hand_wins();

-- Keep the device reading of the rows already stored. On a day with a typed value the device row then leaves that field empty.
update public.checkins set device_sleep_hours = coalesce(device_sleep_hours, sleep_hours), device_resting_hr = coalesce(device_resting_hr, resting_hr)
 where source = 'intervals' and (device_sleep_hours is null or device_resting_hr is null);
