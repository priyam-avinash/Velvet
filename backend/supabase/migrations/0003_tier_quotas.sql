-- ============================================================
-- Velvet — Tier quotas (server-side enforcement)
-- ============================================================
-- Adds a function that the swipes INSERT policy checks. Free tier (pearl)
-- gets 20 likes per UTC day. Onyx 50, Obsidian 200, Velvet unlimited.
-- "pass" swipes never count toward the quota.
--
-- This means: even if a malicious client bypasses our paywall UI and
-- spams swipe inserts directly via the anon key, Postgres rejects them.
-- ============================================================

-- ── Tier limits table (admin-editable in dashboard) ───────────
create table if not exists public.tier_limits (
  tier             member_tier primary key,
  daily_likes      int not null,         -- -1 = unlimited
  daily_wingman    int not null,
  reveals_per_day  int not null,
  updated_at       timestamptz not null default now()
);

insert into public.tier_limits (tier, daily_likes, daily_wingman, reveals_per_day)
values
  ('pearl',     20,  3,  3),
  ('onyx',      50, 10, 10),
  ('obsidian', 200, 30, 30),
  ('velvet',    -1, -1, -1)
on conflict (tier) do nothing;

alter table public.tier_limits enable row level security;
-- Anyone authenticated can read. Only service role writes.
drop policy if exists tier_limits_read on public.tier_limits;
create policy tier_limits_read on public.tier_limits for select using (true);

-- ── Quota check function ──────────────────────────────────────
create or replace function public.check_swipe_quota(_swiper uuid, _direction swipe_direction)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  cur_tier        member_tier;
  daily_limit     int;
  swipes_today    int;
begin
  -- "pass" never counts
  if _direction = 'pass' then
    return true;
  end if;

  select tier into cur_tier from public.profiles where id = _swiper;
  if cur_tier is null then
    return false;  -- no profile, no swipe
  end if;

  select daily_likes into daily_limit from public.tier_limits where tier = cur_tier;
  if daily_limit is null then
    return true;  -- tier missing limit row → allow (open by default rather than locked out)
  end if;

  if daily_limit < 0 then
    return true;  -- unlimited
  end if;

  select count(*) into swipes_today
  from public.swipes
  where swiper_id = _swiper
    and direction = 'like'
    and created_at >= date_trunc('day', now() at time zone 'utc');

  return swipes_today < daily_limit;
end $$;

grant execute on function public.check_swipe_quota(uuid, swipe_direction) to authenticated;

-- ── Replace swipes INSERT policy with quota-aware version ─────
drop policy if exists swipes_own on public.swipes;
drop policy if exists swipes_select_own on public.swipes;
drop policy if exists swipes_insert_quota on public.swipes;

create policy swipes_select_own on public.swipes
  for select using (swiper_id = auth.uid());

create policy swipes_insert_quota on public.swipes
  for insert with check (
    swiper_id = auth.uid()
    and public.check_swipe_quota(auth.uid(), direction)
  );

-- (No update or delete policies — swipes are append-only.)

-- ── Sanity helper: surface remaining quota to the client ──────
create or replace function public.my_swipe_quota()
returns table (
  tier            member_tier,
  daily_limit     int,
  used_today      int,
  remaining       int
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  cur_tier   member_tier;
  the_limit  int;
  used       int;
begin
  select profiles.tier into cur_tier from public.profiles where id = auth.uid();
  if cur_tier is null then
    return;
  end if;

  select tl.daily_likes into the_limit from public.tier_limits tl where tl.tier = cur_tier;
  select count(*) into used
  from public.swipes
  where swiper_id = auth.uid()
    and direction = 'like'
    and created_at >= date_trunc('day', now() at time zone 'utc');

  return query select
    cur_tier,
    the_limit,
    used,
    case when the_limit < 0 then -1 else greatest(the_limit - used, 0) end;
end $$;

grant execute on function public.my_swipe_quota() to authenticated;
