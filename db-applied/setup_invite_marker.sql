-- Applied to production by the Training project build on 14 December 2026 at about 09:10 Bahrain (migration setup_invite_marker).
-- One time setup invitation (release schedule row of 14 December 2026). Additive only.
alter table public.profiles add column if not exists setup_invited_at timestamptz;
comment on column public.profiles.setup_invited_at is 'When the one time setup invitation (starter-plans?setupinvite=1) was sent. Set once; the invitation never goes twice.';
