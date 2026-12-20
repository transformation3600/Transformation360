-- ============================================================================
-- TRANSFORMATION 360 — 0016 : classement anonyme pour un compte non activé
-- Les rangs et les scores, jamais un nom ni une initiale. Le classement
-- complet (public.leaderboard) reste réservé aux comptes activés.
-- ============================================================================
create or replace function public.leaderboard_preview()
returns table (
  rank int,
  sheets_pct int,
  savings_pct int,
  score int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Un compte inscrit, activé ou non ; jamais un compte suspendu ni un inconnu.
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.status in ('active', 'pending')
  ) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  return query
  select (rank() over (order by s.score desc, s.sheets_pct desc))::int,
         s.sheets_pct, s.savings_pct, s.score
  from private.participant_stats() s
  join public.profiles p on p.id = s.user_id
  where p.status = 'active'
  order by s.score desc, s.sheets_pct desc, p.created_at asc;
end;
$$;

revoke all on function public.leaderboard_preview() from public, anon;
grant execute on function public.leaderboard_preview() to authenticated;
