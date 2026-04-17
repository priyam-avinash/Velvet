-- ============================================================
-- Velvet – Seed Data (development only)
-- ============================================================
-- Run after migrations. Creates fake profiles for local testing.
-- DO NOT run against production.

do $$
declare
  id_a uuid := gen_random_uuid();
  id_b uuid := gen_random_uuid();
  id_c uuid := gen_random_uuid();
  match_ab uuid;
begin

  -- ── Profiles ────────────────────────────────────────────
  insert into public.profiles
    (id, phone_hash, codename, age, city, neighbourhood, mode, tier,
     lifestyle_tier, veil_enabled, ghost_mode, comm_style, is_verified)
  values
    (id_a,
     encode(digest('+919876543210', 'sha256'), 'hex'),
     'The Architect', 32, 'Mumbai', 'Bandra', 'discreet', 'obsidian',
     3, true, false, 'Dry wit, minimal words.', true),

    (id_b,
     encode(digest('+919876543211', 'sha256'), 'hex'),
     'Saffron', 28, 'Delhi', 'Hauz Khas', 'both', 'onyx',
     2, true, false, 'Warm, asks questions.', true),

    (id_c,
     encode(digest('+919876543212', 'sha256'), 'hex'),
     'The Cartographer', 35, 'Bangalore', 'Indiranagar', 'acquaintance', 'pearl',
     1, false, false, 'Curious, storytelling.', false);

  -- ── Prompts ─────────────────────────────────────────────
  insert into public.profile_prompts (profile_id, question, answer, display_order)
  values
    (id_a, 'One thing I know to be true', 'Silence is louder than most conversations.', 1),
    (id_a, 'Ideal Sunday', 'Coffee, a book, no obligations.', 2),
    (id_b, 'The way to my heart', 'Bring good coffee and bad puns.', 1),
    (id_b, 'Currently obsessing over', 'Vintage film cameras and midnight snacks.', 2),
    (id_c, 'I''m looking for', 'Someone who can keep up intellectually.', 1);

  -- ── Open-to tags ────────────────────────────────────────
  insert into public.profile_open_to (profile_id, tag)
  values
    (id_a, 'Deep conversations'), (id_a, 'Art & culture'), (id_a, 'Travel'),
    (id_b, 'Spontaneous plans'), (id_b, 'Food & wine'), (id_b, 'Music'),
    (id_c, 'Intellectual depth'), (id_c, 'Hiking'), (id_c, 'Board games');

  -- ── A mutual match between A and B ──────────────────────
  insert into public.swipes (swiper_id, swiped_id, direction)
  values (id_a, id_b, 'like'), (id_b, id_a, 'like');
  -- The trigger creates the match row automatically.
  -- Grab the match id for the seed messages below.
  select id into match_ab from public.matches
  where profile_a_id = least(id_a, id_b)
    and profile_b_id = greatest(id_a, id_b);

  -- ── Seed chat messages ───────────────────────────────────
  insert into public.messages (match_id, sender_id, type, content)
  values
    (match_ab, id_a, 'text', 'Hey.'),
    (match_ab, id_b, 'text', 'Hey yourself. Bold opener.'),
    (match_ab, id_a, 'text', 'Bold is overrated. I prefer intentional.');

end $$;
