-- 30 December 2026, Dr. Saqer AlKhalifa: free membership continues for everyone and nobody is paused over payment.
-- 2099-12-31 stands for "no end date"; the site shows it in words and never as a date.
create or replace function public.free_until() returns date language sql immutable
set search_path to 'public', 'extensions', 'pg_temp' as $function$ select date '2099-12-31' $function$;
select set_config('coach.internal', '1', true);
update public.profiles set paid_until = public.free_until() where paid_until is not null and paid_until < public.free_until();
select set_config('coach.internal', '', true);
