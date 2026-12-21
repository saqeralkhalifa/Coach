-- Coach Instagram handle (optional), 21 December 2026, at Dr. Saqer AlKhalifa's request of 14:49 Bahrain.
-- The certificate stays optional: coach_apply never required it; the site check is removed in coach.js.
alter table public.coaches add column if not exists instagram text;
alter table public.coaches drop constraint if exists coaches_instagram_check;
alter table public.coaches add constraint coaches_instagram_check check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$');

create or replace function public.coach_ig_clean(t text) returns text language sql immutable set search_path = public, pg_temp as $$
  select nullif(regexp_replace(regexp_replace(regexp_replace(coalesce(trim(t),''), '^(https?://)?(www\.)?instagram\.com/', '', 'i'), '[/?#].*$', ''), '^@', ''), '')
$$;

create or replace function public.coach_apply(p jsonb)
 returns text language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare u uuid := auth.uid(); cur public.coaches; ig text := public.coach_ig_clean(p->>'instagram');
begin
  if u is null then raise exception 'not_signed_in'; end if;
  if not public.coach_mode_on() then raise exception 'coach_mode_off'; end if;
  select * into cur from public.coaches where user_id = u;
  if found and cur.status in ('refused','closed') then raise exception 'coach_closed'; end if;
  if coalesce(p->>'terms_version','') = '' then raise exception 'terms_required'; end if;
  if nullif(p->>'cert_path','') is not null and split_part(p->>'cert_path', '/', 1) <> u::text then raise exception 'bad_cert_path'; end if;
  if ig is not null and ig !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'bad_instagram'; end if;
  insert into public.coaches(user_id, display_name, bio_en, bio_ar, qualification, qualification_note, years, sports, languages,
                             price_amount, price_currency, price_show, listed, terms_version, cert_path, instagram)
  values (u, trim(p->>'display_name'), nullif(trim(p->>'bio_en'),''), nullif(trim(p->>'bio_ar'),''), trim(p->>'qualification'),
          nullif(trim(p->>'qualification_note'),''), nullif(p->>'years','')::int,
          coalesce(array(select jsonb_array_elements_text(p->'sports')), '{}'), coalesce(array(select jsonb_array_elements_text(p->'languages')), '{}'),
          nullif(p->>'price_amount','')::numeric, nullif(p->>'price_currency',''), coalesce((p->>'price_show')::boolean, false),
          coalesce((p->>'listed')::boolean, true), p->>'terms_version', nullif(p->>'cert_path',''), ig)
  on conflict (user_id) do update set display_name = excluded.display_name, bio_en = excluded.bio_en, bio_ar = excluded.bio_ar,
     qualification = excluded.qualification, qualification_note = excluded.qualification_note, years = excluded.years,
     sports = excluded.sports, languages = excluded.languages, price_amount = excluded.price_amount, price_currency = excluded.price_currency,
     price_show = excluded.price_show, listed = excluded.listed, terms_version = excluded.terms_version, updated_at = now(),
     cert_path = coalesce(excluded.cert_path, public.coaches.cert_path), instagram = excluded.instagram;
  perform set_config('coach.internal', '1', true);
  update public.profiles set setup_reminded_at = coalesce(setup_reminded_at, now()), setup_invited_at = coalesce(setup_invited_at, now())
   where user_id = u and (race_distance is null or years_training is null);
  perform set_config('coach.internal', '', true);
  return (select status from public.coaches where user_id = u);
end $function$;

drop function if exists public.admin_coaches();
create function public.admin_coaches()
 returns table(user_id uuid, status text, display_name text, qualification text, qualification_note text, years integer, sports text[], languages text[], email text, created_at timestamp with time zone, athletes bigint, cert_path text, instagram text)
 language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return query select c.user_id, c.status, c.display_name, c.qualification, c.qualification_note, c.years, c.sports, c.languages,
    u.email::text, c.created_at, (select count(*) from public.coach_links l where l.coach_id = c.user_id and l.status = 'active'), c.cert_path, c.instagram
    from public.coaches c join auth.users u on u.id = c.user_id order by (c.status = 'pending') desc, c.created_at;
end $function$;

drop function if exists public.coach_directory();
create function public.coach_directory()
 returns table(coach_id uuid, display_name text, qualification text, years integer, bio_en text, bio_ar text, sports text[], languages text[], price_amount numeric, price_currency text, athletes bigint, instagram text)
 language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not public.coach_mode_on() then return; end if;
  return query select c.user_id, c.display_name, c.qualification, c.years, c.bio_en, c.bio_ar, c.sports, c.languages,
    case when c.price_show then c.price_amount end, case when c.price_show then c.price_currency end,
    (select count(*) from public.coach_links l where l.coach_id = c.user_id and l.status = 'active'), c.instagram
    from public.coaches c where c.status = 'approved' and c.listed and c.user_id <> auth.uid() order by c.display_name;
end $function$;

drop function if exists public.coach_invite_preview(text);
create function public.coach_invite_preview(p_code text)
 returns table(coach_id uuid, display_name text, qualification text, years integer, bio_en text, bio_ar text, sports text[], languages text[], has_coach boolean, instagram text)
 language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not public.coach_mode_on() then return; end if;
  return query select c.user_id, c.display_name, c.qualification, c.years, c.bio_en, c.bio_ar, c.sports, c.languages,
    exists (select 1 from public.coach_links l where l.athlete_id = auth.uid() and l.status = 'active'), c.instagram
    from public.coach_invites i join public.coaches c on c.user_id = i.coach_id and c.status = 'approved'
   where i.code = lower(trim(p_code)) and c.user_id <> auth.uid();
end $function$;

drop function if exists public.my_coach();
create function public.my_coach()
 returns table(link_id bigint, status text, coach_id uuid, display_name text, qualification text, years integer, bio_en text, bio_ar text, since timestamp with time zone, expires_at timestamp with time zone, unread bigint, instagram text)
 language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not public.coach_mode_on() then return; end if;
  return query select l.id, case when l.status = 'requested' and l.expires_at < now() then 'expired' else l.status end, c.user_id, c.display_name,
    c.qualification, c.years, c.bio_en, c.bio_ar, coalesce(l.confirmed_at, l.created_at), l.expires_at,
    (select count(*) from public.coach_dm d where d.link_id = l.id and d.sender = 'coach' and d.read_at is null), c.instagram
    from public.coach_links l join public.coaches c on c.user_id = l.coach_id
   where l.athlete_id = auth.uid() and (l.status = 'active' or (l.status = 'requested' and l.expires_at > now()))
   order by (l.status = 'active') desc limit 1;
end $function$;

revoke all on function public.admin_coaches(), public.coach_directory(), public.coach_invite_preview(text), public.my_coach(), public.coach_ig_clean(text) from public, anon;
grant execute on function public.admin_coaches(), public.coach_directory(), public.coach_invite_preview(text), public.my_coach() to authenticated, service_role;
grant execute on function public.coach_ig_clean(text) to authenticated, service_role;
