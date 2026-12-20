-- ============================================================================
-- TRANSFORMATION 360 — 0017 : suivi d'une demande de code par l'équipe
-- Vide : demande en attente. « contacted » : l'équipe a pris contact.
-- « declined » : la demande est classée sans suite. Écrit par le serveur
-- uniquement (rôle service), après contrôle des droits d'administration.
-- ============================================================================
alter table public.profiles
  add column code_request_status text
    check (code_request_status is null or code_request_status in ('contacted', 'declined'));
