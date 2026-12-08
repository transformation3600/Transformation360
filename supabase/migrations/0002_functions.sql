-- ============================================================================
-- TRANSFORMATION 360 — 0002 : logique métier côté base
-- Toutes les fonctions SECURITY DEFINER fixent search_path = '' et qualifient
-- chaque objet, pour empêcher tout détournement par un schéma tiers.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Temps : la plateforme vit à l'heure de Douala / Yaoundé
-- ---------------------------------------------------------------------------
create or replace function private.today_wat()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Africa/Douala')::date;
$$;

-- ---------------------------------------------------------------------------
-- Identité de l'appelant
-- ---------------------------------------------------------------------------
create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.status = 'active'
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role in ('admin', 'super_admin')
  );
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role = 'super_admin'
  );
$$;

create or replace function private.require_participant()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1 from public.profiles p
    where p.id = v_uid and p.status = 'active' and p.role = 'participant'
  ) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Calendrier du challenge 2027
--   quotidien : 365 échéances ; hebdomadaire : 52 (la 52e va du 24 au 31
--   décembre) ; mensuel : 12.
-- ---------------------------------------------------------------------------
create or replace function private.period_count(p_frequency public.challenge_frequency)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_frequency when 'daily' then 365 when 'weekly' then 52 else 12 end;
$$;

create or replace function private.period_start(p_frequency public.challenge_frequency, p_index int)
returns date
language sql
immutable
set search_path = ''
as $$
  select case p_frequency
    when 'daily' then date '2027-01-01' + (p_index - 1)
    when 'weekly' then date '2027-01-01' + (p_index - 1) * 7
    else make_date(2027, p_index, 1)
  end;
$$;

create or replace function private.period_end(p_frequency public.challenge_frequency, p_index int)
returns date
language sql
immutable
set search_path = ''
as $$
  select case p_frequency
    when 'daily' then date '2027-01-01' + (p_index - 1)
    when 'weekly' then case when p_index >= 52 then date '2027-12-31' else date '2027-01-01' + p_index * 7 - 1 end
    else (make_date(2027, p_index, 1) + interval '1 month' - interval '1 day')::date
  end;
$$;

-- ---------------------------------------------------------------------------
-- Compteur de places : tenu par déclencheur, jamais par le client
-- ---------------------------------------------------------------------------
create or replace function private.sync_seats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.access_code_id is not null then
    update public.access_codes set seats_used = seats_used + 1 where id = new.access_code_id;
  elsif tg_op = 'DELETE' and old.access_code_id is not null then
    update public.access_codes set seats_used = greatest(seats_used - 1, 0) where id = old.access_code_id;
  end if;
  return null;
end;
$$;

