-- ============================================================
-- Velvet — 0006 Release hardening
-- ============================================================
-- Non-destructive. Safe to run on a project with real users and safe
-- to re-run. Closes the privilege-escalation and data-leak holes found
-- in the pre-release audit and adds what the App Store / Play Store
-- require of a dating app (18+, block, report, account deletion).
--
--   1. Protected profile columns (tier, is_verified, deleted_at …)
--      can only be changed by the service role — no self-upgrades.
--   2. 18+ enforced from a birth date, age kept in sync.
--   3. Column-level update grants on matches / messages /
--      reveal_requests so participants can only flip their own state.
--   4. Blocks are respected everywhere (discovery, messaging, reveals).
--   5. block_user() / report_user() RPCs.
--   6. Storage policies for the profile-media bucket.
--   7. Swipe hygiene (no swiping deleted/ghost/blocked profiles).
-- ============================================================

-- ── 1. Protected profile columns ──────────────────────────────
alter table public.profiles add column if not exists birth_date date;

create or replace function public.guard_profile_columns()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  is_client boolean := coalesce(auth.role(), '') in ('authenticated', 'anon');
begin
  if is_client then
    if tg_op = 'INSERT' then
      new.tier        := 'pearl';
      new.is_verified := false;
      new.deleted_at  := null;
    else
      new.id          := old.id;
      new.tier        := old.tier;
      new.is_verified := old.is_verified;
      new.deleted_at  := old.deleted_at;
      new.email_hash  := old.email_hash;
      new.phone_hash  := old.phone_hash;
      new.created_at  := old.created_at;
      -- Birth date is set once at onboarding; changing it needs support.
      if old.birth_date is not null then
        new.birth_date := old.birth_date;
      end if;
    end if;
  end if;

  -- 18+ gate (applies to everyone, service role included)
  if new.birth_date is not null then
    if new.birth_date > (current_date - interval '18 years')::date then
      raise exception 'Velvet is for adults 18 and over.'
        using errcode = 'check_violation';
    end if;
    new.age := extract(year from age(current_date, new.birth_date))::int;
  end if;

  return new;
end $$;

drop trigger if exists trg_guard_profile_columns on public.profiles;
create trigger trg_guard_profile_columns
  before insert or update on public.profiles
  for each row execute procedure public.guard_profile_columns();

-- ── 2. Block helper ───────────────────────────────────────────
create or replace function public.is_blocked_between(_a uuid, _b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = _a and blocked_id = _b)
       or (blocker_id = _b and blocked_id = _a)
  );
$$;

revoke all on function public.is_blocked_between(uuid, uuid) from public;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;

-- ── 3. profiles: hide blocked + unfinished profiles ───────────
drop policy if exists profiles_read_all on public.profiles;
create policy profiles_read_all on public.profiles
  for select using (
    id = auth.uid()
    or (
      deleted_at is null
      and ghost_mode = false
      and birth_date is not null          -- onboarding finished (18+ checked)
      and not public.is_blocked_between(auth.uid(), id)
    )
    -- matched partners stay readable (chat header) unless blocked
    or (
      not public.is_blocked_between(auth.uid(), id)
      and exists (
        select 1 from public.matches m
        where m.status = 'matched'
          and ((m.profile_a_id = auth.uid() and m.profile_b_id = profiles.id)
            or (m.profile_b_id = auth.uid() and m.profile_a_id = profiles.id))
      )
    )
  );

-- prompts / tags: same visibility as the profile they belong to
drop policy if exists prompts_read_all on public.profile_prompts;
create policy prompts_read_all on public.profile_prompts
  for select using (
    profile_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = profile_prompts.profile_id)
  );

drop policy if exists open_to_read_all on public.profile_open_to;
create policy open_to_read_all on public.profile_open_to
  for select using (
    profile_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = profile_open_to.profile_id)
  );

-- photos: own, or a matched partner after mutual reveal
drop policy if exists photos_read_all on public.profile_photos;
create policy photos_read_all on public.profile_photos
  for select using (
    profile_id = auth.uid()
    or (
      moderation_status <> 'rejected'
      and not public.is_blocked_between(auth.uid(), profile_id)
      and exists (
        select 1 from public.matches m
        where m.status = 'matched'
          and m.revealed_at is not null
          and ((m.profile_a_id = auth.uid() and m.profile_b_id = profile_photos.profile_id)
            or (m.profile_b_id = auth.uid() and m.profile_a_id = profile_photos.profile_id))
      )
    )
  );

