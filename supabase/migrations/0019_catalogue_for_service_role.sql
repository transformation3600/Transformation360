-- ============================================================================
-- TRANSFORMATION 360 — 0019 : le serveur peut lire le catalogue
-- Un compte non activé voit les formations et les livres grisés : la RLS ne
-- lui montrant rien, c'est le serveur (rôle service) qui lit le catalogue
-- publié. Ces trois tables, créées après 0003, n'avaient jamais reçu de droit
-- pour ce rôle : la lecture était refusée et la page restait vide.
-- Lecture seule : le serveur n'écrit dans ces tables qu'au nom d'un administrateur.
-- ============================================================================
grant select on public.trainings, public.training_videos, public.books to service_role;
