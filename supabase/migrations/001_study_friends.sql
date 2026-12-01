-- StudyOS: Whole-Day Study Timer & Friends Sync Schema
-- Run this in your Supabase Dashboard -> SQL Editor to enable cloud friend syncing across devices.

create table if not exists public.study_profiles (
  email text primary key,
  user_id uuid,
  name text not null default 'Student',
  avatar_url text,
  study_date text not null,
  total_seconds integer not null default 0,
  by_subject jsonb not null default '{}'::jsonb,
  is_studying boolean not null default false,
  active_subject text,
  updated_at timestamptz not null default now()
);

create table if not exists public.study_friends (
  id uuid primary key default gen_random_uuid(),
  user_email text not null,
  friend_email text not null,
  created_at timestamptz not null default now(),
  unique(user_email, friend_email)
);

alter table public.study_profiles enable row level security;
alter table public.study_friends enable row level security;

-- Authenticated users can view study profiles (to see connected friends' study hours)
drop policy if exists "study_profiles_select_auth" on public.study_profiles;
create policy "study_profiles_select_auth"
  on public.study_profiles for select
  to authenticated
  using (true);

-- Users can insert/update only their own study profile (matched by JWT email)
drop policy if exists "study_profiles_insert_own" on public.study_profiles;
create policy "study_profiles_insert_own"
  on public.study_profiles for insert
  to authenticated
  with check (lower(email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "study_profiles_update_own" on public.study_profiles;
create policy "study_profiles_update_own"
  on public.study_profiles for update
  to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'))
  with check (lower(email) = lower(auth.jwt() ->> 'email'));

-- Users can view and manage only their own friend connections
drop policy if exists "study_friends_select_own" on public.study_friends;
create policy "study_friends_select_own"
  on public.study_friends for select
  to authenticated
  using (lower(user_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "study_friends_insert_own" on public.study_friends;
create policy "study_friends_insert_own"
  on public.study_friends for insert
  to authenticated
  with check (lower(user_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "study_friends_delete_own" on public.study_friends;
create policy "study_friends_delete_own"
  on public.study_friends for delete
  to authenticated
  using (lower(user_email) = lower(auth.jwt() ->> 'email'));
