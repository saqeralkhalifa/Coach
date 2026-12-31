-- Groups add their own public training (31 December 2026). The form is /calendar/add/, the approval is on the Admin page.
-- The public can only call submit_group_training. Nobody but an admin reads the requests, and nothing reaches
-- calendar_items before admin_group_training_decide approves it. No name, phone or email of a person is asked for.
create table if not exists public.group_trainings (
  id bigint generated always as identity primary key,
  ref text not null unique,
  created_at timestamptz not null default now(),
  lang text not null check (lang in ('en','ar')),
  group_name text not null check (char_length(group_name) between 2 and 80),
  group_name_ar text check (char_length(group_name_ar) <= 80),
  social_type text not null check (social_type in ('instagram','facebook','strava','x','tiktok','website')),
  social_url text not null check (social_url ~ '^https://' and char_length(social_url) <= 200),
  since_year smallint not null,
  size text check (size in ('s','m','l','xl')),
  who text not null check (who in ('all','women','men')),
  country text not null check (country in ('Bahrain','Saudi Arabia','United Arab Emirates','Qatar','Kuwait','Oman')),
  sessions jsonb not null,
  status text not null default 'waiting' check (status in ('waiting','approved','refused')),
  decided_at timestamptz, decided_note text
);
alter table public.group_trainings enable row level security;
revoke all on public.group_trainings from anon, authenticated;

