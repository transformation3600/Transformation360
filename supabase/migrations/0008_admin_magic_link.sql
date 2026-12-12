-- ============================================================================
-- TRANSFORMATION 360 — 0008 : accès administrateur par lien magique
-- L'autorisation est liée à la session Supabase, limitée à 12 heures et
-- vérifiée également par les politiques RLS et les fonctions d'administration.
-- ============================================================================

create table public.admin_magic_sessions (
  session_id text primary key check (char_length(session_id) between 1 and 200),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index admin_magic_sessions_user_idx on public.admin_magic_sessions (user_id);

alter table public.admin_magic_sessions enable row level security;
revoke all on public.admin_magic_sessions from public, anon, authenticated;
grant all on public.admin_magic_sessions to service_role;

create or replace function public.grant_admin_magic_session(p_user_id uuid, p_session_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_user_id is null or p_session_id is null or char_length(p_session_id) not between 1 and 200 then
    return false;
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_user_id and role in ('admin', 'super_admin') and status = 'active'
  ) then
    return false;
  end if;

  insert into public.admin_magic_sessions (session_id, user_id, expires_at)
  values (p_session_id, p_user_id, now() + interval '12 hours')
  on conflict (session_id) do update
    set created_at = now(),
        expires_at = excluded.expires_at
    where public.admin_magic_sessions.user_id = excluded.user_id;

  get diagnostics v_count = row_count;
  if v_count = 0 then
    return false;
  end if;

  insert into public.audit_logs (actor_id, action, target, meta)
  values (p_user_id, 'security.admin_magic_link_used', p_user_id::text, '{}'::jsonb);

  return true;
end;
$$;

revoke all on function public.grant_admin_magic_session(uuid, text) from public, anon, authenticated;
grant execute on function public.grant_admin_magic_session(uuid, text) to service_role;

-- RLS reste un point de contrôle même si un compte admin tente une connexion
-- directe par mot de passe à Supabase, hors du parcours magic link de l'app.
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.admin_magic_sessions s on s.user_id = p.id
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role in ('admin', 'super_admin')
      and s.session_id = (select auth.jwt() ->> 'session_id')
      and s.expires_at > now()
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
    select 1
    from public.profiles p
    join public.admin_magic_sessions s on s.user_id = p.id
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role = 'super_admin'
      and s.session_id = (select auth.jwt() ->> 'session_id')
      and s.expires_at > now()
  );
$$;

create or replace function private.revoke_admin_magic_sessions_on_profile_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.email is distinct from new.email
      or old.role is distinct from new.role
      or old.status is distinct from new.status)
     and (old.role in ('admin', 'super_admin') or new.role in ('admin', 'super_admin')) then
    delete from public.admin_magic_sessions where user_id = old.id;
  end if;
  return new;
end;
$$;

revoke all on function private.revoke_admin_magic_sessions_on_profile_change() from public, anon, authenticated;

create trigger profiles_revoke_admin_magic_sessions_on_profile_change
  after update of email, role, status on public.profiles
  for each row
  execute function private.revoke_admin_magic_sessions_on_profile_change();
