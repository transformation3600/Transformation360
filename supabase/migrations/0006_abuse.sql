-- ============================================================================
-- TRANSFORMATION 360 — 0006 : protocole de bannissement des adresses IP
-- Chaque comportement abusif (champ piège rempli, jeton anti-robot refusé,
-- limite de débit dépassée) vaut des points. À 10 points en une heure,
-- l'adresse est bannie côté serveur : 1 heure, puis 24 heures en cas de
-- récidive dans les 30 jours, puis 7 jours.
-- On ne stocke jamais l'adresse IP elle-même, seulement son empreinte.
-- Toutes les fonctions sont réservées au rôle service (le serveur de la
-- plateforme) : ni les visiteurs ni les participants ne peuvent les appeler.
-- ============================================================================

create table private.abuse_strikes (
  ip_hash text primary key,
  window_start timestamptz not null default now(),
  points integer not null default 0,
  last_reason text
);

create table private.ip_bans (
  ip_hash text primary key,
  reason text not null,
  offences integer not null default 1,
  banned_at timestamptz not null default now(),
  banned_until timestamptz not null
);

create index ip_bans_until_idx on private.ip_bans (banned_until);

create or replace function public.is_ip_banned(p_ip_hash text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.ip_bans b where b.ip_hash = p_ip_hash and b.banned_until > now());
$$;

-- Ajoute des points à une adresse. Renvoie true si elle est (ou devient) bannie.
create or replace function public.record_abuse(p_ip_hash text, p_reason text, p_points int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_points int;
  v_offences int;
begin
  if p_ip_hash is null or char_length(p_ip_hash) < 16 or p_points < 1 or p_points > 10 then
    return false;
  end if;
  if (select public.is_ip_banned(p_ip_hash)) then
    return true;
  end if;

  insert into private.abuse_strikes as s (ip_hash, window_start, points, last_reason)
  values (p_ip_hash, now(), p_points, left(p_reason, 80))
  on conflict (ip_hash) do update
    set points = case when s.window_start < now() - interval '1 hour' then p_points else s.points + p_points end,
        window_start = case when s.window_start < now() - interval '1 hour' then now() else s.window_start end,
        last_reason = left(p_reason, 80)
  returning points into v_points;

  if v_points < 10 then
    return false;
  end if;

  insert into private.ip_bans as b (ip_hash, reason, offences, banned_at, banned_until)
  values (p_ip_hash, left(p_reason, 80), 1, now(), now() + interval '1 hour')
  on conflict (ip_hash) do update
    set offences = case when b.banned_at > now() - interval '30 days' then b.offences + 1 else 1 end,
        reason = left(p_reason, 80),
        banned_at = now()
  returning offences into v_offences;

  update private.ip_bans
     set banned_until = now() + case when v_offences <= 1 then interval '1 hour' when v_offences = 2 then interval '24 hours' else interval '7 days' end
   where ip_hash = p_ip_hash;

  delete from private.abuse_strikes where ip_hash = p_ip_hash;
  -- Ménage opportuniste.
  if random() < 0.05 then
    delete from private.abuse_strikes where window_start < now() - interval '1 day';
    delete from private.ip_bans where banned_until < now() - interval '30 days';
  end if;
  return true;
end;
$$;

create or replace function public.list_ip_bans()
returns table (ip_hash text, reason text, offences integer, banned_at timestamptz, banned_until timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.ip_hash, b.reason, b.offences, b.banned_at, b.banned_until
  from private.ip_bans b
  order by b.banned_at desc
  limit 200;
$$;

create or replace function public.lift_ip_ban(p_ip_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.ip_bans set banned_until = now() where ip_hash = p_ip_hash and banned_until > now();
$$;

revoke all on private.abuse_strikes, private.ip_bans from public, anon, authenticated;
grant all on private.abuse_strikes, private.ip_bans to service_role;

revoke all on function public.is_ip_banned(text) from public, anon, authenticated;
revoke all on function public.record_abuse(text, text, int) from public, anon, authenticated;
revoke all on function public.list_ip_bans() from public, anon, authenticated;
revoke all on function public.lift_ip_ban(text) from public, anon, authenticated;
grant execute on function public.is_ip_banned(text) to service_role;
grant execute on function public.record_abuse(text, text, int) to service_role;
grant execute on function public.list_ip_bans() to service_role;
grant execute on function public.lift_ip_ban(text) to service_role;
