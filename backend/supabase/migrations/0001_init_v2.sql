-- ============================================================
-- Velvet — Schema v2 (email-auth, RLS-enabled, idempotent)
-- ============================================================
-- Drops and recreates everything. SAFE for an empty/unused project.
-- DO NOT run on a project with real users.
-- ============================================================

-- ── Extensions ────────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- pg_cron requires the dashboard extension toggle; skip silently if missing
do $$ begin
  perform extname from pg_extension where extname = 'pg_cron';
  if not found then raise notice 'pg_cron not installed — vanish job will be skipped'; end if;
end $$;

-- ── Clean slate ───────────────────────────────────────────────
-- Drop tables first (CASCADE removes their triggers/policies).
-- DROP TRIGGER IF EXISTS still requires the table to exist, so we never
-- call it directly — table-drop CASCADE handles it.
drop table if exists public.swipes           cascade;
drop table if exists public.reveal_requests  cascade;
drop table if exists public.messages         cascade;
drop table if exists public.matches          cascade;
drop table if exists public.profile_open_to  cascade;
drop table if exists public.profile_prompts  cascade;
drop table if exists public.profile_photos   cascade;
drop table if exists public.reports          cascade;
drop table if exists public.blocks           cascade;
drop table if exists public.profiles         cascade;

-- Auth-side trigger lives on auth.users which always exists; safe to drop.
drop trigger if exists trg_auth_user_created on auth.users;

-- Functions next (they don't reference tables once tables are gone)
drop function if exists public.handle_updated_at()      cascade;
drop function if exists public.check_mutual_reveal()    cascade;
drop function if exists public.handle_mutual_like()     cascade;
drop function if exists public.handle_new_auth_user()   cascade;

-- Types last
drop type  if exists user_mode         cascade;
drop type  if exists member_tier       cascade;
drop type  if exists reveal_state      cascade;
drop type  if exists match_status      cascade;
drop type  if exists message_type      cascade;
drop type  if exists swipe_direction   cascade;
drop type  if exists reveal_req_status cascade;
drop type  if exists gender_kind       cascade;

-- ── Enums ─────────────────────────────────────────────────────
create type user_mode         as enum ('discreet', 'acquaintance', 'both');
create type member_tier       as enum ('pearl', 'onyx', 'obsidian', 'velvet');
create type reveal_state      as enum ('none', 'requested', 'accepted');
create type match_status      as enum ('pending', 'matched', 'purged');
create type message_type      as enum ('text', 'voice', 'image', 'video');
create type swipe_direction   as enum ('like', 'pass');
create type reveal_req_status as enum ('pending', 'accepted', 'declined', 'not_yet');
create type gender_kind       as enum ('male', 'female', 'nonbinary', 'other');

-- ── profiles ──────────────────────────────────────────────────
-- Important: id IS auth.users.id (1:1). Lets us write `auth.uid() = id`
-- in RLS without lookups.
create table public.profiles (
  id                 uuid          primary key references auth.users(id) on delete cascade,
  email_hash         text,                          -- sha256 of email; nullable until backfilled
  phone_hash         text,                          -- legacy, kept nullable for future SMS migration
  codename           text          not null,
  age                int           check (age between 18 and 99),
  city               text,
  neighbourhood      text,
  mode               user_mode     not null default 'both',
  gender             gender_kind,
  preferred_genders  text[]        not null default '{}',
  tier               member_tier   not null default 'pearl',
  lifestyle_tier     int           check (lifestyle_tier between 1 and 4) default 1,
  veil_enabled       boolean       not null default true,
  ghost_mode         boolean       not null default false,
  voice_intro_url    text,
  comm_style         text,
  is_verified        boolean       not null default false,
  tos_accepted_at    timestamptz,
  tos_version        text,
  deleted_at         timestamptz,                   -- soft delete
  created_at         timestamptz   not null default now(),
  updated_at         timestamptz   not null default now()
);

create index idx_profiles_ghost on public.profiles (ghost_mode) where ghost_mode = false;
create index idx_profiles_alive on public.profiles (deleted_at) where deleted_at is null;

-- ── profile_prompts ───────────────────────────────────────────
create table public.profile_prompts (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  question      text not null,
  answer        text not null,
  display_order int  not null default 0
);

-- ── profile_open_to ───────────────────────────────────────────
create table public.profile_open_to (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  tag         text not null
);

create unique index uniq_open_to on public.profile_open_to (profile_id, tag);

-- ── profile_photos ────────────────────────────────────────────
create table public.profile_photos (
  id                  uuid    primary key default gen_random_uuid(),
  profile_id          uuid    not null references public.profiles(id) on delete cascade,
  storage_path        text    not null,
  is_revealed_only    boolean not null default false,
  moderation_status   text    not null default 'pending',  -- pending|approved|rejected
  display_order       int     not null default 0,
  created_at          timestamptz not null default now()
);

-- ── matches ───────────────────────────────────────────────────
create table public.matches (
  id              uuid          primary key default gen_random_uuid(),
  profile_a_id    uuid          not null references public.profiles(id) on delete cascade,
  profile_b_id    uuid          not null references public.profiles(id) on delete cascade,
  status          match_status  not null default 'pending',
  reveal_state_a  reveal_state  not null default 'none',
  reveal_state_b  reveal_state  not null default 'none',
  revealed_at     timestamptz,
  created_at      timestamptz   not null default now(),
  constraint no_self_match check (profile_a_id <> profile_b_id),
  constraint unique_pair  unique (profile_a_id, profile_b_id)
);

create index idx_matches_a on public.matches (profile_a_id);
create index idx_matches_b on public.matches (profile_b_id);

-- ── messages ──────────────────────────────────────────────────
create table public.messages (
  id                    uuid          primary key default gen_random_uuid(),
  match_id              uuid          not null references public.matches(id) on delete cascade,
  sender_id             uuid          not null references public.profiles(id) on delete cascade,
  type                  message_type  not null default 'text',
  content               text,
  media_url             text,
  vanish_after_seconds  int,
  viewed_at             timestamptz,
  vanished_at           timestamptz,
  created_at            timestamptz   not null default now()
);

create index idx_messages_match on public.messages (match_id, created_at desc);

-- ── reveal_requests ───────────────────────────────────────────
create table public.reveal_requests (
  id            uuid              primary key default gen_random_uuid(),
  match_id      uuid              not null references public.matches(id) on delete cascade,
  requester_id  uuid              not null references public.profiles(id) on delete cascade,
  message       text,
  status        reveal_req_status not null default 'pending',
  created_at    timestamptz       not null default now(),
  responded_at  timestamptz
);

create index idx_reveal_req_match on public.reveal_requests (match_id);

-- ── swipes ────────────────────────────────────────────────────
create table public.swipes (
  id          uuid             primary key default gen_random_uuid(),
  swiper_id   uuid             not null references public.profiles(id) on delete cascade,
  swiped_id   uuid             not null references public.profiles(id) on delete cascade,
  direction   swipe_direction  not null,
  created_at  timestamptz      not null default now(),
  constraint no_self_swipe check (swiper_id <> swiped_id),
  constraint unique_swipe  unique (swiper_id, swiped_id)
);

create index idx_swipes_pair on public.swipes (swiper_id, swiped_id);

-- ── blocks ────────────────────────────────────────────────────
create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint no_self_block check (blocker_id <> blocked_id)
);

