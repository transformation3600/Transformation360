-- ============================================================================
-- TRANSFORMATION 360 — 0004 : données de départ
-- Les quatre rappels prévus au lancement (cahier des charges, § 5.4).
-- ============================================================================

insert into public.reminders (moment, send_time, channel, message) values
  ('morning',   '06:30', 'push', 'Bonjour ! Écris tes objectifs du jour et ton plan d’action.'),
  ('evening',   '21:00', 'push', 'C’est l’heure du bilan : coche tes actions, note ton reporting et ton épargne du jour.'),
  ('sunday',    '18:00', 'push', 'Fais ton bilan de la semaine et planifie la suivante.'),
  ('month_end', '19:00', 'push', 'Dernier jour du mois : fais ton bilan et planifie le mois prochain.');

-- ----------------------------------------------------------------------------
-- Planification des rappels (facultatif, à exécuter une fois dans l'éditeur SQL
-- de Supabase après avoir activé les extensions pg_cron et pg_net).
-- Remplace <DOMAINE> et <CRON_SECRET> par tes valeurs.
-- ----------------------------------------------------------------------------
-- select cron.schedule(
--   't360-rappels',
--   '*/15 * * * *',
--   $$ select net.http_get(
--        url := 'https://<DOMAINE>/api/cron/rappels',
--        headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
--      ); $$
-- );
