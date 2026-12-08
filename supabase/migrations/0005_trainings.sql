-- ============================================================================
-- TRANSFORMATION 360 — 0005 : formations vidéo
-- L'équipe colle le lien d'une vidéo YouTube ; les participants la regardent
-- depuis la plateforme. On ne stocke que l'identifiant de la vidéo (11
-- caractères), jamais une adresse libre : rien d'autre que YouTube ne peut
-- être intégré dans la page.
-- ============================================================================

create table public.trainings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 140),
  description text check (description is null or char_length(description) <= 600),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  is_published boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index trainings_created_idx on public.trainings (created_at desc);

alter table public.trainings enable row level security;

revoke all on public.trainings from public, anon, authenticated;
grant select, delete on public.trainings to authenticated;
grant insert (title, description, youtube_id, is_published, created_by) on public.trainings to authenticated;
grant update (title, description, is_published) on public.trainings to authenticated;

-- Lecture : l'équipe voit tout ; un participant actif voit ce qui est publié.
create policy trainings_select on public.trainings
  for select to authenticated
  using ((select private.is_admin()) or (is_published and (select private.is_active_user())));

create policy trainings_admin_insert on public.trainings
  for insert to authenticated
  with check ((select private.is_admin()) and created_by = (select auth.uid()));

create policy trainings_admin_update on public.trainings
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy trainings_admin_delete on public.trainings
  for delete to authenticated
  using ((select private.is_admin()));
