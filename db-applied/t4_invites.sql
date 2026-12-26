-- Step T4, personal invitation links (24 December 2026). Additive only: three profile columns, two trigger functions and two
-- functions for signed in members. No plan, payment, consent or membership row is changed.
-- Every athlete has a code; https://arabianmethod.com/?ref=<code> keeps it in the browser and sends it with the registration
-- (account metadata key ref). The profile of the new athlete then records who invited them. The inviter sees only how many
-- athletes joined through the link, never who they are. A member cannot set or change either column from the site.

alter table public.profiles add column if not exists invite_code text;
alter table public.profiles add column if not exists invited_by uuid references auth.users(id) on delete set null;
alter table public.profiles add column if not exists invited_at timestamptz;
create unique index if not exists profiles_invite_code_key on public.profiles (invite_code);

-- Eight characters from an alphabet without look-alike letters or digits.
create or replace function public.new_invite_code() returns text
language plpgsql volatile set search_path = public, extensions, pg_temp as $$
declare a text := 'abcdefghjkmnpqrstuvwxyz23456789'; c text; i int;
begin
  loop
    c := '';
    for i in 1..8 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists (select 1 from public.profiles where invite_code = c);
  end loop;
  return c;
end $$;
revoke all on function public.new_invite_code() from public, anon, authenticated;

update public.profiles set invite_code = public.new_invite_code() where invite_code is null;

-- On a new profile: give it a code, and record the inviter from the ref the registration carried.
create or replace function public.profiles_invite_new() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare r text; inv uuid;
begin
  if new.invite_code is null then new.invite_code := public.new_invite_code(); end if;
  new.invited_by := null; new.invited_at := null;
  select lower(raw_user_meta_data->>'ref') into r from auth.users where id = new.user_id;
  if r ~ '^[a-z0-9]{8}$' then
    select user_id into inv from public.profiles where invite_code = r and user_id <> new.user_id;
    if inv is not null then new.invited_by := inv; new.invited_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_invite_new on public.profiles;
create trigger profiles_invite_new before insert on public.profiles for each row execute function public.profiles_invite_new();

-- On every update: the code and the inviter keep their values unless the change comes from the server, an admin or invite_claim.
create or replace function public.profiles_invite_keep() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() and not public.is_server() and coalesce(current_setting('coach.invite', true), '') <> '1' then
    new.invite_code := old.invite_code; new.invited_by := old.invited_by; new.invited_at := old.invited_at;
  end if;
  if new.invite_code is null then new.invite_code := coalesce(old.invite_code, public.new_invite_code()); end if;
  return new;
end $$;
drop trigger if exists profiles_invite_keep on public.profiles;
create trigger profiles_invite_keep before update on public.profiles for each row execute function public.profiles_invite_keep();

-- For a registration whose ref did not reach the metadata (sign-in with Google or Apple, or the confirmation link opened in
-- another browser): the site sends the kept code once. It counts only for an account made in the last 14 days, with no inviter
-- yet, and a code that belongs to someone else who registered earlier.
create or replace function public.invite_claim(p_code text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); mine record; inv record;
begin
  if me is null then return false; end if;
  select p.user_id, p.invited_by, u.created_at into mine from public.profiles p join auth.users u on u.id = p.user_id where p.user_id = me;
  if mine.user_id is null or mine.invited_by is not null or mine.created_at < now() - interval '14 days' then return false; end if;
  select p.user_id, u.created_at into inv from public.profiles p join auth.users u on u.id = p.user_id where p.invite_code = lower(coalesce(p_code, ''));
  if inv.user_id is null or inv.user_id = me or inv.created_at >= mine.created_at then return false; end if;
  perform set_config('coach.invite', '1', true);
  update public.profiles set invited_by = inv.user_id, invited_at = now() where user_id = me;
  perform set_config('coach.invite', '', true);
  return true;
end $$;
revoke all on function public.invite_claim(text) from public, anon;
grant execute on function public.invite_claim(text) to authenticated;

-- What the inviter sees: the code and two counts, and no names.
create or replace function public.my_invites() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'code', (select invite_code from public.profiles where user_id = auth.uid()),
    'joined', (select count(*) from public.profiles where invited_by = auth.uid()),
    'finished', (select count(*) from public.profiles where invited_by = auth.uid() and race_distance is not null and years_training is not null)) end
$$;
revoke all on function public.my_invites() from public, anon;
grant execute on function public.my_invites() to authenticated;