-- ── reports ───────────────────────────────────────────────────
create table public.reports (
  id           uuid       primary key default gen_random_uuid(),
  reporter_id  uuid       not null references public.profiles(id) on delete cascade,
  target_id    uuid       not null references public.profiles(id) on delete cascade,
  reason       text       not null,
  evidence_id  uuid,
  status       text       not null default 'open',  -- open|resolved|dismissed
  created_at   timestamptz not null default now()
);

-- ============================================================
-- Triggers
-- ============================================================

-- updated_at bump
create or replace function public.handle_updated_at()
returns trigger language plpgsql security definer as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.handle_updated_at();

-- Mutual reveal sets revealed_at
create or replace function public.check_mutual_reveal()
returns trigger language plpgsql security definer as $$
begin
  if new.reveal_state_a = 'accepted' and new.reveal_state_b = 'accepted' then
    new.revealed_at = coalesce(new.revealed_at, now());
  end if;
  return new;
end $$;

create trigger trg_mutual_reveal
  before update on public.matches
  for each row execute procedure public.check_mutual_reveal();

-- Auto-create matches on mutual likes
create or replace function public.handle_mutual_like()
returns trigger language plpgsql security definer as $$
declare opposite_exists boolean;
begin
  if new.direction <> 'like' then return new; end if;
  select exists(
    select 1 from public.swipes
    where swiper_id = new.swiped_id and swiped_id = new.swiper_id and direction = 'like'
  ) into opposite_exists;
  if opposite_exists then
    insert into public.matches (profile_a_id, profile_b_id, status)
    values (least(new.swiper_id, new.swiped_id),
            greatest(new.swiper_id, new.swiped_id),
            'matched')
    on conflict (profile_a_id, profile_b_id) do nothing;
  end if;
  return new;
