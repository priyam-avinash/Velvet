-- ============================================================
-- Velvet — Ensure required Postgres extensions are enabled
-- ============================================================
-- pgcrypto is used by handle_new_auth_user() to sha256-hash emails.
-- uuid-ossp gives us uuid_generate_v4() as a fallback (gen_random_uuid
-- is built-in on PG 13+ but this keeps older local dev working too).
--
-- Safe to re-run: IF NOT EXISTS.
-- ============================================================

create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";
