-- Coach records download, 21 December 2026, at Dr. Saqer AlKhalifa's request of 15:13 Bahrain.
-- A coach can download their own coaching records at any time and keep them after they leave.
-- It holds the coach's own work only: the coach profile and method, each athlete linked (first name and dates),
-- the sessions the coach changed with the coach's note, the messages the coach sent and the files the coach added
-- (name, kind, the coach's summary and status). It leaves out the athletes' workouts, health, lab values and their own messages,
-- which belong to the athletes (coach terms, section 7).
create or replace function public.coach_export() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare u uuid := auth.uid(); c public.coaches;
begin
  if u is null then raise exception 'not_signed_in'; end if;
  select * into c from public.coaches where user_id = u;
  if not found then raise exception 'not_a_coach'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'about', 'Your coaching records from Arabian Method. They hold your own work. Your athletes'' workouts, health details and their own messages belong to them and are not included.',
    'coach', jsonb_build_object('display_name', c.display_name, 'status', c.status, 'qualification', c.qualification,
      'qualification_note', c.qualification_note, 'years', c.years, 'sports', c.sports, 'languages', c.languages,
      'bio_en', c.bio_en, 'bio_ar', c.bio_ar, 'instagram', c.instagram, 'price_amount', c.price_amount,
      'price_currency', c.price_currency, 'price_show', c.price_show, 'listed', c.listed, 'terms_version', c.terms_version,
      'method_lines', c.method_lines, 'method_on', c.method_on, 'brief_email', c.brief_email, 'created_at', c.created_at),
    'invite_code', (select i.code from public.coach_invites i where i.coach_id = u),
    'athletes', coalesce((select jsonb_agg(jsonb_build_object('first_name', public.coach_first_name(p.full_name), 'status', l.status,
        'origin', l.origin, 'requested_at', l.created_at, 'confirmed_at', l.confirmed_at, 'ended_at', l.ended_at, 'ended_by', l.ended_by)
        order by l.created_at)
      from public.coach_links l left join public.profiles p on p.user_id = l.athlete_id where l.coach_id = u), '[]'::jsonb),
    'session_changes', coalesce((select jsonb_agg(jsonb_build_object('athlete', public.coach_first_name(p.full_name), 'day', s.day,
        'sport', s.sport, 'title', coalesce(s.title_en, s.title_ar), 'first_minutes', s.orig_minutes, 'minutes', s.minutes,
        'your_note', s.coach_note, 'changed_at', s.coach_edited_at) order by s.day)
      from public.sessions s left join public.profiles p on p.user_id = s.user_id where s.coach_edited_by = u), '[]'::jsonb),
    'messages_you_sent', coalesce((select jsonb_agg(jsonb_build_object('to', public.coach_first_name(p.full_name), 'sent_at', d.created_at,
        'text', d.body) order by d.created_at)
      from public.coach_dm d left join public.profiles p on p.user_id = d.athlete_id where d.coach_id = u and d.sender = 'coach'), '[]'::jsonb),
    'files_you_added', coalesce((select jsonb_agg(jsonb_build_object('athlete', public.coach_first_name(p.full_name), 'kind', f.kind,
        'file_name', f.file_name, 'your_summary', f.summary, 'status', f.status, 'added_at', f.created_at) order by f.created_at)
      from public.coach_files f left join public.profiles p on p.user_id = f.athlete_id where f.coach_id = u), '[]'::jsonb)
  );
end $$;
revoke all on function public.coach_export() from public, anon;
grant execute on function public.coach_export() to authenticated, service_role;
