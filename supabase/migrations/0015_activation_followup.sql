-- ============================================================================
-- TRANSFORMATION 360 — 0015 : suivi des comptes non activés
--   • activation par l'équipe (code perdu) ;
--   • une relance automatique par mail, une seule fois ;
--   • demande de code envoyée à l'équipe par le participant.
-- Les deux colonnes ne sont écrites que par le serveur (rôle service) : les
-- droits de mise à jour du client restent limités aux colonnes listées en 0003.
-- ============================================================================
alter table public.profiles
  add column activation_reminded_at timestamptz,
  add column code_requested_at timestamptz;

create index profiles_pending_idx on public.profiles (created_at) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Activation par l'équipe : rattache le compte à une session et lui ouvre les
-- droits. Même verrou que partout : jamais plus de comptes que de places.
-- Un code désactivé reste utilisable ici, c'est l'équipe qui décide.
-- ---------------------------------------------------------------------------
create or replace function public.admin_activate_account(p_user uuid, p_code_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code public.access_codes%rowtype;
begin
  if not private.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  perform 1 from public.profiles
  where id = p_user and role = 'participant' and status = 'pending'
  for update;
  if not found then
    raise exception 'NOT_PENDING';
  end if;

  select * into v_code from public.access_codes where id = p_code_id for update;
  if not found then
    raise exception 'CODE_NOT_FOUND';
  end if;
  if v_code.seats_used >= v_code.seats then
    raise exception 'CODE_FULL';
  end if;

  update public.profiles
  set access_code_id = v_code.id, status = 'active', code_requested_at = null
  where id = p_user;

  insert into public.audit_logs (actor_id, action, target, meta)
  values (v_uid, 'account.activate', p_user::text, jsonb_build_object('code', v_code.code));
end;
$$;

revoke all on function public.admin_activate_account(uuid, uuid) from public, anon;
grant execute on function public.admin_activate_account(uuid, uuid) to authenticated;

-- Une fois le compte activé par son code, la demande n'a plus lieu d'être.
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
  set access_code_id = v_code.id, status = 'active', code_requested_at = null
  where id = v_uid;
end;
$$;
