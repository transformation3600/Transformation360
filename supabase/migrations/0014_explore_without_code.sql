-- ============================================================================
-- TRANSFORMATION 360 — 0014 : créer son compte sans code, l'activer plus tard
--
-- Sans code, le profil naît avec le statut « pending ». Toutes les règles
-- existantes exigent status = 'active' (is_active_user, require_participant,
-- classement, rappels) : un compte non activé ne lit donc ni formation ni
-- livre et n'écrit rien, sans qu'aucune politique n'ait à changer.
-- Le code saisi plus tard (redeem_access_code) fait passer le compte à « active ».
-- ============================================================================

-- Un participant ACTIF est toujours rattaché à un code ; un compte non activé
-- n'en a pas encore.
alter table public.profiles drop constraint profiles_participant_has_code;
alter table public.profiles add constraint profiles_active_participant_has_code
  check (role <> 'participant' or status <> 'active' or access_code_id is not null);

-- ---------------------------------------------------------------------------
-- Compteur de places : compte aussi un code ajouté après l'inscription
-- ---------------------------------------------------------------------------
create or replace function private.sync_seats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('DELETE', 'UPDATE') and old.access_code_id is not null
     and (tg_op = 'DELETE' or old.access_code_id is distinct from new.access_code_id) then
    update public.access_codes set seats_used = greatest(seats_used - 1, 0) where id = old.access_code_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.access_code_id is not null
     and (tg_op = 'INSERT' or old.access_code_id is distinct from new.access_code_id) then
    update public.access_codes set seats_used = seats_used + 1 where id = new.access_code_id;
  end if;
  return null;
end;
$$;

drop trigger profiles_sync_seats on public.profiles;
create trigger profiles_sync_seats
after insert or delete or update of access_code_id on public.profiles
for each row execute function private.sync_seats();

-- ---------------------------------------------------------------------------
-- Inscription : le code devient facultatif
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
  v_has_code boolean := btrim(coalesce(p_code, '')) <> '';
begin
  if exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'ALREADY_REGISTERED';
  end if;

  if v_has_code then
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
  end if;

  insert into public.profiles (
    id, email, first_name, last_name, whatsapp, country, city, institution, access_code_id, email_verified, status
  ) values (
    p_user_id,
    lower(btrim(p_email)),
    btrim(p_first_name),
    btrim(p_last_name),
    btrim(p_whatsapp),
    coalesce(nullif(btrim(p_country), ''), 'Cameroun'),
    nullif(btrim(coalesce(p_city, '')), ''),
    nullif(btrim(coalesce(p_institution, '')), ''),
    case when v_has_code then v_code.id end,
    p_email_verified,
    case when v_has_code then 'active'::public.account_status else 'pending'::public.account_status end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Activation d'un compte déjà créé : le code prend une place et ouvre les droits.
-- Même verrou FOR UPDATE qu'à l'inscription : jamais plus de comptes que de places.
-- ---------------------------------------------------------------------------
create or replace function public.redeem_access_code(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code public.access_codes%rowtype;
begin
  if v_uid is null then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  -- Seul un participant non activé passe : un compte suspendu ne se réactive pas seul.
  perform 1 from public.profiles
  where id = v_uid and role = 'participant' and status = 'pending'
  for update;
  if not found then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select * into v_code
  from public.access_codes
  where code = upper(btrim(coalesce(p_code, '')))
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

  update public.profiles
  set access_code_id = v_code.id, status = 'active'
  where id = v_uid;
end;
$$;

revoke all on function public.redeem_access_code(text) from public, anon;
grant execute on function public.redeem_access_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Suspendre / réactiver : un compte sans code ne devient jamais « actif » par
-- ce chemin, il retrouve son état « non activé ».
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_status(p_user uuid, p_status public.account_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_target public.user_role;
  v_code uuid;
  v_status public.account_status := p_status;
begin
  if not private.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_user = v_uid then
    raise exception 'SELF_ACTION';
  end if;
  if p_status not in ('active', 'suspended') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select role, access_code_id into v_target, v_code from public.profiles where id = p_user;
  if v_target is null then
    raise exception 'USER_NOT_FOUND';
  end if;
  if v_target <> 'participant' and not private.is_super_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if v_target = 'super_admin' then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_status = 'active' and v_target = 'participant' and v_code is null then
    v_status := 'pending';
  end if;

  update public.profiles set status = v_status where id = p_user;

  insert into public.audit_logs (actor_id, action, target, meta)
  values (v_uid, 'account.' || p_status::text, p_user::text, '{}'::jsonb);
end;
$$;