-- photo rows: users may add/remove their own, but never self-approve
revoke update on public.profile_photos from authenticated, anon;
grant update (display_order, is_revealed_only) on public.profile_photos to authenticated;

create or replace function public.guard_photo_moderation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') then
    new.moderation_status := 'pending';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_photo_moderation on public.profile_photos;
create trigger trg_guard_photo_moderation
  before insert on public.profile_photos
  for each row execute procedure public.guard_photo_moderation();

-- ── 4. swipes: only on live, visible, unblocked profiles ──────
drop policy if exists swipes_insert_quota on public.swipes;
create policy swipes_insert_quota on public.swipes
  for insert with check (
    swiper_id = auth.uid()
    and public.check_swipe_quota(auth.uid(), direction)
    and not public.is_blocked_between(auth.uid(), swiped_id)
    and exists (
      select 1 from public.profiles p
      where p.id = swiped_id
        and p.deleted_at is null
        and p.ghost_mode = false
        and p.birth_date is not null
    )
  );

-- Mutual-like trigger must also respect blocks
create or replace function public.handle_mutual_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare opposite_exists boolean;
begin
  if new.direction <> 'like' then return new; end if;
  if public.is_blocked_between(new.swiper_id, new.swiped_id) then return new; end if;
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

-- ── 5. matches: participants may only flip their own reveal flag ──
revoke insert, update, delete on public.matches from authenticated, anon;
grant update (reveal_state_a, reveal_state_b) on public.matches to authenticated;

drop policy if exists matches_update_a on public.matches;
drop policy if exists matches_update_b on public.matches;

create policy matches_update_a on public.matches
  for update using (profile_a_id = auth.uid() and status = 'matched')
  with check (
    profile_a_id = auth.uid()
    and status = 'matched'
    and reveal_state_b = (select m2.reveal_state_b from public.matches m2 where m2.id = matches.id)
  );

create policy matches_update_b on public.matches
  for update using (profile_b_id = auth.uid() and status = 'matched')
  with check (
    profile_b_id = auth.uid()
    and status = 'matched'
    and reveal_state_a = (select m2.reveal_state_a from public.matches m2 where m2.id = matches.id)
  );

-- ── 6. messages ───────────────────────────────────────────────
-- Recipients may only stamp viewed_at; nothing else is client-writable.
revoke update, delete on public.messages from authenticated, anon;
grant update (viewed_at) on public.messages to authenticated;

drop policy if exists messages_send on public.messages;
create policy messages_send on public.messages
  for insert with check (
    sender_id = auth.uid()
    and viewed_at is null
    and vanished_at is null
    and (content is null or char_length(content) <= 4000)
    and (vanish_after_seconds is null or vanish_after_seconds between 5 and 604800)
    and exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and m.status = 'matched'
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
        and not public.is_blocked_between(m.profile_a_id, m.profile_b_id)
    )
    -- media keys must live under this match's folder (see r2-sign-upload)
    and (media_url is null or media_url like 'chats/' || messages.match_id::text || '/%')
  );

drop policy if exists messages_mark_viewed on public.messages;
create policy messages_mark_viewed on public.messages
  for update using (
    sender_id <> auth.uid()
    and viewed_at is null
    and exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
    )
  )
  with check (viewed_at is not null and viewed_at <= now() + interval '1 minute');

-- ── 7. reveal_requests ────────────────────────────────────────
revoke update, delete on public.reveal_requests from authenticated, anon;
grant update (status, responded_at) on public.reveal_requests to authenticated;

drop policy if exists reveal_req_read on public.reveal_requests;
create policy reveal_req_read on public.reveal_requests
  for select using (
    exists (
      select 1 from public.matches m
      where m.id = reveal_requests.match_id
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
    )
  );

drop policy if exists reveal_req_insert on public.reveal_requests;
create policy reveal_req_insert on public.reveal_requests
  for insert with check (
    requester_id = auth.uid()
    and status = 'pending'
    and (message is null or char_length(message) <= 500)
    and exists (
      select 1 from public.matches m
      where m.id = reveal_requests.match_id
        and m.status = 'matched'
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
        and not public.is_blocked_between(m.profile_a_id, m.profile_b_id)
    )
  );

drop policy if exists reveal_req_respond on public.reveal_requests;
create policy reveal_req_respond on public.reveal_requests
  for update using (
    requester_id <> auth.uid()
    and status = 'pending'
    and exists (
      select 1 from public.matches m
      where m.id = reveal_requests.match_id
        and (m.profile_a_id = auth.uid() or m.profile_b_id = auth.uid())
    )
  )
  with check (status in ('accepted', 'declined', 'not_yet'));

