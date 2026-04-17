-- ============================================================
-- Velvet – Row Level Security Policies
-- ============================================================
-- Apply after 001_initial_schema.sql.
-- Every table is locked down; users touch only their own data.
-- Match data is visible only to the two participants.

-- ──────────────────────────────────────────────────────────
-- Helper: is the current JWT user a participant of a match?
-- ──────────────────────────────────────────────────────────
create or replace function public.is_match_participant(p_match_id uuid)
returns boolean language sql security definer stable as $$
  select exists(
    select 1 from public.matches
    where id = p_match_id
      and (profile_a_id = auth.uid() or profile_b_id = auth.uid())
  );
$$;

-- ──────────────────────────────────────────────────────────
-- profiles
-- ──────────────────────────────────────────────────────────
alter table public.profiles enable row level security;

-- Anyone authenticated can view a non-ghost profile (for discovery)
create policy "profiles: authenticated users can view visible profiles"
  on public.profiles for select
  using (auth.role() = 'authenticated' and (id = auth.uid() or ghost_mode = false));

-- Only the owner can insert their own profile
create policy "profiles: insert own profile"
  on public.profiles for insert
  with check (id = auth.uid());

-- Only the owner can update their own profile
create policy "profiles: update own profile"
  on public.profiles for update
  using (id = auth.uid());

-- Only the owner can delete their own profile
create policy "profiles: delete own profile"
  on public.profiles for delete
  using (id = auth.uid());

-- ──────────────────────────────────────────────────────────
-- profile_prompts
-- ──────────────────────────────────────────────────────────
alter table public.profile_prompts enable row level security;

create policy "profile_prompts: view prompts of visible profiles"
  on public.profile_prompts for select
  using (
    auth.role() = 'authenticated'
    and exists(
      select 1 from public.profiles p
      where p.id = profile_id and (p.id = auth.uid() or p.ghost_mode = false)
    )
  );

create policy "profile_prompts: manage own prompts"
  on public.profile_prompts for all
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- ──────────────────────────────────────────────────────────
-- profile_open_to
-- ──────────────────────────────────────────────────────────
alter table public.profile_open_to enable row level security;

create policy "profile_open_to: view tags of visible profiles"
  on public.profile_open_to for select
  using (
    auth.role() = 'authenticated'
    and exists(
      select 1 from public.profiles p
      where p.id = profile_id and (p.id = auth.uid() or p.ghost_mode = false)
    )
  );

create policy "profile_open_to: manage own tags"
  on public.profile_open_to for all
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- ──────────────────────────────────────────────────────────
-- profile_photos
-- ──────────────────────────────────────────────────────────
alter table public.profile_photos enable row level security;

-- Reveal-only photos: only visible after mutual reveal
create policy "profile_photos: view public photos"
  on public.profile_photos for select
  using (
    auth.role() = 'authenticated'
    and (
      -- Own photos always visible
      profile_id = auth.uid()
      or (
        -- Non-revealed-only photos visible to all (non-ghost) profiles
        is_revealed_only = false
        and exists(
          select 1 from public.profiles p
          where p.id = profile_id and p.ghost_mode = false
        )
      )
      or (
        -- Reveal-only photos visible only after mutual reveal in a match
        is_revealed_only = true
        and exists(
          select 1 from public.matches m
          where (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
            and (m.profile_a_id = profile_id or m.profile_b_id = profile_id)
            and m.revealed_at is not null
        )
      )
    )
  );

create policy "profile_photos: manage own photos"
  on public.profile_photos for all
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- ──────────────────────────────────────────────────────────
-- matches
-- ──────────────────────────────────────────────────────────
alter table public.matches enable row level security;

create policy "matches: participants can view their matches"
  on public.matches for select
  using (
    auth.role() = 'authenticated'
    and (profile_a_id = auth.uid() or profile_b_id = auth.uid())
  );

-- Matches are created by trigger (handle_mutual_like) running as security definer.
-- Direct inserts are service-role only; no app-level insert policy needed.

create policy "matches: participants can update their match"
  on public.matches for update
  using (profile_a_id = auth.uid() or profile_b_id = auth.uid());

-- ──────────────────────────────────────────────────────────
-- messages
-- ──────────────────────────────────────────────────────────
alter table public.messages enable row level security;

create policy "messages: participants can view messages"
  on public.messages for select
  using (
    auth.role() = 'authenticated'
    and public.is_match_participant(match_id)
  );

create policy "messages: sender must be a participant"
  on public.messages for insert
  with check (
    sender_id = auth.uid()
    and public.is_match_participant(match_id)
  );

-- Senders can update their own messages (e.g., viewed_at set by recipient via service role)
create policy "messages: participants can update messages"
  on public.messages for update
  using (public.is_match_participant(match_id));

-- Participants can delete messages (purge flow)
create policy "messages: participants can delete messages"
  on public.messages for delete
  using (public.is_match_participant(match_id));

-- ──────────────────────────────────────────────────────────
-- reveal_requests
-- ──────────────────────────────────────────────────────────
alter table public.reveal_requests enable row level security;

create policy "reveal_requests: participants can view"
  on public.reveal_requests for select
  using (
    auth.role() = 'authenticated'
    and public.is_match_participant(match_id)
  );

create policy "reveal_requests: requester must be participant"
  on public.reveal_requests for insert
  with check (
    requester_id = auth.uid()
    and public.is_match_participant(match_id)
  );

-- Responder (not the requester) can update status
create policy "reveal_requests: responder can update status"
  on public.reveal_requests for update
  using (
    public.is_match_participant(match_id)
    and requester_id <> auth.uid()
  );

-- ──────────────────────────────────────────────────────────
-- swipes
-- ──────────────────────────────────────────────────────────
alter table public.swipes enable row level security;

-- Users can see their own swipe history only
create policy "swipes: view own swipes"
  on public.swipes for select
  using (swiper_id = auth.uid());

create policy "swipes: insert own swipes"
  on public.swipes for insert
  with check (swiper_id = auth.uid());

-- No updates or deletes on swipes (immutable record)
