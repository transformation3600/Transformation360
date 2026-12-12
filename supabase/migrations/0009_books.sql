-- ============================================================================
-- TRANSFORMATION 360 — 0009 : bibliothèque de livres PDF
-- Les fichiers sont stockés dans un bucket Cloudflare R2 privé ; PostgreSQL
-- ne conserve que les métadonnées et la clé interne de l'objet.
-- ============================================================================

create table public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 140),
  description text check (description is null or char_length(description) <= 1000),
  object_key text not null unique,
  file_size bigint not null,
  is_published boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint books_object_key_matches_id check (object_key = 'books/' || id::text || '.pdf'),
  constraint books_file_size_limit check (file_size between 1 and 52428800)
);

create index books_created_idx on public.books (created_at desc);

alter table public.books enable row level security;
revoke all on public.books from public, anon, authenticated;
grant select, delete on public.books to authenticated;
grant insert (id, title, description, object_key, file_size, is_published, created_by) on public.books to authenticated;
grant update (is_published) on public.books to authenticated;

create policy books_select on public.books
  for select to authenticated
  using (
    (select private.is_admin())
    or (is_published and (select private.is_active_user()))
  );

create policy books_admin_insert on public.books
  for insert to authenticated
  with check ((select private.is_admin()) and created_by = (select auth.uid()));

create policy books_admin_update on public.books
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy books_admin_delete on public.books
  for delete to authenticated
  using ((select private.is_admin()));
