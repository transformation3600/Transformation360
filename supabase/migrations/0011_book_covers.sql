-- ============================================================================
-- TRANSFORMATION 360 — 0011 : couvertures de la bibliothèque
-- Les couvertures JPEG sont dérivées de la première page et stockées dans R2.
-- ============================================================================

alter table public.books
  add column cover_object_key text,
  add constraint books_cover_object_key_matches_id
    check (cover_object_key is null or cover_object_key = 'books/' || id::text || '-cover.jpg');

grant insert (cover_object_key) on public.books to authenticated;
grant update (cover_object_key) on public.books to authenticated;