-- ── 8. Block & report RPCs ────────────────────────────────────
alter table public.reports add column if not exists details text;
alter table public.reports add column if not exists match_id uuid references public.matches(id) on delete set null;

create or replace function public.block_user(_target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if _target = auth.uid() then raise exception 'cannot block yourself'; end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (auth.uid(), _target)
  on conflict do nothing;

  -- End any connection between the two. Messages are kept (not deleted)
  -- so moderators can review them if a report was filed.
  update public.matches
     set status = 'purged'
   where profile_a_id = least(auth.uid(), _target)
     and profile_b_id = greatest(auth.uid(), _target);
end $$;

revoke all on function public.block_user(uuid) from public;
grant execute on function public.block_user(uuid) to authenticated;

create or replace function public.report_user(
  _target  uuid,
  _reason  text,
  _details text default null,
  _match   uuid default null,
  _block   boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  rid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if _target = auth.uid() then raise exception 'cannot report yourself'; end if;
  if coalesce(trim(_reason), '') = '' then raise exception 'reason required'; end if;

  insert into public.reports (reporter_id, target_id, reason, details, match_id)
  values (auth.uid(), _target, left(_reason, 100), left(_details, 2000), _match)
  returning id into rid;

  if _block then
    perform public.block_user(_target);
  end if;

  return rid;
end $$;

revoke all on function public.report_user(uuid, text, text, uuid, boolean) from public;
grant execute on function public.report_user(uuid, text, text, uuid, boolean) to authenticated;

-- Reports are written only through report_user()
drop policy if exists reports_insert on public.reports;

-- ── 9. Storage: profile-media bucket ──────────────────────────
-- Layout: <user_id>/photos/<ts>.jpg and <user_id>/voice/intro.m4a
insert into storage.buckets (id, name, public)
values ('profile-media', 'profile-media', false)
on conflict (id) do update set public = false;

drop policy if exists "profile_media_own_write"  on storage.objects;
drop policy if exists "profile_media_own_update" on storage.objects;
drop policy if exists "profile_media_own_delete" on storage.objects;
drop policy if exists "profile_media_read"       on storage.objects;

create policy "profile_media_own_write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "profile_media_own_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "profile_media_own_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "profile_media_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-media'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.matches m
        where m.status = 'matched'
          and not public.is_blocked_between(m.profile_a_id, m.profile_b_id)
          and (
            -- voice intros: any matched partner
            ((storage.foldername(name))[2] = 'voice')
            -- photos: only after mutual reveal
            or ((storage.foldername(name))[2] = 'photos' and m.revealed_at is not null)
          )
          and ((m.profile_a_id = auth.uid() and m.profile_b_id::text = (storage.foldername(name))[1])
            or (m.profile_b_id = auth.uid() and m.profile_a_id::text = (storage.foldername(name))[1]))
      )
    )
  );

-- ── 10. Keep ages current (birthdays) ─────────────────────────
-- Runs nightly if pg_cron is enabled (Dashboard → Database → Extensions).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'velvet-refresh-ages';
    perform cron.schedule(
      'velvet-refresh-ages',
      '15 0 * * *',
      $job$update public.profiles
             set age = extract(year from age(current_date, birth_date))::int
           where birth_date is not null
             and age is distinct from extract(year from age(current_date, birth_date))::int$job$
    );
  else
    raise notice 'pg_cron not installed — enable it, then re-run this migration to schedule the nightly age refresh';
  end if;
end $$;

-- ── 11. Disappearing media: due-list for the vanish-sweep function ──
create index if not exists idx_messages_vanish_due
  on public.messages (viewed_at)
  where vanished_at is null and vanish_after_seconds is not null and viewed_at is not null;

create or replace function public.velvet_due_vanishes(_limit int default 500)
returns table (id uuid, media_url text)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.media_url
  from public.messages m
  where m.vanished_at is null
    and m.vanish_after_seconds is not null
    and m.viewed_at is not null
    and m.viewed_at + make_interval(secs => m.vanish_after_seconds) <= now()
  order by m.viewed_at
  limit greatest(1, least(_limit, 1000));
$$;

revoke all on function public.velvet_due_vanishes(int) from public, anon, authenticated;
grant execute on function public.velvet_due_vanishes(int) to service_role;
-- The every-minute schedule that calls the vanish-sweep Edge Function is
-- in docs/RELEASE.md (it needs your project URL and CRON_SECRET).

-- ============================================================
-- Done.
-- ============================================================
