-- ============================================================
-- Velvet – Initial Schema
-- ============================================================

-- Extensions
create extension if not exists "pgcrypto";
create extension if not exists "pg_cron";

-- ──────────────────────────────────────────────────────────
-- Enums
-- ──────────────────────────────────────────────────────────
create type user_mode        as enum ('discreet', 'acquaintance', 'both');
create type member_tier      as enum ('pearl', 'onyx', 'obsidian', 'velvet');
create type reveal_state     as enum ('none', 'requested', 'accepted');
create type match_status     as enum ('pending', 'matched', 'purged');
create type message_type     as enum ('text', 'voice', 'image', 'video');
create type swipe_direction  as enum ('like', 'pass');
create type reveal_req_status as enum ('pending', 'accepted', 'declined', 'not_yet');

-- ──────────────────────────────────────────────────────────
-- profiles
-- ──────────────────────────────────────────────────────────
create table public.profiles (
  id                uuid          primary key default gen_random_uuid(),
  -- phone stored only as SHA-256 hex hash; plain number never persisted
  phone_hash        text          not null unique,
  codename          text          not null,
  age               int           check (age between 18 and 99),
  city              text,
  neighbourhood     text,           -- shown publicly on card
  mode              user_mode     not null default 'both',
  tier              member_tier   not null default 'pearl',
  lifestyle_tier    int           check (lifestyle_tier between 1 and 4) default 1,
  veil_enabled      boolean       not null default true,
  ghost_mode        boolean       not null default false,
  voice_intro_url   text,
  comm_style        text,
  is_verified       boolean       not null default false,
  created_at        timestamptz   not null default now(),
  updated_at        timestamptz   not null default now()
);

-- ──────────────────────────────────────────────────────────
-- profile_prompts
-- ──────────────────────────────────────────────────────────
create table public.profile_prompts (
  id            uuid  primary key default gen_random_uuid(),
  profile_id    uuid  not null references public.profiles(id) on delete cascade,
  question      text  not null,
  answer        text  not null,
  display_order int   not null default 0
);

-- ──────────────────────────────────────────────────────────
-- profile_open_to
-- ──────────────────────────────────────────────────────────
create table public.profile_open_to (
  id          uuid  primary key default gen_random_uuid(),
  profile_id  uuid  not null references public.profiles(id) on delete cascade,
  tag         text  not null
);

-- ──────────────────────────────────────────────────────────
-- profile_photos
-- ──────────────────────────────────────────────────────────
create table public.profile_photos (
  id               uuid     primary key default gen_random_uuid(),
  profile_id       uuid     not null references public.profiles(id) on delete cascade,
  storage_path     text     not null,   -- R2 object key
  is_revealed_only boolean  not null default false,
  display_order    int      not null default 0
);

-- ──────────────────────────────────────────────────────────
-- matches
-- ──────────────────────────────────────────────────────────
create table public.matches (
  id              uuid          primary key default gen_random_uuid(),
  profile_a_id    uuid          not null references public.profiles(id) on delete cascade,
  profile_b_id    uuid          not null references public.profiles(id) on delete cascade,
  status          match_status  not null default 'pending',
  reveal_state_a  reveal_state  not null default 'none',
  reveal_state_b  reveal_state  not null default 'none',
  revealed_at     timestamptz,  -- set automatically when both sides accept
  created_at      timestamptz   not null default now(),
  constraint no_self_match  check (profile_a_id <> profile_b_id),
  constraint unique_pair    unique (profile_a_id, profile_b_id)
);

-- ──────────────────────────────────────────────────────────
-- messages
-- ──────────────────────────────────────────────────────────
create table public.messages (
  id                    uuid          primary key default gen_random_uuid(),
  match_id              uuid          not null references public.matches(id) on delete cascade,
  sender_id             uuid          not null references public.profiles(id) on delete cascade,
  type                  message_type  not null default 'text',
  content               text,          -- encrypted at application layer
  media_url             text,          -- signed R2 URL (regenerated on read)
  vanish_after_seconds  int,           -- nullable = no vanishing
  viewed_at             timestamptz,
  vanished_at           timestamptz,
  created_at            timestamptz   not null default now()
);

