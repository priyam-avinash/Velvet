-- ============================================================
-- Velvet — Demo seed profiles for empty environments
-- ============================================================
-- Inserts ~6 fake profiles so the discovery feed has cards to swipe
-- before real users sign up. Uses fixed UUIDs so re-running is idempotent.
--
-- ⚠️  These rows reference auth.users(id) via the profiles FK. Supabase
-- requires that any profiles.id maps to an existing auth.users row.
-- NOTE: includes is_sso_user (NOT NULL in Supabase ≥ 2.x) and other
-- newer required columns so this works on current hosted Supabase.
--
-- Safe to re-run: ON CONFLICT DO NOTHING / DO UPDATE.
-- Drop with:
--   delete from auth.users where email like 'seed-velvet%@example.com';
-- ============================================================

-- 1) auth.users — full column set for current Supabase schema
insert into auth.users (
  id, instance_id, aud, role,
  email, email_confirmed_at,
  encrypted_password,
  raw_app_meta_data, raw_user_meta_data,
  is_super_admin, is_sso_user,
  phone, phone_confirmed_at,
  confirmation_token, recovery_token,
  email_change_token_new, email_change,
  created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000a01',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'seed-velvet-1@example.com', now(), '',
   '{"provider":"email","providers":["email"]}', '{}',
   false, false, null, null, '', '', '', '',
   now(), now()),
  ('00000000-0000-0000-0000-000000000a02',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'seed-velvet-2@example.com', now(), '',
   '{"provider":"email","providers":["email"]}', '{}',
   false, false, null, null, '', '', '', '',
   now(), now()),
  ('00000000-0000-0000-0000-000000000a03',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'seed-velvet-3@example.com', now(), '',
   '{"provider":"email","providers":["email"]}', '{}',
   false, false, null, null, '', '', '', '',
   now(), now()),
  ('00000000-0000-0000-0000-000000000a04',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'seed-velvet-4@example.com', now(), '',
   '{"provider":"email","providers":["email"]}', '{}',
   false, false, null, null, '', '', '', '',
   now(), now()),
  ('00000000-0000-0000-0000-000000000a05',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'seed-velvet-5@example.com', now(), '',
   '{"provider":"email","providers":["email"]}', '{}',
   false, false, null, null, '', '', '', '',
   now(), now()),
  ('00000000-0000-0000-0000-000000000a06',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'seed-velvet-6@example.com', now(), '',
   '{"provider":"email","providers":["email"]}', '{}',
   false, false, null, null, '', '', '', '',
   now(), now())
on conflict (id) do nothing;

-- 2) profiles — trigger handle_new_auth_user() may have already created
--    stub rows. UPSERT fills in all the real data.
insert into public.profiles (
  id, codename, age, city, neighbourhood, mode, gender, preferred_genders,
  tier, lifestyle_tier, veil_enabled, ghost_mode, comm_style, is_verified
) values
  ('00000000-0000-0000-0000-000000000a01', 'Saffron',       31, 'Mumbai',    'Bandra',      'discreet',     'female',    array['male']::text[],            'obsidian', 3, true,  false, 'Slow burn', true),
  ('00000000-0000-0000-0000-000000000a02', 'The Architect', 44, 'Delhi',     'Lutyens',     'acquaintance', 'male',      array['female']::text[],          'velvet',   4, false, false, 'Direct',    true),
  ('00000000-0000-0000-0000-000000000a03', 'Cashmere',      28, 'Bangalore', 'Koramangala', 'acquaintance', 'female',    array['male','nonbinary']::text[], 'onyx',     3, true,  false, 'Playful',   false),
  ('00000000-0000-0000-0000-000000000a04', 'Midnight',      36, 'Mumbai',    'Juhu',        'discreet',     'female',    array['male','female']::text[],   'velvet',   4, true,  false, 'Intense',   true),
  ('00000000-0000-0000-0000-000000000a05', 'The Wanderer',  29, 'Bangalore', 'Indiranagar', 'acquaintance', 'male',      array['female']::text[],          'pearl',    2, false, false, 'Warm',      false),
  ('00000000-0000-0000-0000-000000000a06', 'Vellichor',     34, 'Delhi',     'Hauz Khas',   'discreet',     'nonbinary', array['nonbinary','female']::text[],'obsidian', 3, true,  false, 'Curious',   true)
on conflict (id) do update set
  codename         = excluded.codename,
  age              = excluded.age,
  city             = excluded.city,
  neighbourhood    = excluded.neighbourhood,
  mode             = excluded.mode,
  gender           = excluded.gender,
  preferred_genders = excluded.preferred_genders,
  tier             = excluded.tier,
  lifestyle_tier   = excluded.lifestyle_tier,
  veil_enabled     = excluded.veil_enabled,
  comm_style       = excluded.comm_style,
  is_verified      = excluded.is_verified;

-- 3) prompts
insert into public.profile_prompts (profile_id, question, answer, display_order) values
  ('00000000-0000-0000-0000-000000000a01', 'I unwind by…',       'Long drives after midnight with no destination in mind.', 0),
  ('00000000-0000-0000-0000-000000000a01', 'What I value most…', 'Silence that doesn''t feel awkward. Rare thing.',          1),
  ('00000000-0000-0000-0000-000000000a02', 'My ideal evening…',  'Private table, single malt, no phones.',                  0),
  ('00000000-0000-0000-0000-000000000a03', 'Selective about…',   'Energy. I can tell in the first five minutes.',            0),
  ('00000000-0000-0000-0000-000000000a04', 'My perfect day…',    'Starts with rain and ends with honesty.',                  0),
  ('00000000-0000-0000-0000-000000000a05', 'I notice…',          'How people treat strangers. Says everything.',             0),
  ('00000000-0000-0000-0000-000000000a06', 'A weakness I own…',  'Books I don''t finish. The good ones get re-read instead.', 0)
on conflict do nothing;

-- 4) open-to tags
insert into public.profile_open_to (profile_id, tag) values
  ('00000000-0000-0000-0000-000000000a01', 'Deep conversation'),
  ('00000000-0000-0000-0000-000000000a01', 'Weekend escapes'),
  ('00000000-0000-0000-0000-000000000a01', 'Emotional connection'),
  ('00000000-0000-0000-0000-000000000a02', 'Gifting'),
  ('00000000-0000-0000-0000-000000000a02', 'Travel'),
  ('00000000-0000-0000-0000-000000000a02', 'Mentorship'),
  ('00000000-0000-0000-0000-000000000a03', 'Experiences'),
  ('00000000-0000-0000-0000-000000000a03', 'Discretion first'),
  ('00000000-0000-0000-0000-000000000a04', 'Art'),
  ('00000000-0000-0000-0000-000000000a04', 'Philosophy'),
  ('00000000-0000-0000-0000-000000000a04', 'Slow mornings'),
  ('00000000-0000-0000-0000-000000000a05', 'Deep conversation'),
  ('00000000-0000-0000-0000-000000000a05', 'Fitness'),
  ('00000000-0000-0000-0000-000000000a06', 'Books'),
  ('00000000-0000-0000-0000-000000000a06', 'Quiet evenings'),
  ('00000000-0000-0000-0000-000000000a06', 'Travel')
on conflict do nothing;
