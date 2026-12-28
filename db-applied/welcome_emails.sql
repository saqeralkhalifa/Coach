-- 28 December 2026: every new athlete gets one welcome email (edge function welcome-email, every five minutes).
create table if not exists public.welcome_emails (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.welcome_emails enable row level security;
revoke all on public.welcome_emails from anon, authenticated;
comment on table public.welcome_emails is 'One row per athlete who got the welcome email. Service role only, no policy on purpose.';
grant select, insert, delete on public.welcome_emails to service_role;
select cron.schedule('coach-welcome-email', '*/5 * * * *', $$select public.call_function('welcome-email')$$);
