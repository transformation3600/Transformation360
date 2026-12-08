-- ============================================================================
-- TRANSFORMATION 360 — 0001 : schéma relationnel
-- Tables, types et contraintes d'intégrité. Aucune donnée n'est accessible
-- tant que 0003 (RLS + privilèges) n'a pas été appliqué.
-- ============================================================================

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('participant', 'admin', 'super_admin');
create type public.account_status as enum ('active', 'suspended');
create type public.tx_kind as enum ('in', 'out');
create type public.challenge_frequency as enum ('daily', 'weekly', 'monthly');
create type public.savings_answer as enum ('yes', 'free', 'no');
create type public.reminder_moment as enum ('morning', 'evening', 'sunday', 'month_end', 'once');
create type public.reminder_channel as enum ('push', 'whatsapp', 'both');

-- ---------------------------------------------------------------------------
-- Aides de validation (immutables, utilisées dans les contraintes CHECK)
-- ---------------------------------------------------------------------------
create or replace function public.t360_texts_ok(p_items text[], p_max_items int, p_max_len int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_items is not null
     and coalesce(array_ndims(p_items), 1) = 1
     and cardinality(p_items) <= p_max_items
     and not exists (
       select 1 from unnest(p_items) as t(v)
       where v is null or char_length(v) > p_max_len
     );
$$;

create or replace function public.t360_level_ok(p_frequency public.challenge_frequency, p_base int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_frequency
    when 'daily' then p_base in (25, 50, 100)
    when 'weekly' then p_base in (100, 250, 500, 1000, 1500)
    when 'monthly' then p_base in (5000, 10000, 15000, 20000)
  end;
$$;

-- ---------------------------------------------------------------------------
-- Codes d'accès (un par session de formation)
-- ---------------------------------------------------------------------------
create table public.access_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    check (code = upper(code) and code ~ '^[A-Z0-9][A-Z0-9-]{3,30}$'),
  session_name text not null check (char_length(btrim(session_name)) between 2 and 120),
  seats integer not null check (seats between 1 and 100000),
  seats_used integer not null default 0 check (seats_used >= 0),
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint access_codes_capacity check (seats_used <= seats)
);

-- ---------------------------------------------------------------------------
-- Profils (1-1 avec auth.users ; créés uniquement par les fonctions d'inscription)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email = lower(email) and char_length(email) <= 254),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 60),
  whatsapp text not null check (whatsapp ~ '^\+?[0-9][0-9 ]{6,20}$'),
  country text not null default 'Cameroun' check (char_length(country) between 2 and 60),
  city text check (city is null or char_length(city) <= 80),
  institution text check (institution is null or char_length(institution) <= 160),
  role public.user_role not null default 'participant',
  status public.account_status not null default 'active',
  access_code_id uuid references public.access_codes (id) on delete restrict,
  -- Faux tant que la propriété de l'adresse n'a pas été prouvée (Google ou
  -- code de récupération reçu par mail). Voir docs/AUDIT-SECURITE.md, point 3.
  email_verified boolean not null default false,
  leaderboard_public boolean not null default true,
  reminder_morning time check (reminder_morning is null or reminder_morning between '03:00' and '12:00'),
  reminder_evening time check (reminder_evening is null or reminder_evening between '16:00' and '23:59'),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Un participant est toujours rattaché à un code ; l'équipe n'en a pas besoin.
  constraint profiles_participant_has_code
    check (role <> 'participant' or access_code_id is not null)
);

create index profiles_access_code_idx on public.profiles (access_code_id);
create index profiles_role_status_idx on public.profiles (role, status);

-- ---------------------------------------------------------------------------
-- Fiche journalière : fiche -> objectifs (1 à 5) -> actions
-- Écriture exclusivement via la fonction save_daily_sheet (transaction atomique).
-- ---------------------------------------------------------------------------
create table public.daily_sheets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  sheet_date date not null,
  lesson text check (lesson is null or char_length(lesson) <= 1000),
  mood text check (mood is null or mood in ('fier', 'motive', 'serein', 'fatigue', 'decu', 'stresse')),
  mood_note text check (mood_note is null or char_length(mood_note) <= 300),
  is_complete boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, sheet_date)
);