-- ──────────────────────────────────────────────────────────
-- reveal_requests
-- ──────────────────────────────────────────────────────────
create table public.reveal_requests (
  id            uuid               primary key default gen_random_uuid(),
  match_id      uuid               not null references public.matches(id) on delete cascade,
  requester_id  uuid               not null references public.profiles(id) on delete cascade,
  message       text,
  status        reveal_req_status  not null default 'pending',
  created_at    timestamptz        not null default now(),
  responded_at  timestamptz
);

-- ──────────────────────────────────────────────────────────
-- swipes
-- ──────────────────────────────────────────────────────────
create table public.swipes (
  id          uuid             primary key default gen_random_uuid(),
  swiper_id   uuid             not null references public.profiles(id) on delete cascade,
  swiped_id   uuid             not null references public.profiles(id) on delete cascade,
  direction   swipe_direction  not null,
  created_at  timestamptz      not null default now(),
  constraint no_self_swipe  check (swiper_id <> swiped_id),
  constraint unique_swipe   unique (swiper_id, swiped_id)
);

-- ──────────────────────────────────────────────────────────
-- Triggers
-- ──────────────────────────────────────────────────────────

-- Auto-bump updated_at on profiles
create or replace function public.handle_updated_at()
returns trigger language plpgsql security definer as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.handle_updated_at();

-- Set revealed_at when both sides accept reveal
create or replace function public.check_mutual_reveal()
returns trigger language plpgsql security definer as $$
begin
  if new.reveal_state_a = 'accepted' and new.reveal_state_b = 'accepted' then
    new.revealed_at = coalesce(new.revealed_at, now());
  end if;
  return new;
end;
$$;

create trigger trg_mutual_reveal
  before update on public.matches
  for each row execute procedure public.check_mutual_reveal();

-- Create a match automatically when two mutual likes exist
create or replace function public.handle_mutual_like()
returns trigger language plpgsql security definer as $$
declare
  opposite_exists boolean;
begin
  if new.direction <> 'like' then
    return new;
  end if;

  select exists(
    select 1 from public.swipes
    where swiper_id = new.swiped_id
      and swiped_id = new.swiper_id
      and direction = 'like'
  ) into opposite_exists;

  if opposite_exists then
    insert into public.matches (profile_a_id, profile_b_id, status)
    values (least(new.swiper_id, new.swiped_id),
            greatest(new.swiper_id, new.swiped_id),
            'matched')
    on conflict (profile_a_id, profile_b_id) do nothing;
  end if;

  return new;
end;
$$;

create trigger trg_mutual_like
  after insert on public.swipes
  for each row execute procedure public.handle_mutual_like();

-- ──────────────────────────────────────────────────────────
-- pg_cron: vanish expired media every minute
-- ──────────────────────────────────────────────────────────
select cron.schedule(
  'velvet-vanish-expired-media',
  '* * * * *',
  $$
    update public.messages
    set vanished_at = now()
    where vanished_at is null
      and viewed_at is not null
      and vanish_after_seconds is not null
      and viewed_at + (vanish_after_seconds * interval '1 second') < now();
  $$
);

-- ──────────────────────────────────────────────────────────
-- Indexes
-- ──────────────────────────────────────────────────────────
create index idx_matches_a          on public.matches (profile_a_id);
create index idx_matches_b          on public.matches (profile_b_id);
create index idx_messages_match     on public.messages (match_id, created_at desc);
create index idx_messages_vanish    on public.messages (viewed_at) where vanished_at is null and vanish_after_seconds is not null;
create index idx_swipes_pair        on public.swipes (swiper_id, swiped_id);
create index idx_reveal_req_match   on public.reveal_requests (match_id);
create index idx_profiles_ghost     on public.profiles (ghost_mode) where ghost_mode = false;