end $$;

create trigger trg_mutual_like
  after insert on public.swipes
  for each row execute procedure public.handle_mutual_like();

-- Auto-create a stub profile row when a new auth.user signs up.
-- This means our app's createOrUpdateProfileFromOnboarding becomes an
-- UPDATE-or-UPSERT instead of needing to insert with the right id.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  fallback_codename text;
begin
  fallback_codename := 'Guest_' || substr(replace(new.id::text, '-', ''), 1, 6);
  insert into public.profiles (id, codename, email_hash)
  values (
    new.id,
    fallback_codename,
    case when new.email is not null then encode(sha256(lower(new.email)::bytea), 'hex') else null end
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger trg_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

-- ============================================================
-- Row-Level Security
-- ============================================================
alter table public.profiles         enable row level security;
alter table public.profile_prompts  enable row level security;
alter table public.profile_open_to  enable row level security;
alter table public.profile_photos   enable row level security;
alter table public.matches          enable row level security;
alter table public.messages         enable row level security;
alter table public.reveal_requests  enable row level security;
alter table public.swipes           enable row level security;
alter table public.blocks           enable row level security;
alter table public.reports          enable row level security;

-- profiles: users see all non-ghost, non-deleted profiles; can only update self
create policy profiles_read_all on public.profiles
  for select using (id = auth.uid() or (deleted_at is null and ghost_mode = false));

create policy profiles_self_insert on public.profiles
  for insert with check (id = auth.uid());

create policy profiles_self_update on public.profiles
  for update using (id = auth.uid() and deleted_at is null) with check (id = auth.uid());

-- prompts/open_to/photos: read public, write own
create policy prompts_read_all on public.profile_prompts
  for select using (true);
create policy prompts_self_write on public.profile_prompts
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy open_to_read_all on public.profile_open_to
  for select using (true);
create policy open_to_self_write on public.profile_open_to
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy photos_read_all on public.profile_photos
  for select using (
    profile_id = auth.uid()
    or (
      is_revealed_only = false
      and exists (
        select 1 from public.matches m
        where (m.profile_a_id = auth.uid() and m.profile_b_id = profile_photos.profile_id)
           or (m.profile_b_id = auth.uid() and m.profile_a_id = profile_photos.profile_id)
      )
    )
  );
create policy photos_self_write on public.profile_photos
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- swipes: own only
create policy swipes_own on public.swipes
  for all using (swiper_id = auth.uid()) with check (swiper_id = auth.uid());

-- matches: visible to both participants; no direct insert (created by trigger);
-- update policy is split so each side can only flip their OWN reveal_state column
create policy matches_read_participant on public.matches
  for select using (profile_a_id = auth.uid() or profile_b_id = auth.uid());

create policy matches_update_a on public.matches
  for update using (profile_a_id = auth.uid())
  with check (profile_a_id = auth.uid() and reveal_state_b = (select reveal_state_b from public.matches m2 where m2.id = matches.id));

create policy matches_update_b on public.matches
  for update using (profile_b_id = auth.uid())
  with check (profile_b_id = auth.uid() and reveal_state_a = (select reveal_state_a from public.matches m2 where m2.id = matches.id));

-- messages: read if participant, write only as self in own match
create policy messages_read on public.messages
  for select using (
    exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
    )
  );

create policy messages_send on public.messages
  for insert with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
    )
  );

create policy messages_mark_viewed on public.messages
  for update using (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
    )
  );

-- reveal_requests: only requester or recipient sees; only requester inserts
create policy reveal_req_read on public.reveal_requests
  for select using (
    requester_id = auth.uid()
    or exists (
      select 1 from public.matches m
      where m.id = reveal_requests.match_id
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
    )
  );

create policy reveal_req_insert on public.reveal_requests
  for insert with check (requester_id = auth.uid());

create policy reveal_req_respond on public.reveal_requests
  for update using (
    requester_id <> auth.uid()
    and exists (
      select 1 from public.matches m
      where m.id = reveal_requests.match_id
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
    )
  );

-- blocks: own only
create policy blocks_own on public.blocks
  for all using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- reports: insert own, read own
create policy reports_insert on public.reports
  for insert with check (reporter_id = auth.uid());
create policy reports_read on public.reports
  for select using (reporter_id = auth.uid());

-- ============================================================
-- Done. Run this in Supabase SQL Editor.
-- ============================================================
