-- Applied 20 December 2026 by the AI Coach project as migration coach_reply_feedback.
create table if not exists public.coach_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  message_id bigint not null references public.coach_messages(id) on delete cascade,
  vote smallint not null check (vote in (-1, 1)),
  unique (user_id, message_id)
);
alter table public.coach_feedback enable row level security;
create policy coach_feedback_read on public.coach_feedback for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy coach_feedback_insert on public.coach_feedback for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.coach_messages m where m.id = message_id and m.user_id = (select auth.uid()) and m.role <> 'athlete'));
create policy coach_feedback_update on public.coach_feedback for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy coach_feedback_delete on public.coach_feedback for delete to authenticated using (user_id = (select auth.uid()));
create index if not exists coach_feedback_message on public.coach_feedback(message_id);
grant select, insert, update, delete on public.coach_feedback to authenticated;