create table public.daily_objectives (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.daily_sheets (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  position smallint not null check (position between 1 and 5),
  title text not null check (char_length(btrim(title)) between 1 and 300),
  achievement smallint check (achievement is null or (achievement between 10 and 100 and achievement % 10 = 0)),
  unique (sheet_id, position)
);

create index daily_objectives_user_idx on public.daily_objectives (user_id);

create table public.objective_actions (
  id uuid primary key default gen_random_uuid(),
  objective_id uuid not null references public.daily_objectives (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  position smallint not null check (position between 1 and 20),
  label text not null check (char_length(btrim(label)) between 1 and 200),
  done boolean not null default false,
  unique (objective_id, position)
);

create index objective_actions_user_idx on public.objective_actions (user_id);

-- ---------------------------------------------------------------------------
-- Planification et bilan : semaine (1-52) et mois (1-12) de l'année 2027
-- ---------------------------------------------------------------------------
create table public.weekly_plans (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  week smallint not null check (week between 1 and 52),
  objectives text[] not null default '{}' check (public.t360_texts_ok(objectives, 7, 300)),
  book_title text check (book_title is null or char_length(book_title) <= 200),
  book_author text check (book_author is null or char_length(book_author) <= 120),
  book_reason text check (book_reason is null or char_length(book_reason) <= 500),
  resolutions text[] not null default '{}' check (public.t360_texts_ok(resolutions, 5, 300)),
  review_feeling text check (review_feeling is null or char_length(review_feeling) <= 1000),
  review_learned text check (review_learned is null or char_length(review_learned) <= 1000),
  review_achievement smallint check (review_achievement is null or (review_achievement between 10 and 100 and review_achievement % 10 = 0)),
  review_lessons text check (review_lessons is null or char_length(review_lessons) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (user_id, week)
);

create table public.monthly_plans (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month smallint not null check (month between 1 and 12),
  objectives text[] not null default '{}' check (public.t360_texts_ok(objectives, 10, 300)),
  books text[] not null default '{}' check (public.t360_texts_ok(books, 4, 200)),
  trainings text[] not null default '{}' check (public.t360_texts_ok(trainings, 3, 200)),
  review_feeling text check (review_feeling is null or char_length(review_feeling) <= 1000),
  review_learned text check (review_learned is null or char_length(review_learned) <= 1000),
  review_achievement smallint check (review_achievement is null or (review_achievement between 10 and 100 and review_achievement % 10 = 0)),
  review_lessons text check (review_lessons is null or char_length(review_lessons) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

-- ---------------------------------------------------------------------------
-- Reporting financier (montants entiers en francs CFA)
-- L'identifiant est généré côté téléphone : un envoi rejoué hors ligne est idempotent.
-- ---------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tx_date date not null,
  kind public.tx_kind not null,
  label text not null check (char_length(btrim(label)) between 1 and 140),
  amount integer not null check (amount > 0 and amount <= 1000000000),
  created_at timestamptz not null default now()
);

create index transactions_user_date_idx on public.transactions (user_id, tx_date);

-- ---------------------------------------------------------------------------
-- Challenge Épargne 2027
-- ---------------------------------------------------------------------------
create table public.challenge_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  frequency public.challenge_frequency not null,
  base_amount integer not null,
  effective_from date not null,
  is_initial boolean not null default false,
  created_at timestamptz not null default now(),
  constraint challenge_level_allowed check (public.t360_level_ok(frequency, base_amount))
);

create index challenge_enrollments_user_idx on public.challenge_enrollments (user_id, effective_from, created_at);

create table public.savings_entries (
  user_id uuid not null references public.profiles (id) on delete cascade,
  frequency public.challenge_frequency not null,
  period_index smallint not null check (period_index between 1 and 365),
  answer public.savings_answer not null,
  amount integer not null check (amount >= 0 and amount <= 100000000),
  expected_amount integer not null check (expected_amount > 0),
  base_amount integer not null,
  marked_at timestamptz not null default now(),
  primary key (user_id, frequency, period_index),
  constraint savings_amount_matches_answer check (
    (answer = 'yes' and amount = expected_amount)
    or (answer = 'free' and amount > 0)
    or (answer = 'no' and amount = 0)
  )
);

-- ---------------------------------------------------------------------------
-- Rappels collectifs, abonnements push et historique des envois
-- ---------------------------------------------------------------------------
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  moment public.reminder_moment not null,
  send_time time not null,
  once_date date,
  channel public.reminder_channel not null default 'push',
  message text not null check (char_length(btrim(message)) between 1 and 500),
  is_active boolean not null default true,
  target_code_id uuid references public.access_codes (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint reminders_once_has_date check ((moment = 'once') = (once_date is not null))
);

create table public.reminder_deliveries (
  reminder_id uuid not null references public.reminders (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  sent_on date not null,
  primary key (reminder_id, user_id, sent_on)
);

create table public.message_logs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('scheduled', 'broadcast', 'nudge')),
  reminder_id uuid references public.reminders (id) on delete set null,
  sent_by uuid references auth.users (id) on delete set null,
  target text,
  message text not null,
  recipients integer not null default 0,
  delivered integer not null default 0,
  created_at timestamptz not null default now()
);

create index message_logs_created_idx on public.message_logs (created_at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth_key text not null check (char_length(auth_key) <= 100),
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- Journal d'audit des actions d'administration (lecture seule pour l'équipe)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- ---------------------------------------------------------------------------
-- Limitation de débit (schéma privé, jamais exposé par l'API)
-- ---------------------------------------------------------------------------
create table private.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 1
);
