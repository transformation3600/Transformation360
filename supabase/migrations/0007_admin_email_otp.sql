-- ============================================================================
-- TRANSFORMATION 360 — 0007 : second factor e-mail pour les administrateurs
-- Les codes et les validations de session sont exclusivement accessibles au
-- serveur avec service_role. Un code ne peut valider qu'une seule session.
-- ============================================================================

create table public.admin_email_otp_challenges (
  session_id text primary key check (char_length(session_id) between 1 and 200),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index admin_email_otp_user_idx on public.admin_email_otp_challenges (user_id);

create table public.admin_mfa_sessions (
  session_id text primary key check (char_length(session_id) between 1 and 200),
  user_id uuid not null references auth.users (id) on delete cascade,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index admin_mfa_sessions_user_idx on public.admin_mfa_sessions (user_id);

alter table public.admin_email_otp_challenges enable row level security;
alter table public.admin_mfa_sessions enable row level security;
revoke all on public.admin_email_otp_challenges, public.admin_mfa_sessions from public, anon, authenticated;
grant all on public.admin_email_otp_challenges, public.admin_mfa_sessions to service_role;

create or replace function public.consume_admin_email_otp(
  p_user_id uuid,
  p_session_id text,
  p_code_hash text,
  p_grant_expires_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id text;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_user_id and role in ('admin', 'super_admin') and status = 'active'
  ) then
    return false;
  end if;

  delete from public.admin_email_otp_challenges
   where user_id = p_user_id
     and session_id = p_session_id
     and code_hash = p_code_hash
     and expires_at > now()
   returning session_id into v_session_id;

  if v_session_id is null then
    return false;
  end if;

  insert into public.admin_mfa_sessions (session_id, user_id, expires_at)
  values (p_session_id, p_user_id, p_grant_expires_at)
  on conflict (session_id) do update
    set user_id = excluded.user_id,
        verified_at = now(),
        expires_at = excluded.expires_at;

  insert into public.audit_logs (actor_id, action, target, meta)
  values (p_user_id, 'security.admin_mfa_verified', p_user_id::text, '{}'::jsonb);

  return true;
end;
$$;

revoke all on function public.consume_admin_email_otp(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.consume_admin_email_otp(uuid, text, text, timestamptz) to service_role;

create or replace function public.complete_admin_email_recovery(
  p_actor uuid,
  p_target uuid,
  p_old_email text,
  p_new_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
  v_status public.account_status;
  v_current_email text;
begin
  if p_actor is null or p_target is null or p_actor = p_target then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_actor and role = 'super_admin' and status = 'active'
  ) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select role, status, email into v_role, v_status, v_current_email
  from public.profiles where id = p_target for update;

  if not found or v_role not in ('admin', 'super_admin') or v_current_email <> p_old_email then
    raise exception 'STAFF_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_new_email is null or p_new_email <> lower(btrim(p_new_email)) or char_length(p_new_email) > 254
     or p_new_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'EMAIL_INVALID' using errcode = '22023';
  end if;

  update public.profiles set email = p_new_email where id = p_target;
  delete from public.admin_email_otp_challenges where user_id = p_target;
  delete from public.admin_mfa_sessions where user_id = p_target;

  insert into public.audit_logs (actor_id, action, target, meta)
  values (
    p_actor,
    'security.admin_email_recovery',
    p_target::text,
    jsonb_build_object('old_email', v_current_email, 'new_email', p_new_email, 'target_status', v_status)
  );
end;
$$;

revoke all on function public.complete_admin_email_recovery(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.complete_admin_email_recovery(uuid, uuid, text, text) to service_role;
