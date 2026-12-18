-- ============================================================================
-- TRANSFORMATION 360 — 0012 : plusieurs vidéos par formation
-- Une formation devient un parcours : un titre, une description et une suite
-- ordonnée de vidéos YouTube. Chaque formation existante garde sa vidéo, qui
-- devient la première de la suite.
-- ============================================================================

create table public.training_videos (
  id uuid primary key default gen_random_uuid(),
  training_id uuid not null references public.trainings (id) on delete cascade,
  position integer not null check (position between 1 and 500),
  title text not null check (char_length(btrim(title)) between 2 and 140),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  created_at timestamptz not null default now(),
  unique (training_id, youtube_id)
);

create index training_videos_order_idx on public.training_videos (training_id, position);

insert into public.training_videos (training_id, position, title, youtube_id)
select id, 1, title, youtube_id from public.trainings where youtube_id is not null;

-- L'ancienne colonne n'est plus lue ; elle reste le temps de la transition.
alter table public.trainings alter column youtube_id drop not null;

alter table public.training_videos enable row level security;

revoke all on public.training_videos from public, anon, authenticated;
grant select, delete on public.training_videos to authenticated;
grant insert (training_id, position, title, youtube_id) on public.training_videos to authenticated;
grant update (position, title) on public.training_videos to authenticated;

-- Lecture : l'équipe voit tout ; un participant actif voit les vidéos des
-- formations publiées.
create policy training_videos_select on public.training_videos
  for select to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_active_user())
      and exists (select 1 from public.trainings t where t.id = training_id and t.is_published)
    )
  );

create policy training_videos_admin_insert on public.training_videos
  for insert to authenticated
  with check ((select private.is_admin()));

create policy training_videos_admin_update on public.training_videos
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy training_videos_admin_delete on public.training_videos
  for delete to authenticated
  using ((select private.is_admin()));