create or replace function public.group_training_label(p_sport text, p_type text, p_lang text) returns text language sql immutable set search_path = '' as $$
  select v.o ->> p_lang from (select ('{
   "run":{"easy":{"en":"easy run","ar":"جري خفيف"},"long":{"en":"long run","ar":"جري طويل"},"speed":{"en":"speed session","ar":"تمارين سرعة"},"tempo":{"en":"tempo run","ar":"جري بإيقاع ثابت"},"hills":{"en":"hill session","ar":"تمارين مرتفعات"},"social":{"en":"social run","ar":"جري اجتماعي"}},
   "trail":{"easy":{"en":"easy trail run","ar":"جري خفيف في الطبيعة"},"long":{"en":"long trail run","ar":"جري طويل في الطبيعة"},"hills":{"en":"trail hill session","ar":"مرتفعات في الطبيعة"}},
   "run_walk":{"social":{"en":"run and walk","ar":"جري ومشي"},"walk":{"en":"walk","ar":"مشي"}},
   "ride":{"social":{"en":"social ride","ar":"جولة دراجات اجتماعية"},"long":{"en":"long ride","ar":"جولة دراجات طويلة"},"speed":{"en":"fast ride","ar":"جولة دراجات سريعة"}},
   "swim":{"open":{"en":"open water swim","ar":"سباحة في المياه المفتوحة"},"pool":{"en":"pool swim","ar":"سباحة في المسبح"}},
   "triathlon":{"brick":{"en":"ride then run","ar":"دراجة ثم جري"},"mixed":{"en":"triathlon training","ar":"تدريب ترايثلون"}},
   "multi":{"mixed":{"en":"mixed training","ar":"تدريب متنوع"}}}'::jsonb) -> p_sport -> p_type o) v
$$;

-- The year the group started, shown on its card in the Groups tab.
alter table public.calendar_items add column if not exists group_since smallint;
grant select (group_since) on public.calendar_items to anon, authenticated;

-- Checks and cleans one request, stores it, and returns the reference number shown to the group.
create or replace function public.submit_group_training(p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Bahrain')::date;
  s jsonb; clean jsonb := '[]'; days jsonb; soc text; url text; st text; r text; nm text; nm_ar text; yr int; km numeric; km2 numeric; rows_n int := 0;
  txt constant text := '[[:cntrl:]<>]';
begin
  if pg_column_size(p) > 20000 then raise exception 'bad_request'; end if;
  if (select count(*) from public.group_trainings where created_at > now() - interval '1 hour') >= 30
     or (select count(*) from public.group_trainings where status = 'waiting') >= 200 then raise exception 'busy'; end if;
  nm := btrim(regexp_replace(regexp_replace(coalesce(p->>'group_name',''), txt, '', 'g'), '\s*[,،]\s*', ' ', 'g'));
  nm_ar := nullif(btrim(regexp_replace(regexp_replace(coalesce(p->>'group_name_ar',''), txt, '', 'g'), '\s*[,،]\s*', ' ', 'g')), '');
  if char_length(nm) not between 2 and 80 or char_length(coalesce(nm_ar,'')) > 80 then raise exception 'bad_name'; end if;
  st := p->>'social_type'; soc := btrim(coalesce(p->>'social',''));
  if st = 'instagram' then
    soc := regexp_replace(regexp_replace(soc, '^(https?://)?(www\.)?instagram\.com/', '', 'i'), '^@|[/?].*$', '', 'g');
    if soc !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'bad_social'; end if;
    url := 'https://www.instagram.com/' || lower(soc) || '/';
  else
    url := regexp_replace(soc, '^http://', 'https://', 'i');
    if url !~* '^https://' then url := 'https://' || url; end if;
    if url ~ '[\s"''<>\\]' or char_length(url) > 200 or url !~* '^https://([a-z0-9-]+\.)+[a-z]{2,}(/|$)'
       or (st = 'facebook' and url !~* '^https://([a-z]+\.)?(facebook|fb)\.com/.')
       or (st = 'strava' and url !~* '^https://([a-z]+\.)?strava\.(com|app\.link)/.')
       or (st = 'x' and url !~* '^https://(www\.)?(x|twitter)\.com/.')
       or (st = 'tiktok' and url !~* '^https://(www\.)?tiktok\.com/.') then raise exception 'bad_social'; end if;
  end if;
  yr := case when p->>'since_year' ~ '^\d{4}$' then (p->>'since_year')::int end;
  if yr is null or yr < 1950 or yr > extract(year from today) then raise exception 'bad_since'; end if;
  if jsonb_typeof(p->'sessions') is distinct from 'array' or jsonb_array_length(p->'sessions') not between 1 and 8 then raise exception 'bad_sessions'; end if;
  for s in select * from jsonb_array_elements(p->'sessions') loop
    if public.group_training_label(s->>'sport', s->>'type', 'en') is null then raise exception 'bad_type'; end if;
    if s->>'repeat' = 'weekly' then
      select jsonb_agg(d order by d) into days from (select distinct x::int d from jsonb_array_elements_text(case when jsonb_typeof(s->'days') = 'array' then s->'days' else '[]' end) x where x ~ '^[0-6]$') q;
      if days is null then raise exception 'bad_day'; end if;
      rows_n := rows_n + jsonb_array_length(days);
    elsif s->>'repeat' = 'once' then
      days := null; rows_n := rows_n + 1;
      if coalesce(s->>'day','') !~ '^\d{4}-\d{2}-\d{2}$' or (s->>'day')::date < today or (s->>'day')::date > today + 365 then raise exception 'bad_day'; end if;
    else raise exception 'bad_day'; end if;
    if coalesce(s->>'time','') !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'bad_time'; end if;
    km := case when s->>'km' ~ '^\d{1,3}(\.\d{1,2})?$' then (s->>'km')::numeric end;
    km2 := case when s->>'km_to' ~ '^\d{1,3}(\.\d{1,2})?$' then (s->>'km_to')::numeric end;
    if km is null and coalesce(s->>'km_varies','') <> 'true' then raise exception 'bad_km'; end if;
    if km <= 0 or km > 400 or km2 > 400 or km2 < km then raise exception 'bad_km'; end if;
    if char_length(btrim(coalesce(s->>'city',''))) not between 2 and 60 or char_length(btrim(coalesce(s->>'venue',''))) not between 2 and 120 then raise exception 'bad_place'; end if;
    if coalesce(s->>'map','') <> '' and (s->>'map' !~* '^https://([a-z0-9-]+\.)*(google\.[a-z.]{2,6}|goo\.gl|g\.co|apple\.com|maps\.apple|waze\.com)/' or s->>'map' ~ '[\s"''<>\\]' or char_length(s->>'map') > 400) then raise exception 'bad_map'; end if;
    if char_length(coalesce(s->>'note','')) > 160 then raise exception 'bad_note'; end if;
    clean := clean || jsonb_strip_nulls(jsonb_build_object('repeat', s->>'repeat', 'days', days, 'day', case when s->>'repeat' = 'once' then s->>'day' end,
      'time', s->>'time', 'sport', s->>'sport', 'type', s->>'type', 'km', km, 'km_to', case when km2 > km then km2 end,
      'level', case when s->>'level' in ('all','beginner','intermediate','advanced') then s->>'level' else 'all' end,
      'free', case when s->>'free' in ('true','false') then (s->>'free')::boolean end,
      'city', btrim(regexp_replace(s->>'city', txt, '', 'g')), 'venue', btrim(regexp_replace(s->>'venue', txt, '', 'g')),
      'map', nullif(s->>'map',''), 'note', nullif(btrim(regexp_replace(coalesce(s->>'note',''), txt, '', 'g')), '')));
  end loop;
  if rows_n > 30 then raise exception 'bad_sessions'; end if;
  if exists (select 1 from public.group_trainings g where g.status = 'waiting' and g.social_url = url and g.sessions = clean) then raise exception 'already_sent'; end if;
  r := 'AM-' || upper(substr(md5(gen_random_uuid()::text), 1, 5));
  insert into public.group_trainings (ref, lang, group_name, group_name_ar, social_type, social_url, since_year, size, who, country, sessions)
  values (r, case when p->>'lang' = 'ar' then 'ar' else 'en' end, nm, nm_ar, st, url, yr, case when p->>'size' in ('s','m','l','xl') then p->>'size' end, p->>'who', p->>'country', clean);
  return r;
exception
  when check_violation or not_null_violation or datetime_field_overflow or invalid_datetime_format then raise exception 'bad_request';
end $$;

-- Waiting requests first, then the last ten decided ones, each with what the same group already has on the calendar.
create or replace function public.admin_group_trainings() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return coalesce((select jsonb_agg(to_jsonb(q) - 'o' order by q.o, q.id) from (
    (select g.*, 0 o,
      (select jsonb_agg(s || jsonb_build_object('label', public.group_training_label(s->>'sport', s->>'type','en'), 'label_ar', public.group_training_label(s->>'sport', s->>'type','ar'),
         'city_ar', (select c.city_ar from public.calendar_items c where c.country = g.country and c.city_ar is not null and (lower(c.city) = lower(s->>'city') or c.city_ar = s->>'city') limit 1),
         'city_en', (select c.city from public.calendar_items c where c.country = g.country and c.city is not null and (lower(c.city) = lower(s->>'city') or c.city_ar = s->>'city') limit 1)) order by n)
         from jsonb_array_elements(g.sessions) with ordinality e(s, n)) shown,
      (select jsonb_agg(jsonb_build_object('name', c.name, 'weekday', c.weekday, 'day', c.day, 'time', c.start_time, 'venue', c.venue) order by c.weekday, c.day, c.start_time)
         from public.calendar_items c where c.active and c.kind = 'training' and (c.day is null or c.day >= current_date) and c.country = g.country
         and (c.link_url = g.social_url or lower(split_part(c.name, ', ', 1)) = lower(g.group_name))) listed
      from public.group_trainings g where g.status = 'waiting')
    union all
    (select g.*, 1 o, null::jsonb, null::jsonb from public.group_trainings g where g.status <> 'waiting' order by g.decided_at desc limit 10)) q), '[]'::jsonb);
end $$;

-- p_edit: { group_name, group_name_ar, sessions: [ { include, time, city, city_ar, venue, venue_ar, note, note_ar } in the order of the request ] }
create or replace function public.admin_group_training_decide(p_id bigint, p_approve boolean, p_edit jsonb default '{}', p_replace boolean default false, p_note text default null) returns int language plpgsql security definer set search_path = '' as $$
declare
  g public.group_trainings; s jsonb; e jsonb; i int := 0; n int := 0; d text; nm text; nm_ar text; lab text; lab_ar text; dist text; dist_ar text; det text; det_ar text;
  note_en text; note_ar text;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  select * into g from public.group_trainings where id = p_id and status = 'waiting' for update;
  if not found then raise exception 'not_waiting'; end if;
  if not p_approve then
    update public.group_trainings set status = 'refused', decided_at = now(), decided_note = left(p_note, 300) where id = p_id;
    return 0;
  end if;
  nm := coalesce(nullif(btrim(replace(p_edit->>'group_name', ',', ' ')), ''), g.group_name);
  nm_ar := coalesce(nullif(btrim(replace(replace(p_edit->>'group_name_ar', '،', ' '), ',', ' ')), ''), g.group_name_ar, nm);
  if p_replace then
    update public.calendar_items c set active = false, source_note = concat_ws(' ', nullif(c.source_note,''), 'Replaced by request ' || g.ref || '.')
     where c.active and c.kind = 'training' and c.country = g.country and (c.link_url = g.social_url or lower(split_part(c.name, ', ', 1)) = lower(g.group_name));
  end if;
  for s in select x from jsonb_array_elements(g.sessions) with ordinality t(x, o) order by o loop
    e := coalesce(p_edit->'sessions'->i, '{}'); i := i + 1;
    continue when e->>'include' = 'false';
    lab := public.group_training_label(s->>'sport', s->>'type', 'en'); lab_ar := public.group_training_label(s->>'sport', s->>'type', 'ar');
    dist := case when s ? 'km' then trim_scale((s->>'km')::numeric) || case when s ? 'km_to' then ' to ' || trim_scale((s->>'km_to')::numeric) else '' end || ' km' else 'Distance changes' end;
    dist_ar := case when s ? 'km' then trim_scale((s->>'km')::numeric) || case when s ? 'km_to' then ' إلى ' || trim_scale((s->>'km_to')::numeric) else '' end || ' كم' else 'المسافة تتغير' end;
    note_en := nullif(btrim(coalesce(e->>'note', case when g.lang = 'en' then s->>'note' end)), '');
    note_ar := nullif(btrim(coalesce(e->>'note_ar', case when g.lang = 'ar' then s->>'note' end)), '');
    det := dist || case s->>'level' when 'beginner' then ', for beginners' when 'intermediate' then ', intermediate level' when 'advanced' then ', advanced level' else ', all levels' end
      || case when g.who = 'men' then ', men only' else '' end || coalesce('. ' || note_en, '');
    det_ar := translate(dist_ar || case s->>'level' when 'beginner' then '، للمبتدئين' when 'intermediate' then '، للمستوى المتوسط' when 'advanced' then '، للمستوى المتقدم' else '، لكل المستويات' end
      || case when g.who = 'men' then '، للرجال فقط' else '' end || coalesce('. ' || note_ar, ''), '0123456789', '٠١٢٣٤٥٦٧٨٩');
    det_ar := regexp_replace(det_ar, '([٠-٩])\.([٠-٩])', '\1٫\2', 'g');
    for d in select jsonb_array_elements_text(case when s->>'repeat' = 'weekly' then s->'days' else '["x"]'::jsonb end) loop
      n := n + 1;
      insert into public.calendar_items (item_key, kind, name, name_ar, sport, details, details_ar, country, city, city_ar, venue, venue_ar, weekday, day, start_time, map_url, link_url, link_type, women_only, free, group_since, source, source_note)
      values ('sub-' || g.id || '-' || n, 'training', nm || ', ' || lab, nm_ar || '، ' || lab_ar, s->>'sport', det, det_ar, g.country,
        coalesce(nullif(btrim(e->>'city'), ''), s->>'city'), nullif(btrim(coalesce(e->>'city_ar', '')), ''),
        coalesce(nullif(btrim(e->>'venue'), ''), s->>'venue'), nullif(btrim(coalesce(e->>'venue_ar', '')), ''),
        case when d <> 'x' then d::int end, case when d = 'x' then (s->>'day')::date end,
        coalesce(nullif(e->>'time',''), s->>'time')::time, s->>'map', g.social_url, case when g.social_type = 'instagram' then 'instagram' else 'join' end,
        g.who = 'women', (s->>'free')::boolean, g.since_year, 'manual', 'Sent by the group on the form, request ' || g.ref || ', approved on the Admin page.');
    end loop;
  end loop;
  if n = 0 then raise exception 'nothing_chosen'; end if;
  -- A card that says "ask the group" is not needed once the group has sessions of its own.
  update public.calendar_items c set active = false, source_note = concat_ws(' ', nullif(c.source_note,''), 'Replaced by sessions from request ' || g.ref || '.')
   where c.active and c.kind = 'group' and c.country = g.country and (c.link_url = g.social_url or lower(c.name) = lower(g.group_name));
  update public.group_trainings set status = 'approved', decided_at = now(), decided_note = left(p_note, 300) where id = p_id;
  return n;
end $$;

revoke all on function public.group_training_label(text,text,text), public.submit_group_training(jsonb), public.admin_group_trainings(), public.admin_group_training_decide(bigint,boolean,jsonb,boolean,text) from public, anon, authenticated;
grant execute on function public.submit_group_training(jsonb) to anon, authenticated;
grant execute on function public.admin_group_trainings(), public.admin_group_training_decide(bigint,boolean,jsonb,boolean,text) to authenticated;
