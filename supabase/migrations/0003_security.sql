-- ============================================================================
-- TRANSFORMATION 360 — 0003 : sécurité
-- Principe : tout est refusé par défaut. On retire d'abord tous les privilèges,
-- puis on n'accorde que le strict nécessaire, table par table, et la RLS
-- restreint ensuite chaque ligne à son propriétaire.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Privilèges : remise à zéro
-- ---------------------------------------------------------------------------
revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from public, anon, authenticated;
alter default privileges in schema public revoke all on sequences from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

-- Les politiques RLS appellent ces trois fonctions : il faut pouvoir les exécuter.
grant usage on schema private to authenticated;
grant execute on function private.is_active_user() to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_super_admin() to authenticated;
grant execute on function private.today_wat() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. RLS activée sur toutes les tables
-- ---------------------------------------------------------------------------
alter table public.access_codes enable row level security;
alter table public.profiles enable row level security;
alter table public.daily_sheets enable row level security;
alter table public.daily_objectives enable row level security;
alter table public.objective_actions enable row level security;
alter table public.weekly_plans enable row level security;
alter table public.monthly_plans enable row level security;
alter table public.transactions enable row level security;
alter table public.challenge_enrollments enable row level security;
alter table public.savings_entries enable row level security;
alter table public.reminders enable row level security;
alter table public.reminder_deliveries enable row level security;
alter table public.message_logs enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.audit_logs enable row level security;
alter table private.rate_limits enable row level security;

-- ---------------------------------------------------------------------------
-- 3. Profils
--    Le participant lit son profil (même suspendu, pour afficher l'écran
--    d'information) et ne modifie que des colonnes sans effet sur ses droits.
--    Rôle, statut, e-mail et code ne sont JAMAIS modifiables par le client.
-- ---------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (first_name, last_name, whatsapp, country, city, institution,
              leaderboard_public, reminder_morning, reminder_evening)
  on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_admin on public.profiles
  for select to authenticated
  using ((select private.is_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and status = 'active')
  with check (id = (select auth.uid()) and status = 'active');

-- ---------------------------------------------------------------------------
-- 4. Codes d'accès : réservés à l'équipe. Le participant ne voit que le sien.
-- ---------------------------------------------------------------------------
grant select on public.access_codes to authenticated;
grant insert (code, session_name, seats, is_active, created_by) on public.access_codes to authenticated;
grant update (session_name, seats, is_active) on public.access_codes to authenticated;

create policy access_codes_admin_select on public.access_codes
  for select to authenticated
  using ((select private.is_admin()));

create policy access_codes_own_select on public.access_codes
  for select to authenticated
  using (id = (select p.access_code_id from public.profiles p where p.id = (select auth.uid())));

create policy access_codes_admin_insert on public.access_codes
  for insert to authenticated
  with check ((select private.is_admin()) and created_by = (select auth.uid()));

create policy access_codes_admin_update on public.access_codes
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- 5. Fiches journalières : lecture par le propriétaire uniquement.
--    Aucune politique pour l'équipe : leçons et ressentis restent privés.
--    Aucune écriture directe : tout passe par save_daily_sheet().
-- ---------------------------------------------------------------------------
grant select on public.daily_sheets, public.daily_objectives, public.objective_actions to authenticated;

create policy daily_sheets_select_own on public.daily_sheets
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));

create policy daily_objectives_select_own on public.daily_objectives
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));

create policy objective_actions_select_own on public.objective_actions
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));

-- ---------------------------------------------------------------------------
-- 6. Planifications et bilans : propriétaire uniquement
-- ---------------------------------------------------------------------------
grant select, insert, update on public.weekly_plans, public.monthly_plans to authenticated;

create policy weekly_plans_own on public.weekly_plans
  for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()))
  with check (user_id = (select auth.uid()) and (select private.is_active_user()));

create policy monthly_plans_own on public.monthly_plans
  for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()))
  with check (user_id = (select auth.uid()) and (select private.is_active_user()));

-- ---------------------------------------------------------------------------
-- 7. Reporting financier : propriétaire uniquement, détail invisible de l'équipe
-- ---------------------------------------------------------------------------
grant select, insert, delete on public.transactions to authenticated;
grant update (tx_date, kind, label, amount) on public.transactions to authenticated;

create policy transactions_select_own on public.transactions
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));

create policy transactions_insert_own on public.transactions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_active_user())
    and tx_date between date '2026-01-01' and (select private.today_wat()) + 1
  );

create policy transactions_update_own on public.transactions
  for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()))
  with check (
    user_id = (select auth.uid())
    and tx_date between date '2026-01-01' and (select private.today_wat()) + 1
  );

create policy transactions_delete_own on public.transactions
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));

-- ---------------------------------------------------------------------------
-- 8. Challenge : lecture par le propriétaire ; écriture via les fonctions
--    choose_challenge_level() et mark_savings() uniquement.
-- ---------------------------------------------------------------------------
grant select on public.challenge_enrollments, public.savings_entries to authenticated;

create policy challenge_enrollments_select_own on public.challenge_enrollments
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));

create policy savings_entries_select_own on public.savings_entries
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));

-- ---------------------------------------------------------------------------
-- 9. Rappels : gérés par l'équipe ; envois journalisés par le serveur
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.reminders to authenticated;
grant select on public.message_logs to authenticated;

create policy reminders_admin_all on public.reminders
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy message_logs_admin_select on public.message_logs
  for select to authenticated
  using ((select private.is_admin()));

-- reminder_deliveries : aucune politique, donc aucun accès hors rôle service.

-- ---------------------------------------------------------------------------
-- 10. Abonnements aux notifications : propriétaire uniquement
-- ---------------------------------------------------------------------------
grant select, insert, delete on public.push_subscriptions to authenticated;

create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_active_user()));

create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 11. Journal d'audit : lecture seule pour l'équipe, immuable
-- ---------------------------------------------------------------------------
grant select on public.audit_logs to authenticated;

create policy audit_logs_admin_select on public.audit_logs
  for select to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- 12. Fonctions exposées
-- ---------------------------------------------------------------------------
-- Participant / équipe connectés
grant execute on function public.activate_account(text, text, text, text, text, text, text) to authenticated;
grant execute on function public.touch_last_seen() to authenticated;
grant execute on function public.save_daily_sheet(date, jsonb) to authenticated;
grant execute on function public.choose_challenge_level(public.challenge_frequency, int) to authenticated;
grant execute on function public.mark_savings(public.challenge_frequency, int, public.savings_answer, int) to authenticated;
grant execute on function public.my_stats() to authenticated;
grant execute on function public.leaderboard() to authenticated;
grant execute on function public.admin_participants() to authenticated;
grant execute on function public.admin_participant_timeline(uuid) to authenticated;
grant execute on function public.admin_set_status(uuid, public.account_status) to authenticated;
grant execute on function public.t360_texts_ok(text[], int, int) to authenticated;
grant execute on function public.t360_level_ok(public.challenge_frequency, int) to authenticated;

-- Serveur uniquement (clé de service, jamais envoyée au navigateur)
grant execute on function public.register_participant(uuid, text, text, text, text, text, text, text, text) to service_role;
grant execute on function public.check_access_code(text) to service_role;
grant execute on function public.find_auth_user(text) to service_role;
grant execute on function public.check_rate_limit(text, int, int) to service_role;
grant execute on function public.write_audit(uuid, text, text, jsonb) to service_role;
grant execute on function private.participant_stats(uuid) to service_role;
grant usage on schema private to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all tables in schema private to service_role;
