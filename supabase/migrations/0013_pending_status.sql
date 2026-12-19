-- ============================================================================
-- TRANSFORMATION 360 — 0013 : état « non activé » d'un compte
-- Un compte créé sans code d'accès existe, mais n'a encore aucun droit.
-- La valeur est ajoutée seule : PostgreSQL interdit d'utiliser une nouvelle
-- valeur d'énumération dans la transaction qui la crée (voir 0014).
-- ============================================================================
alter type public.account_status add value if not exists 'pending';
