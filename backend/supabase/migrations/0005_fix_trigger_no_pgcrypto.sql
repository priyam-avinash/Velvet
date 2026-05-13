-- ============================================================
-- Velvet — Fix handle_new_auth_user: remove pgcrypto dependency
-- ============================================================
-- The original trigger used pgcrypto's digest() but Supabase installs
-- pgcrypto in the `extensions` schema, not `public`. With
-- `set search_path = public` the function is invisible and the trigger
-- errors on every auth.users insert.
--
-- Fix: use PostgreSQL's built-in sha256(bytea) → bytea (PG 11+).
-- No extension needed. Result is identical: hex-encoded SHA-256.
-- ============================================================

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  fallback_codename text;
begin
  fallback_codename := 'Guest_' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.profiles (id, codename, email_hash)
  values (
    new.id,
    fallback_codename,
    case
      when new.email is not null
      then encode(sha256(lower(new.email)::bytea), 'hex')
      else null
    end
  )
  on conflict (id) do nothing;

  return new;
end $$;
