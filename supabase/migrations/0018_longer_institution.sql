-- ============================================================================
-- TRANSFORMATION 360 — 0018 : plus de place pour l'établissement
-- L'inscription réunit établissement, niveau et filière dans ce champ
-- (« Université de Douala · Licence 2 · Sciences économiques »). 160 caractères
-- obligeaient à des limites trop courtes pour un nom d'établissement complet.
-- ============================================================================
alter table public.profiles drop constraint if exists profiles_institution_check;
alter table public.profiles add constraint profiles_institution_check
  check (institution is null or char_length(institution) <= 320);