create trigger profiles_sync_seats
after insert or delete on public.profiles
for each row execute function private.sync_seats();

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
for each row execute function private.touch_updated_at();
create trigger weekly_plans_touch before update on public.weekly_plans
for each row execute function private.touch_updated_at();
create trigger monthly_plans_touch before update on public.monthly_plans
for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Inscription : validation du code + création du profil dans une transaction.
-- Le verrou FOR UPDATE garantit qu'on ne dépasse jamais le nombre de places,
-- même si deux personnes s'inscrivent à la même seconde.
-- ---------------------------------------------------------------------------
create or replace function private.do_register(
  p_user_id uuid,
  p_email text,
  p_code text,
  p_first_name text,
  p_last_name text,
  p_whatsapp text,
  p_country text,
  p_city text,
  p_institution text,
  p_email_verified boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code public.access_codes%rowtype;
begin
  if exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'ALREADY_REGISTERED';
  end if;

  select * into v_code
  from public.access_codes
  where code = upper(btrim(p_code))
  for update;

  if not found then
    raise exception 'CODE_NOT_FOUND';
  end if;
  if not v_code.is_active then
    raise exception 'CODE_INACTIVE';
  end if;
  if v_code.seats_used >= v_code.seats then
    raise exception 'CODE_FULL';
  end if;

  insert into public.profiles (
    id, email, first_name, last_name, whatsapp, country, city, institution, access_code_id, email_verified
  ) values (
    p_user_id,
    lower(btrim(p_email)),
    btrim(p_first_name),
    btrim(p_last_name),
    btrim(p_whatsapp),
    coalesce(nullif(btrim(p_country), ''), 'Cameroun'),
    nullif(btrim(coalesce(p_city, '')), ''),
    nullif(btrim(coalesce(p_institution, '')), ''),
    v_code.id,
    p_email_verified
  );
end;
$$;

-- Inscription par e-mail : appelée par le serveur (rôle service) juste après
-- la création du compte d'authentification.
create or replace function public.register_participant(
  p_user_id uuid,
  p_email text,
  p_code text,
  p_first_name text,
  p_last_name text,
  p_whatsapp text,
  p_country text,
  p_city text,
  p_institution text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.do_register(p_user_id, p_email, p_code, p_first_name, p_last_name,
                              p_whatsapp, p_country, p_city, p_institution, false);
end;
$$;

-- Activation après une connexion Google : l'identité et l'e-mail viennent du
-- jeton vérifié, jamais du formulaire.
create or replace function public.activate_account(
  p_code text,
  p_first_name text,
  p_last_name text,
  p_whatsapp text,
  p_country text,
  p_city text,
  p_institution text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select u.email into v_email from auth.users u
  where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'EMAIL_NOT_VERIFIED';
  end if;
  perform private.do_register(v_uid, v_email, p_code, p_first_name, p_last_name,
                              p_whatsapp, p_country, p_city, p_institution, true);
end;
$$;

-- Vérification préalable d'un code (rôle service) : évite de créer un compte
-- d'authentification pour rien quand le code est mauvais.
create or replace function public.check_access_code(p_code text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case
       when not c.is_active then 'CODE_INACTIVE'
       when c.seats_used >= c.seats then 'CODE_FULL'
       else 'OK'
     end
     from public.access_codes c
     where c.code = upper(btrim(p_code))),
    'CODE_NOT_FOUND');
$$;

-- Recherche d'un compte d'authentification par e-mail (rôle service).
create or replace function public.find_auth_user(p_email text)
returns table (id uuid, confirmed boolean, has_profile boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id,
         u.email_confirmed_at is not null,
         exists (select 1 from public.profiles p where p.id = u.id)
  from auth.users u
  where lower(u.email) = lower(btrim(p_email))
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Limitation de débit générique (rôle service)
-- ---------------------------------------------------------------------------
create or replace function public.check_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits int;
begin
  insert into private.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;

  -- Ménage opportuniste des fenêtres expirées depuis longtemps.
  if random() < 0.02 then
    delete from private.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_hits <= p_max;
end;
$$;

-- ---------------------------------------------------------------------------
-- Présence
-- ---------------------------------------------------------------------------
create or replace function public.touch_last_seen()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles
  set last_seen_at = now()
  where id = (select auth.uid())
    and status = 'active'
    and (last_seen_at is null or last_seen_at < now() - interval '10 minutes');
$$;

-- ---------------------------------------------------------------------------
-- Fiche journalière : enregistrement atomique
--   payload = { objectives: [{ title, achievement, actions: [{ label, done }] }],
--               lesson, mood, mood_note }
-- ---------------------------------------------------------------------------
create or replace function public.save_daily_sheet(p_date date, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_participant();
  v_today date := private.today_wat();
  v_objectives jsonb := coalesce(p_payload -> 'objectives', '[]'::jsonb);
  v_count int;
  v_sheet_id uuid;
  v_obj jsonb;
  v_act jsonb;
  v_obj_id uuid;
  v_pos int := 0;
  v_apos int;
  v_complete boolean := true;
  v_ach int;
begin
  if p_date is null or p_date < v_today - 7 or p_date > v_today + 1 then
    raise exception 'SHEET_LOCKED';
  end if;
  if jsonb_typeof(v_objectives) <> 'array' then
    raise exception 'INVALID_PAYLOAD';
  end if;
  v_count := jsonb_array_length(v_objectives);
  if v_count < 1 or v_count > 5 then
    raise exception 'OBJECTIVES_COUNT';
  end if;

  insert into public.daily_sheets as s (user_id, sheet_date, lesson, mood, mood_note)
  values (
    v_uid, p_date,
    nullif(btrim(coalesce(p_payload ->> 'lesson', '')), ''),
    nullif(p_payload ->> 'mood', ''),
    nullif(btrim(coalesce(p_payload ->> 'mood_note', '')), '')
  )
  on conflict (user_id, sheet_date) do update
    set lesson = excluded.lesson,
        mood = excluded.mood,
        mood_note = excluded.mood_note,
        updated_at = now()
  returning s.id into v_sheet_id;

  delete from public.daily_objectives where sheet_id = v_sheet_id;

  for v_obj in select * from jsonb_array_elements(v_objectives) loop
    v_pos := v_pos + 1;
    v_ach := nullif(v_obj ->> 'achievement', '')::int;
    if v_ach is null then
      v_complete := false;
    end if;

    insert into public.daily_objectives (sheet_id, user_id, position, title, achievement)
    values (v_sheet_id, v_uid, v_pos, btrim(v_obj ->> 'title'), v_ach)
    returning id into v_obj_id;

    v_apos := 0;
    if jsonb_typeof(v_obj -> 'actions') = 'array' then
      for v_act in select * from jsonb_array_elements(v_obj -> 'actions') loop
        v_apos := v_apos + 1;
        insert into public.objective_actions (objective_id, user_id, position, label, done)
        values (v_obj_id, v_uid, v_apos, btrim(v_act ->> 'label'),
                coalesce((v_act ->> 'done')::boolean, false));
      end loop;
    end if;
  end loop;

  update public.daily_sheets set is_complete = v_complete where id = v_sheet_id;
  return v_sheet_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Challenge : choix et changement de niveau (une fois par mois)
-- ---------------------------------------------------------------------------
create or replace function public.choose_challenge_level(
  p_frequency public.challenge_frequency,
  p_base_amount int
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_participant();
  v_today date := private.today_wat();
  v_has_level boolean;
  v_started boolean := v_today >= date '2027-01-01';
begin
  if not public.t360_level_ok(p_frequency, p_base_amount) then
    raise exception 'LEVEL_INVALID';
  end if;
  if v_today > date '2027-12-31' then
    raise exception 'CHALLENGE_OVER';
  end if;

  -- Sérialise les changements d'un même participant.
  perform 1 from public.profiles where id = v_uid for update;

  select exists (select 1 from public.challenge_enrollments where user_id = v_uid)
  into v_has_level;

  if v_has_level and not v_started then
    -- Avant le 1er janvier 2027, rien n'est encore engagé : on remplace le choix.
    delete from public.challenge_enrollments where user_id = v_uid;
    v_has_level := false;
  end if;

  if v_has_level and exists (
    select 1 from public.challenge_enrollments e
    where e.user_id = v_uid
      and not e.is_initial
      and date_trunc('month', e.effective_from) = date_trunc('month', v_today)
  ) then
    raise exception 'LEVEL_CHANGE_LIMIT';
  end if;

  insert into public.challenge_enrollments (user_id, frequency, base_amount, effective_from, is_initial)
  values (v_uid, p_frequency, p_base_amount, greatest(v_today, date '2027-01-01'), not v_has_level);
end;
$$;

-- ---------------------------------------------------------------------------
-- Challenge : marquer une échéance (OUI / Libre / NON)
-- Le montant prévu est toujours recalculé ici, jamais reçu du client.
-- ---------------------------------------------------------------------------
create or replace function public.mark_savings(
  p_frequency public.challenge_frequency,
  p_index int,
  p_answer public.savings_answer,
  p_amount int default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_participant();
  v_today date := private.today_wat();
  v_count int := private.period_count(p_frequency);
  v_end date;
  v_base int;
  v_expected int;
  v_amount int;
  v_limit date;
begin
  if p_index is null or p_index < 1 or p_index > v_count then
    raise exception 'PERIOD_INVALID';
  end if;
  v_end := private.period_end(p_frequency, p_index);

  if private.period_start(p_frequency, p_index) > v_today then
    raise exception 'PERIOD_NOT_STARTED';
  end if;

  -- Correction possible tant que l'échéance suivante n'est pas passée.
  v_limit := case
    when p_index < v_count then private.period_end(p_frequency, p_index + 1)
    else v_end + 7
  end;
  if v_today > v_limit then
    raise exception 'PERIOD_LOCKED';
  end if;

  -- Niveau en vigueur pour cette échéance.
  select e.base_amount into v_base
  from (
    select en.frequency, en.base_amount, en.effective_from,
           lead(en.effective_from) over (order by en.effective_from, en.created_at) as next_from
    from public.challenge_enrollments en
    where en.user_id = v_uid
  ) e
  where e.frequency = p_frequency
    and v_end >= e.effective_from
    and (e.next_from is null or v_end < e.next_from)
  order by e.effective_from desc
  limit 1;

  if v_base is null then
    raise exception 'NO_LEVEL_FOR_PERIOD';
  end if;

  v_expected := v_base * p_index;
  v_amount := case p_answer
    when 'yes' then v_expected
    when 'no' then 0
    else p_amount
  end;
  if p_answer = 'free' and (v_amount is null or v_amount <= 0 or v_amount > 100000000) then
    raise exception 'AMOUNT_INVALID';
  end if;

  insert into public.savings_entries as s
    (user_id, frequency, period_index, answer, amount, expected_amount, base_amount)
  values (v_uid, p_frequency, p_index, p_answer, v_amount, v_expected, v_base)
  on conflict (user_id, frequency, period_index) do update
    set answer = excluded.answer,
        amount = excluded.amount,
        expected_amount = excluded.expected_amount,
        base_amount = excluded.base_amount,
        marked_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- Indicateurs de régularité (base du classement et du suivi)
--   fiches  : fiches remplies / jours écoulés depuis l'inscription
--   épargne : échéances OUI ou Libre / échéances dues
--   score   : moyenne des deux (fiches seules tant que le challenge n'a pas commencé)
-- ---------------------------------------------------------------------------
create or replace function private.participant_stats(p_only uuid default null)
returns table (
  user_id uuid,
  sheets_filled int,
  sheets_days int,
  sheets_pct int,
  savings_ok int,
  savings_due int,
  savings_pct int,
  savings_total bigint,
  score int
)
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select private.today_wat() as today
  ),
  people as (
    select p.id,
           (p.created_at at time zone 'Africa/Douala')::date as joined
    from public.profiles p
    where p.role = 'participant'
      and (p_only is null or p.id = p_only)
  ),
  sheets as (
    select pe.id,
           greatest(1, (select today from params) - pe.joined + 1) as days,
           (select count(*) from public.daily_sheets s
             where s.user_id = pe.id and s.is_complete
               and s.sheet_date between pe.joined and (select today from params)) as filled
    from people pe
  ),
  enr as (
    select e.user_id, e.frequency, e.effective_from,
           lead(e.effective_from) over (partition by e.user_id order by e.effective_from, e.created_at) as next_from
    from public.challenge_enrollments e
    where e.user_id in (select id from people)
  ),
  due as (
    select enr.user_id, enr.frequency, g.i as period_index,
           private.period_end(enr.frequency, g.i) as p_end
    from enr
    cross join lateral generate_series(1, private.period_count(enr.frequency)) as g(i)
    where private.period_end(enr.frequency, g.i) >= enr.effective_from
      and (enr.next_from is null or private.period_end(enr.frequency, g.i) < enr.next_from)
      and private.period_start(enr.frequency, g.i) <= (select today from params)
  ),
  sav as (
    select d.user_id,
           count(*) filter (where d.p_end < (select today from params) or s.user_id is not null) as due_count,
           count(*) filter (where s.answer in ('yes', 'free')) as ok_count
    from due d
    left join public.savings_entries s
      on s.user_id = d.user_id and s.frequency = d.frequency and s.period_index = d.period_index
    group by d.user_id
  ),
  totals as (
    select s.user_id, sum(s.amount)::bigint as total
    from public.savings_entries s
    where s.user_id in (select id from people)
    group by s.user_id
  ),
  merged as (
    select sh.id as user_id,
           sh.filled::int as sheets_filled,
           sh.days::int as sheets_days,
           least(100, round(100.0 * sh.filled / sh.days))::int as sheets_pct,
           coalesce(sav.ok_count, 0)::int as savings_ok,
           coalesce(sav.due_count, 0)::int as savings_due,
           case when coalesce(sav.due_count, 0) = 0 then 0
                else round(100.0 * sav.ok_count / sav.due_count)::int end as savings_pct,
           coalesce(totals.total, 0) as savings_total
    from sheets sh
    left join sav on sav.user_id = sh.id
    left join totals on totals.user_id = sh.id
  )
  select m.user_id, m.sheets_filled, m.sheets_days, m.sheets_pct,
         m.savings_ok, m.savings_due, m.savings_pct, m.savings_total,
         case when (select today from params) < date '2027-01-01' then m.sheets_pct
              else round((m.sheets_pct + m.savings_pct) / 2.0)::int end as score
  from merged m;
$$;

create or replace function public.my_stats()
returns table (
  sheets_filled int, sheets_days int, sheets_pct int,
  savings_ok int, savings_due int, savings_pct int,
  savings_total bigint, score int
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.sheets_filled, s.sheets_days, s.sheets_pct,
         s.savings_ok, s.savings_due, s.savings_pct, s.savings_total, s.score
  from private.participant_stats((select private.require_participant())) s;
$$;

-- Classement : nom complet si le participant l'accepte, initiales sinon.
-- L'équipe d'administration voit toujours les noms complets.
create or replace function public.leaderboard()
returns table (
  rank int,
  display_name text,
  sheets_pct int,
  savings_pct int,
  score int,
  is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := private.is_admin();
begin
  if not private.is_active_user() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  return query
  select (rank() over (order by s.score desc, s.sheets_pct desc))::int,
         case
           when v_admin or p.leaderboard_public or p.id = v_uid
             then p.first_name || ' ' || p.last_name
           else upper(left(p.first_name, 1)) || '. ' || upper(left(p.last_name, 1)) || '.'
         end,
         s.sheets_pct, s.savings_pct, s.score,
         p.id = v_uid
  from private.participant_stats() s
  join public.profiles p on p.id = s.user_id
  where p.status = 'active'
  order by s.score desc, s.sheets_pct desc, p.created_at asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Administration : suivi (indicateurs uniquement — jamais les leçons, les
-- ressentis ni le détail du reporting financier)
-- ---------------------------------------------------------------------------
create or replace function public.admin_participants()
returns table (
  id uuid,
  first_name text,
  last_name text,
  email text,
  whatsapp text,
  country text,
  city text,
  institution text,
  status public.account_status,
  created_at timestamptz,
  last_seen_at timestamptz,
  code text,
  session_name text,
  level_frequency public.challenge_frequency,
  level_base int,
  sheets_pct int,
  savings_pct int,
  savings_total bigint,
  score int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  return query
  select p.id, p.first_name, p.last_name, p.email, p.whatsapp, p.country, p.city,
         p.institution, p.status, p.created_at, p.last_seen_at,
         c.code, c.session_name,
         lvl.frequency, lvl.base_amount,
         s.sheets_pct, s.savings_pct, s.savings_total, s.score
  from public.profiles p
  join private.participant_stats() s on s.user_id = p.id
  left join public.access_codes c on c.id = p.access_code_id
  left join lateral (
    select e.frequency, e.base_amount
    from public.challenge_enrollments e
    where e.user_id = p.id
    order by e.effective_from desc, e.created_at desc
    limit 1
  ) lvl on true
  where p.role = 'participant'
  order by p.created_at desc;
end;
$$;

-- Évolution d'un participant sur les 8 dernières semaines glissantes.
create or replace function public.admin_participant_timeline(p_user uuid)
returns table (
  week_start date,
  sheets_filled int,
  avg_level int,
  saved bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.today_wat();
begin
  if not private.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  return query
  select b.start_day,
         (select count(*)::int from public.daily_sheets s
           where s.user_id = p_user and s.is_complete
             and s.sheet_date between b.start_day and b.start_day + 6),
         (select round(avg(o.achievement))::int
            from public.daily_objectives o
            join public.daily_sheets s on s.id = o.sheet_id
           where s.user_id = p_user and o.achievement is not null
             and s.sheet_date between b.start_day and b.start_day + 6),
         (select coalesce(sum(e.amount), 0)::bigint from public.savings_entries e
           where e.user_id = p_user
             and (e.marked_at at time zone 'Africa/Douala')::date between b.start_day and b.start_day + 6)
  from (
    select (v_today - 6 - (g.n * 7)) as start_day
    from generate_series(0, 7) as g(n)
  ) b
  order by b.start_day;
end;
$$;

-- Suspendre / réactiver un compte. Un administrateur ne touche qu'aux
-- participants ; seul le super-administrateur peut agir sur l'équipe.
create or replace function public.admin_set_status(p_user uuid, p_status public.account_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_target public.user_role;
begin
  if not private.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_user = v_uid then
    raise exception 'SELF_ACTION';
  end if;
  select role into v_target from public.profiles where id = p_user;
  if v_target is null then
    raise exception 'USER_NOT_FOUND';
  end if;
  if v_target <> 'participant' and not private.is_super_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if v_target = 'super_admin' then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  update public.profiles set status = p_status where id = p_user;

  insert into public.audit_logs (actor_id, action, target, meta)
  values (v_uid, 'account.' || p_status::text, p_user::text, '{}'::jsonb);
end;
$$;

-- Écriture dans le journal d'audit depuis le serveur (rôle service).
create or replace function public.write_audit(p_actor uuid, p_action text, p_target text, p_meta jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, action, target, meta)
  values (p_actor, p_action, p_target, coalesce(p_meta, '{}'::jsonb));
$$;
